#!/usr/bin/env bash
# Puts the newest code on GitHub's main branch live. A timer runs this every minute.
# If anything fails, the version that was live stays live, or comes back.
# This file and docker-compose.yml are installed by hand: a push cannot change them.
set -euo pipefail
cd /opt/katta
exec 9>.update.lock
flock -n 9 || exit 0

github=https://github.com/dhruvdk0803/stellar-kookaburra-katta.git
site=https://www.kattainterior.in
keep=5

commit=$(timeout 30 git ls-remote "$github" refs/heads/main 2>/dev/null | cut -f1) || true
[[ $commit =~ ^[0-9a-f]{40}$ ]] || exit 0            # GitHub did not answer: next minute
[ "$commit" != "$(cat .last-commit 2>/dev/null || true)" ] || exit 0

echo "katta-update: found ${commit:0:7}"
# Old photo originals are in the repository but not in the site, so they are not downloaded.
if [ ! -d repo/.git ]; then
  git init -q repo
  git -C repo remote add origin "$github"
  git -C repo config remote.origin.promisor true
  git -C repo config remote.origin.partialclonefilter blob:none
  git -C repo sparse-checkout set --no-cone '/*' '!/public/images/products/' '!/public/images/apollo/' '!/public/images/ebco/' \
    '!/public/images/jivanjor/' '!/public/images/categories/' '!/public/images/brands/' '!/public/images/plumbing/'
fi
timeout 300 git -C repo fetch -q --depth 1 --filter=blob:none origin "$commit"
timeout 300 git -C repo checkout -q --force --detach "$commit"
git -C repo clean -fdq
# From here a failure is the code's, so it is not tried again until the next push.
echo "$commit" > .last-commit

version="$(date +%Y%m%d-%H%M%S)-${commit:0:7}"
build() { nice -n 15 docker build -q --build-arg KATTA_COMMIT="$commit" -t "katta-app:$version" repo > /dev/null; }
build || { sleep 20; build; } || { echo "katta-update: ${commit:0:7} did not build or its tests failed. The live site was not touched."; exit 1; }

systemctl start katta-backup.service
before=$(grep ^KATTA_VERSION= .env | cut -d= -f2)
run() { sed -i "s/^KATTA_VERSION=.*/KATTA_VERSION=$1/" .env; docker compose up -d --wait --wait-timeout 90 app > /dev/null 2>&1; }
works() {
  curl -fsS -m 15 "$site/api/version" | grep "$commit" > /dev/null || return 1
  curl -fsS -m 20 "$site/api/catalog/list" -o /dev/null || return 1
  for page in / /shop /about; do curl -fsS -m 20 "$site$page" | grep 'id="page-data"' > /dev/null || return 1; done
}
if run "$version" && { works || { sleep 5; works; }; }; then
  docker tag "katta-app:$version" katta-app:latest
  echo "katta-update: ${commit:0:7} is live as $version. Before it: $before"
else
  docker compose logs app --tail 20 --no-log-prefix || true
  run "$before" || true
  echo "katta-update: ${commit:0:7} did not work, so $before is live again."
  exit 1
fi
# Only Katta's own older versions, and never the one to go back to.
docker image ls katta-app --format '{{.CreatedAt}}\t{{.Tag}}' | sort -r | cut -f2 | grep -vxE "latest|$version|$before" | tail -n +$keep \
  | while read -r old; do docker image rm "katta-app:$old" > /dev/null 2>&1 || true; done || true
