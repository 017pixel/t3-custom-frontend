#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/runtime"
export APP_VERSION=0.1.17-nightly.20261216.6303 VITE_RELEASE_CHANNEL=nightly
exec node --env-file=../servers.env scripts/dev-runner.ts dev:web --share
