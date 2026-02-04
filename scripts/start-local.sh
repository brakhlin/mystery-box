#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
POSTGRES_CONTAINER="misterybox-postgres"
POSTGRES_PASSWORD="postgres"
POSTGRES_USER="postgres"
POSTGRES_PORT="5432"

ensure_postgres() {
  if ! docker info >/dev/null 2>&1; then
    echo "Docker is not running. Please start Docker Desktop."
    exit 1
  fi

  if ! docker ps -a --format '{{.Names}}' | grep -q "^${POSTGRES_CONTAINER}$"; then
    echo "Starting Postgres container..."
    docker run -d \
      --name "${POSTGRES_CONTAINER}" \
      -e POSTGRES_PASSWORD="${POSTGRES_PASSWORD}" \
      -e POSTGRES_USER="${POSTGRES_USER}" \
      -p "${POSTGRES_PORT}:5432" \
      postgres:16-alpine
  else
    if ! docker ps --format '{{.Names}}' | grep -q "^${POSTGRES_CONTAINER}$"; then
      echo "Starting existing Postgres container..."
      docker start "${POSTGRES_CONTAINER}"
    fi
  fi

  echo "Waiting for Postgres to be ready..."
  for _ in {1..30}; do
    if docker exec "${POSTGRES_CONTAINER}" pg_isready -U "${POSTGRES_USER}" >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done

  for db in auth_service user_service catalog_service asset_service unboxing_service; do
    docker exec "${POSTGRES_CONTAINER}" psql -U "${POSTGRES_USER}" -tc "SELECT 1 FROM pg_database WHERE datname='${db}'" | grep -q 1 \
      || docker exec "${POSTGRES_CONTAINER}" psql -U "${POSTGRES_USER}" -c "CREATE DATABASE ${db}"
  done
}

ensure_postgres

echo "Starting Minikube..."
"${ROOT_DIR}/server/scripts/minikube-start.sh"

echo "Deploying backend services..."
"${ROOT_DIR}/server/scripts/deploy-dev.sh"

echo "Waiting for service pods..."
kubectl rollout status deployment/auth-service --timeout=180s
kubectl rollout status deployment/user-service --timeout=180s
kubectl rollout status deployment/catalog-service --timeout=180s
kubectl rollout status deployment/asset-service --timeout=180s
kubectl rollout status deployment/unboxing-service --timeout=180s

echo "Starting port-forwarding..."
"${ROOT_DIR}/server/scripts/port-forward.sh" &
PORT_FORWARD_PID=$!

cleanup() {
  echo "Stopping port-forwarding..."
  kill "${PORT_FORWARD_PID}" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "Starting client web app..."
cd "${ROOT_DIR}/client"
if [ ! -d "node_modules" ]; then
  echo "Installing client dependencies..."
  npm install
fi

NEXT_DISABLE_TURBOPACK=1 npx nx dev web
