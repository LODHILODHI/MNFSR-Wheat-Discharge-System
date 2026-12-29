#!/bin/sh
set -eu

cd "$(dirname "$0")"

random_hex() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "$1"
  else
    od -An -N "$1" -tx1 /dev/urandom | tr -d ' \n'
  fi
}

if [ ! -f .env ]; then
  db_password="$(random_hex 16)"
  root_password="$(random_hex 16)"
  session_secret="$(random_hex 32)"
  admin_password="Mnfsr@$(random_hex 6)"

  cat > .env <<EOF
APP_PORT=80
DATABASE_NAME=mnfsr_wheat_discharge
DATABASE_USER=mnfsr
DATABASE_PASSWORD=${db_password}
MYSQL_ROOT_PASSWORD=${root_password}
SESSION_SECRET=${session_secret}
SESSION_DAYS=7
COOKIE_SECURE=false
SUPER_ADMIN_EMAIL=superadmin@mnfsr-wheat.local
SUPER_ADMIN_PASSWORD=${admin_password}
SUPER_ADMIN_NAME=MNFSR Super Admin
EOF

  echo "Created .env with generated secrets."
  echo "First Super Admin login: superadmin@mnfsr-wheat.local / ${admin_password}"
fi

docker compose up -d --build
docker compose up -d --force-recreate --no-deps nginx
docker compose ps
