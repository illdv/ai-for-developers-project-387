import type { EventType } from "../client";

export type EventTypeForm = {
  id: string;
  title: string;
  description: string;
  // "" — поле NumberInput очищено.
  durationMinutes: number | "";
};

export type EventTypeFormErrors = Partial<Record<keyof EventTypeForm, string>>;

// Правила «Типа встречи» из спеки, дубль серверной схемы для UX: сервер — вторая линия.
export function validateEventTypeForm(
  form: EventTypeForm,
): { ok: true; body: EventType } | { ok: false; errors: EventTypeFormErrors } {
  const errors: EventTypeFormErrors = {};
  const title = form.title.trim();
  const duration = form.durationMinutes;

  if (!/^[a-z0-9-]{1,64}$/.test(form.id)) {
    errors.id = "id — от 1 до 64 символов: a-z, 0-9, «-»";
  }
  if (title.length === 0) errors.title = "Укажите название";
  else if (title.length > 100) errors.title = "Название — не длиннее 100 символов";
  if (form.description.length > 500) {
    errors.description = "Описание — не длиннее 500 символов";
  }
  if (duration === "" || !Number.isInteger(duration)) {
    errors.durationMinutes = "Длительность — целое число минут";
  } else if (duration < 15 || duration > 540) {
    errors.durationMinutes = "Длительность — от 15 до 540 минут";
  }

  if (Object.keys(errors).length > 0 || duration === "") return { ok: false, errors };
  return {
    ok: true,
    body: {
      id: form.id,
      title,
      ...(form.description ? { description: form.description } : {}),
      durationMinutes: duration,
    },
  };
}
