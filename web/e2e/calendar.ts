import { expect, type Locator } from "@playwright/test";
import { formatDate } from "../src/format.js";

// Кнопка дня в календаре по подписи «8 декабря 2026» — как её называет и таблица владельца.
export function dayButton(calendar: Locator, date: string) {
  return calendar.getByRole("button", { name: formatDate(date), exact: true });
}

// Окно захватывает не больше двух месяцев: день не виден — листаем в доступную сторону.
export async function showDay(calendar: Locator, date: string) {
  await expect(calendar).toBeVisible();
  const day = dayButton(calendar, date);
  if (!(await day.isVisible())) {
    const next = calendar.getByRole("button", { name: "Следующий месяц" });
    const previous = calendar.getByRole("button", { name: "Предыдущий месяц" });
    await ((await next.isEnabled()) ? next : previous).click();
  }
  await expect(day).toBeVisible();
  return day;
}
