# Курс Хекслета: шаги и автопроверка

Тексты шагов и чек-листы — материалы курса без открытой лицензии, в репо не копируются. Первоисточник — образ проверки `hexletprojects/ai_assisted_development_calendar_slot_project_ru`, каталог `/project/__data__/`:

- `steps/*.md` — тексты шагов (`40-spec.md` — проектирование, `50-implement.md` — реализация, `60-deploy.md` — Docker и деплой);
- `checklist.md` — что проверяют автопроверка и наставник;
- `review-checklist.md` — чек-лист ревью.

Достать:

```bash
docker run --rm hexletprojects/ai_assisted_development_calendar_slot_project_ru \
  tar c -C /project/__data__ . | tar x -C /tmp/hexlet-course
```

Без Docker — последним (самым маленьким) слоем образа через Docker Hub registry API: в нём `/project/`.

## Автопроверка `hexlet-check` (наши выводы из образа)

- Наш репозиторий монтируется в `code/` проекта проверки; `make setup` собирает образ по `Dockerfile` из корня нашего репо.
- Контейнер стартует сам, с `PORT=8080`; healthcheck — `curl http://localhost:8080/`.
- Тест один: Playwright `GET /` → 200. Про контракт, бронирования и тесты автопроверка не знает — это смотрит наставник.
- Включается флагом `tests_on` на стороне Хекслета; пока выключен, action пишет «Tests will run during review step» и проходит.
