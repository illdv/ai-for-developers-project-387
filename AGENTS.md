# AGENTS.md

## Команды

- `mise run check` — все проверки (oxlint, oxfmt, typos, jactionlint, knip, typecheck, тесты API, Playwright, «перегенерация без диффа»). Должна быть зелёной до завершения любой задачи.
- `mise run generate` — TypeSpec (`contract/main.tsp`) → `contract/openapi.yaml` (+ vacuum) → SDK `web/src/client`, типы `server/src/generated/api.ts` и zod-схемы `server/src/generated/zod` (валидация тел запросов и проверка ответов в API-тестах). Сгенерированное коммитится, руками не правится.
- `mise run dev` — сервер (3000) и веб (5173). Фоном: `mise daemons start` / `mise daemons stop` / `mise daemons ls`.
- `mise run install` — npm-зависимости; `mise run build` — сборка обоих пакетов.
- Точечно: `npm run lint`, `npm run typecheck`, `npm test -w server`, `mise run e2e` (Playwright).

## Гетчи окружения

- В неинтерактивном shell (агент, CI-скрипты) mise нет в PATH — вызывай `~/.local/bin/mise` или `mise exec -- <команда>`.
- oxlint, oxfmt и knip — инструменты mise (версии в `mise.toml`), НЕ npm-зависимости. Не добавляй их в package.json.
- `contract/` на TypeScript 5 (peer `openapi-typescript`), `server/` и `web/` — на TypeScript 7; Temporal в типах сервера — через `lib: ESNext.Temporal`.
- Playwright поднимает отдельный стенд (свой сервер + `vite preview`) на каждый `web/e2e/*.spec.ts`: данные в памяти общие только внутри файла — id создавайте уникальными.
- `gh pr view --json …` падает на устаревшем `projectCards`; читайте и правьте PR через `gh api repos/{owner}/{repo}/pulls/N`.

## Устройство

- Монорепо npm workspaces: `contract/` — TypeSpec-контракт и генераторы, `server/` — Hono API (entry `src/index.ts`, фабрика `createApp({ now, eventTypes, webDir? })` в `src/app.ts`; `webDir` — собранный web для прода/Docker), `web/` — Vite + React + Mantine, API только через SDK `web/src/client`.
- Референс продукта — `cal.com/kirill-demo-386` (аналог Cal.com; по ссылке видна только гостевая сторона, экраны владельца — в README.md «Что берём из референса Cal.com»). План и статус шагов — `docs/plan.md`.
- Приложение перенесено из первого проекта `illdv/ai-for-developers-project-386` (спека — issue 386#11, тикеты и PR реализации — там же). Голые `#N` в коммитах до переноса — трекер 386; новые тикеты — в этом репо.
- Требования шагов курса и автопроверки `hexlet-check` (Dockerfile в корне, `GET /` → 200 на `PORT=8080`): сверяй результат шага по текстам из образа проверки — где они и как достать, в `docs/agents/course.md`.
- Git-хуки — hk (`hk.pkl`): pre-commit форматирует staged-файлы, commit-msg проверяет формат сообщения, pre-push гоняет полные проверки.
- Времена в API — строки ISO в таймзоне владельца Europe/Moscow; правила окна бронирования — в README.md и docs/plan.md.

## Agent skills

### Вызов скиллов

Названный человеком скилл (`/to-spec`, `/implement-spec`, …) загружай штатным механизмом харнесса по точному ID — Claude Code: Skill tool, OpenCode: `skill`, omp: `read skill://<id>` — и проходи все его шаги, включая вопросы человеку. Скиллы с `disable-model-invocation: true` скрыты из списка, но загружаются по ID.

В GitHub Actions задавай вопросы в обсуждении issue или PR и жди следующего вызова. Перед продолжением прочитай обсуждение через `gh`.

### `/implement-spec`

Локально интеграционная ветка — в отдельном worktree, рабочая директория сессии остаётся на `main` (только чтение). В GitHub Actions интеграционная ветка — уже созданная OpenCode ветка `opencode/…`: заверши работу на ней, иначе приложение не опубликует PR. Для каждого тикета передай исполнителю абсолютный путь отдельного worktree; на раннере держи их внутри рабочей директории и удали перед публикацией.

Передай в PR ссылки на обращение, спецификацию, тикеты и конкретный комментарий согласования. Заполни `.github/pull_request_template.md`, укажи `Closes #N` для каждой закрываемой задачи. Не выдавай ещё не запущенный CI за пройденный. На замечания в PR отвечай правками в той же ветке, без мержа.

### Issue tracker

Issues живут в GitHub Issues репозитория, операции через `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Пять канонических ролей: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` в корне + `docs/adr/`. See `docs/agents/domain.md`.

## Правила

- Коммиты и пуши — только по явной команде человека.
- В GitHub Actions при запросе на анализ оставляй дерево чистым: OpenCode сам публикует незакоммиченные правки. При явном разрешении на публикацию создай коммиты сам до завершения сессии, чтобы их сообщения соответствовали правилам ниже.
- Коммиты — Conventional Commits: `feat`, `fix`, `refactor`, `perf`, `test`, `build`, `ci`, `docs`, `chore`, `style`, `revert`.
- Коммит реализации (`feat`/`fix`/`refactor`/`perf`/`test`/`build`/`ci`) ссылается на тикет, который он закрывает: `feat: запись на свободный слот (#12)` (проверяет commit-msg хук).
- Не отключай правила линтеров ради прохождения проверки. Исключение — узкое (файл + правило), с причиной и согласием человека.
