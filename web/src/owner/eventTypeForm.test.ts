import { describe, expect, it } from "vitest";

import { validateEventTypeForm, type EventTypeForm } from "./eventTypeForm";

const valid: EventTypeForm = {
  id: "demo-60",
  title: "Разбор проекта",
  description: "",
  durationMinutes: 60,
};

describe("валидация формы типа встречи", () => {
  it("принимает валидную форму и отдаёт тело запроса без пустого описания", () => {
    expect(validateEventTypeForm(valid)).toEqual({
      ok: true,
      body: { id: "demo-60", title: "Разбор проекта", durationMinutes: 60 },
    });
  });

  it("обрезает пробелы названия и сохраняет описание", () => {
    expect(validateEventTypeForm({ ...valid, title: "  Звонок ", description: "Коротко" })).toEqual(
      {
        ok: true,
        body: { id: "demo-60", title: "Звонок", description: "Коротко", durationMinutes: 60 },
      },
    );
  });

  it.each([
    ["id", { id: "Demo" }],
    ["id", { id: "demo call" }],
    ["id", { id: "" }],
    ["id", { id: "a".repeat(65) }],
    ["title", { title: "   " }],
    ["title", { title: "а".repeat(101) }],
    ["description", { description: "а".repeat(501) }],
    ["durationMinutes", { durationMinutes: 14 }],
    ["durationMinutes", { durationMinutes: 541 }],
    ["durationMinutes", { durationMinutes: 30.5 }],
    ["durationMinutes", { durationMinutes: "" }],
  ] as const)("ошибка в поле %s: %j", (field, patch) => {
    const result = validateEventTypeForm({ ...valid, ...patch });

    expect(result.ok).toBe(false);
    expect(result.ok ? {} : Object.keys(result.errors)).toEqual([field]);
  });

  it("пропускает границы 15 и 540 минут, 64 символа id, 100 названия, 500 описания", () => {
    const edge = {
      id: "a".repeat(64),
      title: "а".repeat(100),
      description: "а".repeat(500),
    };
    expect(validateEventTypeForm({ ...edge, durationMinutes: 15 }).ok).toBe(true);
    expect(validateEventTypeForm({ ...edge, durationMinutes: 540 }).ok).toBe(true);
  });
});
