#!/bin/sh
# Liga o banco de desenvolvimento numa máquina Docker só deste projeto e grava as chaves locais em .env.local.
set -e
cd "$(dirname "$0")/.."
colima status dashboard-white >/dev/null 2>&1 || colima start dashboard-white --activate=false --ssh-config=false --cpu 2 --memory 2 --disk 20
export DOCKER_HOST="unix://$HOME/.colima/dashboard-white/docker.sock"
supabase start -x studio,realtime,imgproxy,edge-runtime,logflare,vector,postgres-meta,supavisor >/dev/null
if lsof -nP -iTCP:56321-56324 -sTCP:LISTEN | grep -q '\*:'; then echo "AVISO: o banco está aberto para a rede. Em ~/.colima/dashboard-white/colima.yaml, em docker, use default-network-opts / bridge / com.docker.network.bridge.host_binding_ipv4: 127.0.0.1"; fi
touch .env.local
gravar() { grep -q "^$1=" .env.local || printf '%s=%s\n' "$1" "$2" >> .env.local; }
eval "$(supabase status -o env 2>/dev/null | grep -E '^[A-Z_]+=')"
gravar SITE_URL http://localhost:3310
gravar SUPABASE_URL "$API_URL"
gravar SUPABASE_PUBLISHABLE_KEY "$PUBLISHABLE_KEY"
gravar SUPABASE_SECRET_KEY "$SECRET_KEY"
gravar MAILPIT_URL "http://127.0.0.1:56324"
gravar CRON_SECRET "$(openssl rand -hex 24)"
gravar SEMENTE_SENHA "$(openssl rand -hex 8)"
echo "Banco ligado. E-mails de teste: http://127.0.0.1:56324"
