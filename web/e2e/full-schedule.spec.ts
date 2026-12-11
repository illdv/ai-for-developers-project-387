import { expect, test } from "@playwright/test";
import type { Slots } from "../src/client/types.gen.js";

// Своя спека — свой стенд (playwright.config.ts): заполненное окно блокирует
// слоты всех типов, на другие сценарии это не влияет.
test("все рабочие дни окна заняты — «Расписание заполнено» со ссылкой в каталог", async ({
  page,
  request,
}) => {
  const id = `e2e-full-${Date.now()}`;
  const created = await request.post("/api/event-types", {
    data: { id, title: "Весь день", durationMinutes: 540 },
  });
  expect(created.status()).toBe(201);

  // Тип на 540 минут — один слот 10:00 в каждый рабочий день окна; занимаем все.
  const { days } = (await (await request.get(`/api/event-types/${id}/slots`)).json()) as Slots;
  const workingDays = days.filter((day) => day.slots.length > 0);
  expect(workingDays.length).toBeGreaterThan(0);
  for (const day of workingDays) {
    expect(day.slots).toEqual(["10:00"]);
    const res = await request.post("/api/bookings", {
      data: {
        eventTypeId: id,
        start: `${day.date}T10:00`,
        guestName: "Анна",
        guestEmail: "anna@example.com",
      },
    });
    expect(res.status()).toBe(201);
  }

  await page.goto(`/event-types/${id}`);

  await expect(page.getByRole("heading", { name: "Расписание заполнено" })).toBeVisible();
  await expect(page.getByTestId("booking-calendar")).toHaveCount(0);
  await page.getByRole("link", { name: "Вернуться в каталог" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Kirill" })).toBeVisible();
});
