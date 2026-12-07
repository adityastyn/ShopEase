<p align="center">
  <a href="https://adityastyn-portfolio.vercel.app/#/projects"><img src=".github/assets/banner.svg" alt="ShopEase" width="100%"></a>
</p>

<p align="center">
  <img src=".github/assets/stack.svg" alt="AWS EC2 · Jenkins · Docker · Nginx · Node.js · Bash" height="36">
</p>

<p align="center">
  <b>ShopEase</b> — Cloud-native e-commerce app with automated CI/CD on AWS EC2: Git, Jenkins, Docker and Nginx blue-green deploys.
  <br><br>
  <a href="https://adityastyn-portfolio.vercel.app"><b>Portfolio</b></a> &nbsp;·&nbsp; <a href="https://github.com/adityastyn"><b>GitHub</b></a> &nbsp;·&nbsp; <a href="https://linkedin.com/in/aditya-satyanarayanan"><b>LinkedIn</b></a>
</p>

---

<!-- body -->
**Subject:** Essentials in Cloud and DevOps
**Team:** Aditya Satyanarayanan (RA2311003011659) · Chirag Khodiyar (RA2311003011664)

ShopEase is an e-commerce web app (product browsing, search, category filter, sorting, cart, simulated checkout). Every `git push` to GitHub automatically tests, containerises and deploys it to AWS EC2 using **Jenkins** and **Docker**. An **Nginx** reverse proxy does **Blue-Green deployment**, so updates go live with zero downtime.

## Live deployment (AWS Academy Learner Lab)

| | URL |
|---|---|
| Storefront | http://100.61.246.236:8081/ (also on port 80) |
| Jenkins | http://100.61.246.236:8080/job/ShopEase-CI-CD/ |
| Health | http://100.61.246.236:8081/health |

The server is EC2 `t3.medium` (Ubuntu 24.04) with an Elastic IP. It was launched from AWS CloudShell. The security group allows 22, 80, 8080 and 8081.

## Architecture

```
Developer ──git push──► GitHub ──webhook / poll──► Jenkins (EC2)
                                                    │
     ┌──────────────────────────────────────────────┘
     ▼
 Checkout → Unit Tests (docker --target test) → Build Image → Deploy to idle colour
          → Health Check → Switch Nginx upstream → Verify (auto-rollback on failure)

 AWS EC2 (Ubuntu 24.04, t3.medium)
 ┌──────────────────────────────────────────────────────────┐
 │  Nginx :80 ──► shopease-blue  (127.0.0.1:3001)  [Docker]  │
 │           └─► shopease-green (127.0.0.1:3002)  [Docker]  │
 │  Jenkins :8080                                            │
 └──────────────────────────────────────────────────────────┘
```

## Repository layout

| Path | Purpose |
|---|---|
| `app/server.js` | Node.js HTTP server with the REST API and static frontend (no external dependencies) |
| `app/public/` | Frontend: HTML, CSS, JS (cart kept in localStorage) |
| `app/products.json` | Product catalogue |
| `app/tests/` | Unit and API tests (`node --test`) |
| `app/Dockerfile` | Multi-stage build: `test` stage runs the tests, `runtime` stage is the production image |
| `Jenkinsfile` | Declarative CI/CD pipeline |
| `deploy/bluegreen.sh` | Blue-green deploy, health check, traffic switch, verify, rollback |
| `deploy/nginx/shopease.conf` | Nginx reverse-proxy config |
| `infra/ec2-user-data.sh` | EC2 bootstrap: installs and configures Java 21, Jenkins, Docker and Nginx (Jenkins configured as code) |

## API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Health check: status, build version, active colour |
| GET | `/api/products?q=&category=&sort=` | Search, filter, sort (`price-asc`, `price-desc`, `rating`) |
| GET | `/api/products/:id` | Single product |
| GET | `/api/categories` | Category list |
| POST | `/api/checkout` | Simulated checkout: validates input, computes subtotal, shipping, 18% GST and total |

## Run locally

```bash
cd app
npm test          # 10 tests
npm start         # http://localhost:3000
# or with Docker
docker build -t shopease app && docker run -p 3000:3000 shopease
```

## Deploy on AWS Academy Learner Lab

1. Start Lab → AWS Console → EC2 → **Launch instance**: Ubuntu Server 24.04, **t3.medium**, 20 GB disk, a key pair, and a security group allowing **22, 80, 8080, 8081**.
2. Under *Advanced details → User data*, paste `infra/ec2-user-data.sh`.
3. Wait about 5–7 minutes. Jenkins starts at `http://<public-ip>:8080`, and the first pipeline build runs on its own.
4. The app is served at `http://<public-ip>/`. The page footer shows the live environment (blue or green) and the build number.
5. Jenkins admin password: connect with **EC2 Instance Connect**, then run `sudo cat /var/lib/jenkins/secrets/shopease-admin.txt` (user `admin`). Anonymous users get read-only access.
6. GitHub → repo **Settings → Webhooks**: `http://<public-ip>:8080/github-webhook/`, content type `application/json`, event *push*. If the IP changes after a lab restart, SCM polling (every 2 minutes) still picks up pushes.

## Demonstrating blue-green deployment

1. Open the app and note the footer, e.g. `env: blue · build: build-1`.
2. Make any change (e.g. edit the hero text in `app/public/index.html`), then commit and push.
3. Jenkins builds, deploys to **green**, health-checks it, switches Nginx and verifies. The footer now shows `env: green · build: build-2`, and the site never went down.
4. Rollback on the server: `sudo -u jenkins bash /opt/shopease-src/deploy/bluegreen.sh rollback`.
<!-- /body -->

---

<p align="center">
  <a href="https://adityastyn-portfolio.vercel.app"><img src=".github/assets/footer.svg" alt="Aditya Satyanarayanan · portfolio" width="100%"></a>
</p>
