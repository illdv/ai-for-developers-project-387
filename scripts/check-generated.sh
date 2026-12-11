#!/usr/bin/env bash
# Перегенерация контракта не должна менять файлы: openapi.yaml, SDK, серверные
# типы и zod-схемы (server/src/generated) обязаны совпадать с contract/main.tsp.
# На чистом checkout (CI) это же ловит незакоммиченный сгенерированный код.
set -euo pipefail

paths=(contract/openapi.yaml server/src/generated web/src/client)

snapshot() {
  find "${paths[@]}" -type f -print0 | sort -z | xargs -0 shasum
}

before=$(snapshot)
mise run generate >/dev/null
after=$(snapshot)

if [[ "$before" != "$after" ]]; then
  echo "Сгенерированный код расходится с контрактом. Запустите mise run generate и закоммитьте результат:" >&2
  diff <(echo "$before") <(echo "$after") >&2 || true
  exit 1
fi
