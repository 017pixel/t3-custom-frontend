#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/runtime"
exec node --env-file=../servers.env scripts/dev-runner.ts dev:web --share
