#!/usr/bin/env bash
# Blue-Green deployment helper for ShopEase.
#   blue  -> container shopease-blue  on 127.0.0.1:3001
#   green -> container shopease-green on 127.0.0.1:3002
# Nginx (port 80) proxies to whichever colour is "active".
# Usage: bluegreen.sh deploy <build> | health | switch | verify | rollback | status
set -euo pipefail

STATE_DIR=/var/lib/shopease
UPSTREAM_FILE=/etc/nginx/shopease-upstream.conf
mkdir -p "$STATE_DIR"

port_of() { if [ "$1" = "blue" ]; then echo 3001; else echo 3002; fi; }
other_of() { if [ "$1" = "blue" ]; then echo green; else echo blue; fi; }
active() { cat "$STATE_DIR/active" 2>/dev/null || echo none; }
target() { cat "$STATE_DIR/target"; }

point_nginx_to() {
  local colour=$1
  printf 'server 127.0.0.1:%s;\n' "$(port_of "$colour")" > "$UPSTREAM_FILE"
  sudo /usr/sbin/nginx -t
  sudo /usr/sbin/nginx -s reload
}

cmd=${1:-status}
case "$cmd" in
  deploy)
    build=${2:?build number required}
    cur=$(active)
    if [ "$cur" = "blue" ]; then tgt=green; else tgt=blue; fi
    echo "$tgt" > "$STATE_DIR/target"
    echo "Active environment: $cur  ->  deploying build $build to idle environment: $tgt"
    docker rm -f "shopease-$tgt" >/dev/null 2>&1 || true
    docker run -d --name "shopease-$tgt" --restart unless-stopped \
      -p "127.0.0.1:$(port_of "$tgt"):3000" \
      -e APP_VERSION="build-$build" -e DEPLOY_COLOR="$tgt" \
      "shopease:$build"
    ;;

  health)
    tgt=$(target); port=$(port_of "$tgt")
    echo "Health-checking $tgt on port $port ..."
    for i in $(seq 1 30); do
      if body=$(curl -fsS "http://127.0.0.1:$port/health" 2>/dev/null) && echo "$body" | grep -q '"status":"UP"'; then
        echo "Healthy after $i attempt(s): $body"
        exit 0
      fi
      sleep 2
    done
    echo "Health check FAILED for $tgt - removing it; live traffic stays on $(active)"
    docker logs --tail 50 "shopease-$tgt" || true
    docker rm -f "shopease-$tgt" || true
    exit 1
    ;;

  switch)
    tgt=$(target)
    echo "Switching Nginx traffic to $tgt ..."
    point_nginx_to "$tgt"
    previous=$(active)
    echo "$previous" > "$STATE_DIR/previous"
    echo "$tgt" > "$STATE_DIR/active"
    echo "Traffic now on $tgt (previous: $previous, kept running for instant rollback)"
    ;;

  verify)
    tgt=$(target)
    for i in $(seq 1 10); do
      if curl -fsS http://127.0.0.1/health | grep -q "\"color\":\"$tgt\""; then
        echo "Verified: public endpoint is served by $tgt"
        exit 0
      fi
      sleep 2
    done
    echo "Verification failed - rolling back"
    bash "$0" rollback
    exit 1
    ;;

  rollback)
    prev=$(cat "$STATE_DIR/previous" 2>/dev/null || other_of "$(active)")
    if docker ps --format '{{.Names}}' | grep -qx "shopease-$prev"; then
      point_nginx_to "$prev"
      echo "$prev" > "$STATE_DIR/active"
      echo "Rolled back: traffic on $prev"
    else
      echo "No running $prev environment to roll back to"; exit 1
    fi
    ;;

  status)
    echo "Active environment: $(active)"
    docker ps --filter name=shopease- --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
    curl -fsS http://127.0.0.1/health && echo
    ;;

  *) echo "Usage: $0 deploy <build>|health|switch|verify|rollback|status"; exit 2 ;;
esac
