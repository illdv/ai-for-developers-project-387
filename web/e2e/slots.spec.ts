import { expect, test } from "@playwright/test";
import type { SchedulingPolicy, Slots } from "../src/client/types.gen.js";
import { formatInterval } from "../src/format.js";
import { dayButton, showDay } from "./calendar.js";

// Даты берём из ответов сервера, а не из часов браузера; сервер общий на прогон,
// поэтому ожидаемые слоты — из ответа, а не константы.
test("гость выбирает доступный день и видит его слоты с интервалом", async ({ page, request }) => {
  const policy = (await (await request.get("/api/scheduling-policy")).json()) as SchedulingPolicy;
  const { days } = (await (await request.get("/api/event-types/30min/slots")).json()) as Slots;
  const open = days.find((d) => d.slots.length > 0)!;
  const closed = days.find((d) => d.slots.length === 0)!;

  await page.goto("/event-types/30min");

  const calendar = page.getByTestId("booking-calendar");
  await expect(dayButton(calendar, policy.bookingWindow.startDate)).toBeVisible();
  await expect(calendar.getByRole("button", { name: "Предыдущий месяц" })).toBeDisabled();

  await expect(await showDay(calendar, closed.date)).toBeDisabled();
  await (await showDay(calendar, open.date)).click();

  const slots = page.getByRole("group", { name: "Свободное время" });
  await expect(slots.getByRole("button")).toHaveText(
    open.slots.map((start) => formatInterval(start, 30)),
  );

  await showDay(calendar, policy.bookingWindow.endDate);
  await expect(calendar.getByRole("button", { name: "Следующий месяц" })).toBeDisabled();
});
