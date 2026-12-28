#!/bin/sh
set -eu

cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Missing .env. Copy .env.docker.example to .env and set the passwords first."
  exit 1
fi

docker compose up -d --build
docker compose ps
