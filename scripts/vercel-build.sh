#!/usr/bin/env bash
set -euo pipefail

case ${VERCEL_ENV:-} in
  production)
    : "${DATABASE_URL_UNPOOLED:?Set DATABASE_URL_UNPOOLED in Vercel Production before deploying}"
    npm run build
    DATABASE_URL="$DATABASE_URL_UNPOOLED" npm run db:migrate
    ;;
  preview|development)
    npm run build
    ;;
  *)
    echo 'VERCEL_ENV must identify the deployment target. Enable Vercel system environment variables.' >&2
    exit 1
    ;;
esac
