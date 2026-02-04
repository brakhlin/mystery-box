#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

eval "$(minikube -p minikube docker-env)"

cd "${ROOT_DIR}"

docker build -t misterybox/auth-service:local -f auth-service/Dockerfile .
docker build -t misterybox/user-service:local -f user-service/Dockerfile .
docker build -t misterybox/catalog-service:local -f catalog-service/Dockerfile .
docker build -t misterybox/asset-service:local -f asset-service/Dockerfile .
docker build -t misterybox/unboxing-service:local -f unboxing-service/Dockerfile .

kubectl apply -k k8s/overlays/dev
