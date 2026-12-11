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
