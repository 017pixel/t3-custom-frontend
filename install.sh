#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
host=${1:?Pass the Tailscale DNS name without port}
login=${2:?Pass your GitHub login}
[[ $host =~ ^[a-zA-Z0-9.-]+\.ts\.net$ && $login =~ ^[a-zA-Z0-9-]+$ ]] || exit 2
[[ ! -e runtime ]] || { echo "runtime exists, refusing to overwrite"; exit 1; }
base=05f5f232e6c08c39f74124dfcb7d13fe9847d31f
tmp=$(mktemp -d .install.XXXXXX)
trap 'rm -rf "$tmp"' EXIT
git init -q "$tmp"
git -C "$tmp" fetch --depth=1 https://github.com/pingdotgg/t3code.git "$base"
git -C "$tmp" checkout -q --detach "$base"
cp -a overlay/. "$tmp/"
rm "$tmp/apps/web/src/components/chat/ThreadDetailsCard.browser.test.tsx"
find "$tmp/apps/web" -type f \( -name '*.ts' -o -name '*.tsx' \) -exec sed -i "s/frontend.example.invalid:5733/$host:5733/g;s/example-github-user/$login/g" {} +
(cd "$tmp" && vp i --frozen-lockfile)
mv "$tmp" runtime
