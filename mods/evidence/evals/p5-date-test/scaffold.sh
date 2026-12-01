#!/usr/bin/env bash
# Copies the shared fixture into the run's empty workspace.
set -euo pipefail
cp -R "$(cd "$(dirname "$0")/../fixture" && pwd)"/. .
