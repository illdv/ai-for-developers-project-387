#!/usr/bin/env bash
# Коммит реализации ссылается на тикет: заголовок feat/fix/refactor/perf/test/build/ci
# заканчивается на «(#N)». docs/chore/style/revert, merge и fixup/squash — без номера
# (в т.ч. коммиты release-please «chore(main): release …»).
set -euo pipefail

subject=$(head -n 1 "$1")

case "$subject" in
  Merge\ * | fixup!\ * | squash!\ * | amend!\ *) exit 0 ;;
esac

if [[ "$subject" =~ ^(feat|fix|refactor|perf|test|build|ci)(\(.+\))?!?:\ .+ ]] &&
  ! [[ "$subject" =~ \(#[0-9]+\)$ ]]; then
  echo "Коммит реализации ссылается на тикет: добавьте «(#N)» в конец заголовка — «feat: запись на свободный слот (#12)»." >&2
  echo "Заголовок: $subject" >&2
  exit 1
fi
