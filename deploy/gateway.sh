#!/usr/bin/env bash
# Connects Katta to the web gateway (Caddy) that Scenox Vault runs on this server.
#
# None of Scenox Vault's files are changed. The gateway joins Katta's network and
# is asked to use a combined setup: Scenox Vault's own Caddyfile, loaded exactly
# as it is, followed by Katta's sites. Both extra files live in the gateway's
# config volume. When the gateway restarts it begins with Scenox Vault alone, so a
# timer runs this every 30 seconds and adds Katta again. It does nothing when all
# is well, and new settings are tested before the gateway is asked to use them.
set -euo pipefail

GATEWAY=scenox-vault-caddy-1
NETWORK=katta_edge
HERE=/opt/katta
COMBINED=/config/katta/Caddyfile
SITES=/config/katta/katta.caddy
DOMAINS=(kattainterior.in www.kattainterior.in)

exec 9>"$HERE/.gateway.lock"
flock -n 9 || exit 0
say() { echo "katta-gateway: $*"; }
inside() { docker exec -i "$GATEWAY" "$@"; }

[ "$(docker inspect -f '{{.State.Running}}' "$GATEWAY" 2>/dev/null)" = true ] || { say "the gateway is not running; leaving it alone"; exit 0; }

if ! docker inspect -f '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}} {{end}}' "$GATEWAY" | grep -qw "$NETWORK"; then
  # The low priority keeps Scenox Vault's network as the gateway's own way out,
  # so its published ports and routes stay exactly as they were.
  docker network connect --gw-priority -100 "$NETWORK" "$GATEWAY"
  say "joined $NETWORK"
fi

# Real certificates only work once a name points here. Until then that name gets
# a temporary one, so the certificate service never sees requests that must fail.
# Once live a name stays live: a failed lookup must not take a working one away.
my_ip=$(ip -4 route get 1.1.1.1 | awk '{for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit }}')
wanted=$(cat "$HERE/katta.caddy")
mkdir -p "$HERE/live"
state=''
for domain in "${DOMAINS[@]}"; do
  if [ ! -f "$HERE/live/$domain" ]; then
    answer=$(curl -s -m 8 -H 'accept: application/dns-json' "https://1.1.1.1/dns-query?name=$domain&type=A" | grep -oE '"data":"[0-9.]+"' | cut -d'"' -f4 | sort -u | tr '\n' ' ' || true)
    if [ "$answer" = "$my_ip " ]; then touch "$HERE/live/$domain"; fi
  fi
  if [ -f "$HERE/live/$domain" ]; then tls=''; state="$state $domain=real"; else tls='tls internal'; state="$state $domain=temporary"; fi
  wanted=${wanted//__TLS_${domain}__/$tls}
done
combined=$(printf '%s\n' '# Written by /opt/katta/gateway.sh' 'import /etc/caddy/Caddyfile' "import $SITES")
same=yes
[ "$(inside cat "$SITES" 2>/dev/null || true)" = "$wanted" ] || same=no
[ "$(inside cat "$COMBINED" 2>/dev/null || true)" = "$combined" ] || same=no
if [ "$same" = yes ] && inside wget -qO- http://127.0.0.1:2019/config/apps/http/servers 2>/dev/null | grep -q 'katta-app:4000'; then exit 0; fi

# Prepared and tested beside the current files; they are replaced only if it passes.
trial=/config/katta/trial
inside sh -c "mkdir -p $trial"
printf '%s\n' "$wanted" | inside sh -c "cat > $trial/katta.caddy"
printf '%s\n' "$combined" | sed "s#$SITES#$trial/katta.caddy#" | inside sh -c "cat > $trial/Caddyfile"
if ! check=$(inside caddy validate --config "$trial/Caddyfile" --adapter caddyfile 2>&1); then
  printf '%s\n' "$check" | tail -2
  say "the new settings did not pass the check; nothing was changed"
  exit 1
fi
printf '%s\n' "$wanted" | inside sh -c "cat > $SITES"
printf '%s\n' "$combined" | inside sh -c "cat > $COMBINED"
inside rm -rf "$trial"
# A reload keeps open connections, including uploads in progress. If it is
# refused, the gateway simply carries on with the settings it already has.
if ! result=$(inside caddy reload --config "$COMBINED" --adapter caddyfile 2>&1); then
  printf '%s\n' "$result" | tail -2
  say "the gateway kept its previous settings"
  exit 1
fi
say "connected; certificates:$state"
