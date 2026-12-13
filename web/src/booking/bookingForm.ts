import type { NewBooking } from "../client";

type Guest = Pick<NewBooking, "guestName" | "guestEmail" | "topic">;
export type BookingFormErrors = Partial<Record<keyof Guest, string>>;

// Формат email как у z.email() на сервере (zod 4, regexes.email).
const emailPattern =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

// Правила полей гостя из спеки, дубль серверной схемы для UX: сервер — вторая линия.
export function validateBookingForm(
  form: Guest,
): { ok: true; guest: Guest } | { ok: false; errors: BookingFormErrors } {
  const errors: BookingFormErrors = {};
  const guestName = form.guestName.trim();
  const topic = form.topic?.trim() ?? "";

  if (guestName.length === 0) errors.guestName = "Укажите имя";
  else if (guestName.length > 100) errors.guestName = "Имя — не длиннее 100 символов";
  if (!emailPattern.test(form.guestEmail)) errors.guestEmail = "Неверный формат email";
  else if (form.guestEmail.length > 254) errors.guestEmail = "Email — не длиннее 254 символов";
  if (topic.length > 200) errors.topic = "Тема звонка — не длиннее 200 символов";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    guest: { guestName, guestEmail: form.guestEmail, ...(topic ? { topic } : {}) },
  };
}
