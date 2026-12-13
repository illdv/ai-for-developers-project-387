import { describe, expect, it } from "vitest";

import { validateBookingForm } from "./bookingForm";

const valid = { guestName: "Анна", guestEmail: "anna@example.com" };

describe("валидация формы бронирования", () => {
  it("принимает валидную форму и обрезает пробелы имени", () => {
    expect(validateBookingForm({ ...valid, guestName: "  Анна " })).toEqual({
      ok: true,
      guest: { guestName: "Анна", guestEmail: "anna@example.com" },
    });
  });

  it.each([
    ["guestName", { guestName: "" }],
    ["guestName", { guestName: "   " }],
    ["guestName", { guestName: "а".repeat(101) }],
    ["guestEmail", { guestEmail: "" }],
    ["guestEmail", { guestEmail: "anna.example.com" }],
    ["guestEmail", { guestEmail: "anna@" }],
    ["guestEmail", { guestEmail: "anna@example" }],
    ["guestEmail", { guestEmail: `${"a".repeat(64)}@${"b".repeat(186)}.com` }],
  ] as const)("ошибка в поле %s: %j", (field, patch) => {
    const result = validateBookingForm({ ...valid, ...patch });

    expect(result.ok).toBe(false);
    expect(result.ok ? {} : Object.keys(result.errors)).toEqual([field]);
  });

  it("пропускает имя из 100 символов и email из 254", () => {
    const email = `${"a".repeat(64)}@${"b".repeat(185)}.com`;
    expect(validateBookingForm({ guestName: "а".repeat(100), guestEmail: email }).ok).toBe(true);
  });
});

describe("тема звонка", () => {
  it("обрезает пробелы по краям и возвращает тему", () => {
    expect(validateBookingForm({ ...valid, topic: "  Обсудить проект  " })).toEqual({
      ok: true,
      guest: { ...valid, topic: "Обсудить проект" },
    });
  });

  it("без темы не добавляет поле topic", () => {
    const result = validateBookingForm(valid);

    expect(result.ok).toBe(true);
    expect(result.ok ? result.guest : {}).not.toHaveProperty("topic");
  });

  it("тема из пробелов равна отсутствию темы", () => {
    const result = validateBookingForm({ ...valid, topic: "   " });

    expect(result.ok).toBe(true);
    expect(result.ok ? result.guest : {}).not.toHaveProperty("topic");
  });

  it("принимает 200 символов после обрезки", () => {
    const topic = "а".repeat(200);
    expect(validateBookingForm({ ...valid, topic: `  ${topic}  ` })).toEqual({
      ok: true,
      guest: { ...valid, topic },
    });
  });

  it("отклоняет 201 символ после обрезки", () => {
    const result = validateBookingForm({ ...valid, topic: "а".repeat(201) });

    expect(result.ok).toBe(false);
    expect(result.ok ? {} : result.errors).toEqual({
      topic: "Тема звонка — не длиннее 200 символов",
    });
  });
});
