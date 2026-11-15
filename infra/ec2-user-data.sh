#!/bin/bash
# ShopEase - EC2 bootstrap (paste as "User data" when launching Ubuntu 24.04 in AWS Academy Learner Lab).
# Installs Java 21, Jenkins LTS, Docker, Nginx; configures Jenkins as code (admin user, plugins,
# pipeline job) and the Nginx blue-green reverse proxy. Log: /var/log/shopease-bootstrap.log
set -euxo pipefail
exec > /var/log/shopease-bootstrap.log 2>&1

REPO_URL="https://github.com/adityastyn/ShopEase.git"
BRANCH="main"
export DEBIAN_FRONTEND=noninteractive

# --- 2 GB swap so Jenkins + Docker builds are comfortable ---
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# --- Base packages: Java 21, Docker, Nginx, Git ---
apt-get update -y
apt-get install -y fontconfig openjdk-21-jre-headless docker.io docker-buildx nginx git curl jq unzip
systemctl enable --now docker

# --- Jenkins LTS ---
mkdir -p /etc/apt/keyrings
curl -fsSL https://pkg.jenkins.io/debian-stable/jenkins.io-2026.key -o /etc/apt/keyrings/jenkins-keyring.asc
echo "deb [signed-by=/etc/apt/keyrings/jenkins-keyring.asc] https://pkg.jenkins.io/debian-stable binary/" > /etc/apt/sources.list.d/jenkins.list
apt-get update -y
apt-get install -y jenkins
systemctl stop jenkins || true
usermod -aG docker jenkins
usermod -aG docker ubuntu

# --- Jenkins plugins ---
PM_URL=$(curl -fsSL https://api.github.com/repos/jenkinsci/plugin-installation-manager-tool/releases/latest \
  | jq -r '.assets[] | select(.name | endswith(".jar")) | .browser_download_url' | head -1)
curl -fsSL "$PM_URL" -o /opt/jenkins-plugin-manager.jar
mkdir -p /var/lib/jenkins/plugins
java -jar /opt/jenkins-plugin-manager.jar --war /usr/share/java/jenkins.war \
  --plugin-download-directory /var/lib/jenkins/plugins \
  --plugins configuration-as-code job-dsl workflow-aggregator git github pipeline-stage-view timestamper

# --- Jenkins configuration as code ---
TOKEN=$(curl -fsS -X PUT http://169.254.169.254/latest/api/token -H "X-aws-ec2-metadata-token-ttl-seconds: 300")
PUBLIC_IP=$(curl -fsS -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/public-ipv4 || echo localhost)
mkdir -p /var/lib/jenkins/secrets
openssl rand -base64 15 | tr -d '/+=' > /var/lib/jenkins/secrets/shopease-admin.txt
chmod 600 /var/lib/jenkins/secrets/shopease-admin.txt

cat > /var/lib/jenkins/casc.yaml <<EOF
jenkins:
  systemMessage: "ShopEase CI/CD - Essentials in Cloud and DevOps | Aditya Satyanarayanan (RA2311003011659) & Chirag Khodiyar (RA2311003011664)"
  numExecutors: 2
  securityRealm:
    local:
      allowsSignup: false
      users:
        - id: "admin"
          name: "ShopEase Admin"
          password: "\${readFile:/var/lib/jenkins/secrets/shopease-admin.txt}"
  authorizationStrategy:
    loggedInUsersCanDoAnything:
      allowAnonymousRead: true
unclassified:
  location:
    url: "http://${PUBLIC_IP}:8080/"
jobs:
  - script: |
      pipelineJob('ShopEase-CI-CD') {
        description('ShopEase: Git -> Jenkins -> Docker -> AWS EC2 with Nginx blue-green deployment')
        properties {
          pipelineTriggers {
            triggers {
              githubPush()
              pollSCM { scmpoll_spec('H/2 * * * *') }
            }
          }
        }
        definition {
          cpsScm {
            scm {
              git {
                remote { url('${REPO_URL}') }
                branch('*/${BRANCH}')
              }
            }
            scriptPath('Jenkinsfile')
            lightweight(true)
          }
        }
      }
      queue('ShopEase-CI-CD')
EOF

mkdir -p /etc/systemd/system/jenkins.service.d
cat > /etc/systemd/system/jenkins.service.d/override.conf <<'EOF'
[Service]
Environment="JAVA_OPTS=-Djava.awt.headless=true -Djenkins.install.runSetupWizard=false"
Environment="CASC_JENKINS_CONFIG=/var/lib/jenkins/casc.yaml"
EOF
chown -R jenkins:jenkins /var/lib/jenkins

# --- Nginx reverse proxy + blue-green state ---
rm -rf /opt/shopease-src
git clone --depth 1 -b "$BRANCH" "$REPO_URL" /opt/shopease-src
cp /opt/shopease-src/deploy/nginx/shopease.conf /etc/nginx/sites-available/shopease
ln -sf /etc/nginx/sites-available/shopease /etc/nginx/sites-enabled/shopease
rm -f /etc/nginx/sites-enabled/default
echo 'server 127.0.0.1:3001;' > /etc/nginx/shopease-upstream.conf
chown jenkins:jenkins /etc/nginx/shopease-upstream.conf
mkdir -p /var/lib/shopease && chown jenkins:jenkins /var/lib/shopease
cat > /etc/sudoers.d/jenkins-nginx <<'EOF'
jenkins ALL=(root) NOPASSWD: /usr/sbin/nginx -t, /usr/sbin/nginx -s reload
EOF
chmod 440 /etc/sudoers.d/jenkins-nginx
visudo -cf /etc/sudoers.d/jenkins-nginx
nginx -t && systemctl enable nginx && systemctl restart nginx

# --- Start Jenkins (first pipeline build is queued automatically) ---
systemctl daemon-reload
systemctl enable jenkins
systemctl start jenkins
echo "SHOPEASE BOOTSTRAP COMPLETE - Jenkins: http://${PUBLIC_IP}:8080  App: http://${PUBLIC_IP}"
