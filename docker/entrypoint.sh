#!/bin/sh
set -eu

mkdir -p "${UPLOAD_DIR:-/app/storage/uploads}"

if [ -z "${DATABASE_URL:-}" ]; then
  export DATABASE_URL="mysql://${DATABASE_USER}:${DATABASE_PASSWORD}@${DATABASE_HOST}:${DATABASE_PORT:-3306}/${DATABASE_NAME}"
fi

echo "Applying database migrations..."
attempt=1
until npx prisma migrate deploy; do
  if [ "$attempt" -ge 40 ]; then
    echo "Database migration failed."
    exit 1
  fi
  echo "Database is not ready yet. Retrying (${attempt}/40)..."
  attempt=$((attempt + 1))
  sleep 3
done

echo "Ensuring the Super Admin account exists..."
npx prisma db seed

echo "Starting MNFSR Wheat Discharge System..."
exec npx next start --hostname 0.0.0.0 --port "${PORT:-3000}"
