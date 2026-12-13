import type { Context } from "hono";
import type { z } from "zod";
import { errorBody } from "./api.js";
import type { components } from "./generated/api.js";

type BodyResult<T> = { ok: true; data: T } | { ok: false; response: Response };

type BodyField =
  | keyof components["schemas"]["EventType"]
  | keyof components["schemas"]["NewBooking"];

// Поля тел запросов для текста ошибки: название и что сказать, если значения нет.
// `pattern` — подсказка формата; поле с паттерном без подсказки — «непустое после
// обрезки», и его нарушение значит, что значения нет. Лимиты берутся из ошибки схемы.
const fields: Record<BodyField, { label: string; missing: string; pattern?: string }> = {
  id: { label: "id", missing: "Укажите id", pattern: "только a-z, 0-9 и «-», до 64 символов" },
  title: { label: "Название", missing: "Укажите название" },
  description: { label: "Описание", missing: "Укажите описание" },
  durationMinutes: { label: "Длительность", missing: "Укажите длительность" },
  eventTypeId: { label: "Тип встречи", missing: "Укажите тип встречи" },
  start: { label: "Время начала", missing: "Укажите время начала" },
  guestName: { label: "Имя", missing: "Укажите имя" },
  guestEmail: { label: "Email", missing: "Укажите email" },
  topic: { label: "Тема звонка", missing: "Укажите тему звонка" },
};

// Сервер хранит эти поля без пробелов по краям; лимиты схемы считаются после обрезки.
const trimmedFields = ["title", "guestName", "topic"] as const;

// Тело запроса по сгенерированной zod-схеме: невалидный JSON и нарушение схемы —
// 400 invalid_body с готовым к показу текстом по первой ошибке.
export async function readJsonBody<T extends z.ZodType>(
  c: Context,
  schema: T,
): Promise<BodyResult<z.output<T>>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return {
      ok: false,
      response: c.json(errorBody("invalid_body", "Тело запроса — не JSON"), 400),
    };
  }
  const parsed = schema.safeParse(trimFields(raw), { reportInput: true });
  if (!parsed.success) {
    const message = issueMessage(parsed.error.issues[0]);
    return { ok: false, response: c.json(errorBody("invalid_body", message), 400) };
  }
  return { ok: true, data: parsed.data };
}

function trimFields(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw;
  const body: Record<string, unknown> = { ...raw };
  for (const key of trimmedFields) {
    const value = body[key];
    if (typeof value === "string") body[key] = value.trim();
  }
  return body;
}

function issueMessage(issue: z.core.$ZodIssue): string {
  const key = issue.path[0];
  if (key === undefined) return "Тело запроса должно быть объектом";
  const field = fields[key as BodyField];
  switch (issue.code) {
    case "invalid_type":
      // Значения нет: в JSON undefined бывает только у отсутствующего поля.
      if (issue.input === undefined) return field.missing;
      if (issue.expected === "int") return `${field.label} — целое число`;
      if (issue.expected === "number") return `${field.label} — число`;
      if (issue.expected === "string") return `${field.label} — строка`;
      break;
    case "too_big":
      if (issue.origin === "string") {
        return `${field.label} — не длиннее ${issue.maximum} символов`;
      }
      return `${field.label} — не больше ${issue.maximum}`;
    case "too_small":
      if (issue.origin === "string") {
        return `${field.label} — не короче ${issue.minimum} символов`;
      }
      return `${field.label} — не меньше ${issue.minimum}`;
    case "invalid_format":
      if (issue.format === "regex") {
        return field.pattern ? `${field.label} — ${field.pattern}` : field.missing;
      }
      return `${field.label} — неверный формат`;
  }
  return `${field.label} — неверное значение`;
}
