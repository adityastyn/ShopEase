// ShopEase CI/CD pipeline: Git -> Jenkins -> Docker -> AWS EC2 (Nginx blue-green)
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
        timeout(time: 20, unit: 'MINUTES')
    }

    // GitHub webhook push trigger, with SCM polling as a fallback
    // (AWS Academy changes the public IP when the lab restarts, which breaks the webhook URL).
    triggers {
        githubPush()
        pollSCM('H/2 * * * *')
    }

    environment {
        IMAGE = "shopease:${env.BUILD_NUMBER}"
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                sh 'git log -1 --pretty="Commit %h by %an: %s"'
            }
        }

        stage('Unit Tests') {
            steps {
                // Tests run inside the Docker "test" stage, so the build agent needs no Node.js install
                sh 'docker build --target test -t shopease-test:${BUILD_NUMBER} app'
            }
        }

        stage('Build Docker Image') {
            steps {
                sh 'docker build --target runtime -t ${IMAGE} -t shopease:latest app'
                sh 'docker images shopease --format "{{.Repository}}:{{.Tag}}  {{.Size}}" | head -5'
            }
        }

        stage('Deploy to Idle Environment') {
            steps {
                sh 'bash deploy/bluegreen.sh deploy ${BUILD_NUMBER}'
            }
        }

        stage('Health Check') {
            steps {
                sh 'bash deploy/bluegreen.sh health'
            }
        }

        stage('Switch Traffic (Nginx)') {
            steps {
                sh 'bash deploy/bluegreen.sh switch'
            }
        }

        stage('Verify Deployment') {
            steps {
                sh 'bash deploy/bluegreen.sh verify'
                sh 'bash deploy/bluegreen.sh status'
            }
        }
    }

    post {
        success {
            echo "ShopEase build #${env.BUILD_NUMBER} is live with zero downtime."
        }
        failure {
            echo 'Pipeline failed - live traffic was left on the previous (healthy) environment.'
        }
        always {
            sh 'docker rmi shopease-test:${BUILD_NUMBER} >/dev/null 2>&1 || true; docker image prune -f >/dev/null 2>&1 || true'
        }
    }
}
