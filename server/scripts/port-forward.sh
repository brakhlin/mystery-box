#!/usr/bin/env bash
set -euo pipefail

forward_loop() {
  local svc="$1"
  local port="$2"

  while true; do
    kubectl port-forward "service/${svc}" "${port}:${port}" || true
    sleep 2
  done
}

forward_loop auth-service 3001 &
forward_loop catalog-service 3002 &
forward_loop user-service 3003 &
forward_loop asset-service 3004 &
forward_loop unboxing-service 3005 &

cleanup() {
  pkill -P "$$" >/dev/null 2>&1 || true
}
trap cleanup EXIT

wait
