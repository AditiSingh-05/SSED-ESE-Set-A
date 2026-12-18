# Online Bookstore | SSED ESE Set A

Aditi Singh · 202401100300014 · CSE-AI, Section A

The same bookstore runs both questions. The React UI is served by Nginx. Nginx proxies `/api/` to Express over Kubernetes Service DNS. Express uses PostgreSQL over the `db` ClusterIP Service. The database uses a persistent volume.

## Local URLs

| Endpoint | URL |
|---|---|
| Bookstore | http://127.0.0.1:8082 |
| Books API | http://127.0.0.1:8082/api/books |
| Prometheus targets | http://127.0.0.1:9092/targets |
| Grafana dashboard | http://127.0.0.1:3002/d/online-bookstore/online-bookstore-monitoring |
| Grafana alert | http://127.0.0.1:3002/alerting/grafana/bookstore-http-5xx/view |

These links use loopback port forwards. Run the forwards below on the machine opening the links. The frontend also has a NodePort Service on `30082`.

## Q1. Build and deploy

Use Docker, `kubectl`, Kind and a default StorageClass. The Kubernetes manifests pull the published Linux amd64 images directly from Docker Hub. They are publicly accessible.

| Image | Docker Hub | Verified manifest digest |
|---|---|---|
| `aditisingh1510/set-a-bookstore-frontend:1.1.0` | [Frontend tags](https://hub.docker.com/r/aditisingh1510/set-a-bookstore-frontend/tags) | `sha256:8ec885ad8be6ba499d903cad09c7b9001c1febff66a7c1b973ae635d4afe9cd4` |
| `aditisingh1510/set-a-bookstore-backend:1.0.0` | [Backend tags](https://hub.docker.com/r/aditisingh1510/set-a-bookstore-backend/tags) | `sha256:1d88d37f221c68905ec077181315d6c235e7816c6c3a283abae27ffb14ded114` |

Use the name of your cluster in place of `ssed-preflight`.

```sh
kind get clusters
# If you do not already have a cluster, create one with: kind create cluster --name ssed-preflight
kubectl config use-context kind-ssed-preflight
kubectl apply -k .
kubectl -n bookstore rollout status deployment --timeout=180s
kubectl -n bookstore get pods,svc,pvc
```

To rebuild and publish to a registry account you control, substitute your own namespace below and update the two Deployment image references. On non-amd64 hosts, build images for the cluster's architecture.

```sh
docker build -t YOUR_DOCKER_HUB_ID/set-a-bookstore-frontend:1.1.0 ./frontend
docker build -t YOUR_DOCKER_HUB_ID/set-a-bookstore-backend:1.0.0 ./backend
docker push YOUR_DOCKER_HUB_ID/set-a-bookstore-frontend:1.1.0
docker push YOUR_DOCKER_HUB_ID/set-a-bookstore-backend:1.0.0
```

`kubectl apply -k .` applies both the app and monitoring resources. The manifests use CPU and memory requests and limits for both application tiers. `/health` checks the process and `/health?probe=readiness` also checks PostgreSQL. The submitted Secret uses disposable local demonstration credentials. Use your own Secret values for another environment. The demo order endpoint responds with a generated order ID. Book records persist on the PVC.

Run these commands in separate terminals:

```sh
kubectl -n bookstore port-forward svc/frontend 8082:80
kubectl -n bookstore port-forward svc/prometheus 9092:9090
kubectl -n bookstore port-forward svc/grafana 3002:3000
kubectl -n bookstore port-forward svc/backend 3003:3000
```

```sh
curl -i http://127.0.0.1:8082/api/books
curl -i -H 'Content-Type: application/json' -d '{"bookIds":[1]}' http://127.0.0.1:8082/api/orders
curl -s http://127.0.0.1:3003/metrics
```

## Q2. Monitoring and alerting

Prometheus scrapes `backend.bookstore.svc.cluster.local:3000/metrics`. It collects container CPU from kubelet/cAdvisor through the Kubernetes API proxy and Pod readiness from kube-state-metrics with its access scoped to bookstore Pods. Grafana connects to the Prometheus Service and provisions **Online Bookstore Monitoring** on startup. The local dev instance uses Grafana's default `admin` / `admin` login.

| Required PromQL | Interpretation |
|---|---|
| `sum(rate(http_requests_total[5m]))` | Requests per second over five minutes. |
| `sum by (status_code) (http_requests_total)` | Cumulative request count grouped by HTTP status. |
| `sum(rate(container_cpu_usage_seconds_total{namespace="bookstore", container!="", container!="POD"}[5m]))` | Total CPU usage in cores across matching bookstore containers. The Grafana CPU panel filters to the backend container. |

The fourth panel counts Ready backend containers from `kube_pod_container_status_ready`. The Grafana-managed 5xx rule evaluates every 20 seconds and alerts when the five-minute 5xx percentage exceeds 5% for two minutes. It suppresses alerting when total traffic is at or below 0.1 requests per second and treats an absent 5xx series as zero during healthy traffic.

To reproduce the alert in a disposable bookstore namespace, keep a direct loopback port-forward to the backend. Generate a baseline of successful `GET /api/books` requests and let Prometheus scrape it. Temporarily scale the bookstore database to zero and send requests directly to the backend port-forward to observe real HTTP 500s. Restore the database to one replica immediately after creating the test traffic. A five-minute rate can remain elevated after the backend has recovered, allowing the pending period to complete. Check the alert status, then allow the old errors to age out of the window.

## Evidence

- The original local registry test, API checks and persistence result are recorded in [deployment.txt](evidence/deployment.txt). [Docker Hub verification](evidence/docker-hub.txt) records both public releases and their rollouts.
- The updated storefront includes generated book photography. See the [desktop catalogue](evidence/storefront-desktop.png), [mobile catalogue](evidence/storefront-mobile.png), and [successful demo order](evidence/storefront-order.png).
- Screenshots and the dashboard JSON export are in [evidence](evidence/).
- The [dashboard](evidence/grafana-dashboard.png) shows the four panels with collected data. The [Firing alert screenshot](evidence/grafana-alert-firing.png) shows the result of the controlled test.
- Alert provisioning is in [bookstore-alert.yml](monitoring/grafana/bookstore-alert.yml). Prometheus scrape settings are in [prometheus.yml](prometheus/prometheus.yml).
- Grafana loads the dashboard, data source and alert from configuration files at startup. [Grafana alert provisioning documentation](https://grafana.com/docs/grafana/latest/alerting/set-up/provision-alerting-resources/file-provisioning/)
- Assignment source is the [official Set A repository](https://github.com/atindeRR/SSED-ESE-Set-A).
