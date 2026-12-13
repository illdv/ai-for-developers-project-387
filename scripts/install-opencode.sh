#!/usr/bin/env bash
set -euo pipefail
cd "$RUNNER_TEMP"
curl -fsSL https://github.com/anomalyco/opencode/releases/download/v1.19.6/opencode-linux-x64.tar.gz -o opencode.tar.gz
echo '47734e08968b30cc22a0bffb6d9feeed76ad4aa743213a12122040392d09a057  opencode.tar.gz' | sha256sum --check
mkdir -p cli
tar -xzf opencode.tar.gz -C cli opencode
echo "$RUNNER_TEMP/cli" >> "$GITHUB_PATH"
