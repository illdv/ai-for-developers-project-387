import { expect, test } from "@playwright/test";
import type { Slots } from "../src/client/types.gen.js";
import { formatDate, formatInterval } from "../src/format.js";
import { showDay } from "./calendar.js";

// Сценарий использования из README целиком: владелец создаёт тип, гость
// записывается через каталог, встреча появляется у владельца, а её время
// больше не предлагается ни одному типу.
test("тип → каталог → слот → форма → встреча в списке владельца", async ({ page, request }) => {
  const id = `e2e-journey-${Date.now()}`;
  const title = `Разбор проекта ${id}`;
  const guest = { name: "Борис", email: "boris@example.com" };

  await page.goto("/owner");
  await expect(page.getByText("Предстоящих встреч нет")).toBeVisible();
  await page.getByLabel("id").fill(id);
  await page.getByLabel("Название").fill(title);
  await page.getByLabel("Длительность, минуты").fill("30");
  await page.getByRole("button", { name: "Создать" }).click();
  await expect(page.getByRole("alert")).toHaveText("Тип создан — гость уже видит его в каталоге");

  await page.goto("/");
  await page.getByRole("link", { name: new RegExp(title) }).click();

  // День со свободными слотами — из ответа сервера, не из часов браузера.
  const { days } = (await (await request.get(`/api/event-types/${id}/slots`)).json()) as Slots;
  const { date, slots: free } = days.find((day) => day.slots.length > 0)!;
  const start = free[0];
  const interval = formatInterval(start, 30);
  await (await showDay(page.getByTestId("booking-calendar"), date)).click();
  await page.getByRole("button", { name: interval }).click();
  await page.getByLabel("Имя").fill(guest.name);
  await page.getByLabel("Email").fill(guest.email);
  await page.getByRole("button", { name: "Записаться" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Вы записаны");

  await page.goto("/owner");
  const rows = page.getByRole("table").getByRole("row");
  await expect(rows).toHaveCount(2);
  const meeting = rows.nth(1);
  await expect(meeting).toContainText(title);
  await expect(meeting).toContainText("30 мин");
  await expect(meeting).toContainText(`${formatDate(date)} · ${interval}`);
  await expect(meeting).toContainText(guest.name);
  await expect(meeting).toContainText(guest.email);
  await expect(page.getByText("Предстоящих встреч нет")).toHaveCount(0);

  // То же время другим типом: слот не предлагается.
  await page.goto("/event-types/30min");
  await (await showDay(page.getByTestId("booking-calendar"), date)).click();
  const slots = page.getByRole("group", { name: "Свободное время" });
  await expect(slots.getByRole("button").first()).toBeVisible();
  await expect(slots.getByRole("button", { name: formatInterval(start, 30) })).toHaveCount(0);

  // Встреча другого типа попадает в тот же список, порядок — по началу.
  const later = await request.post("/api/bookings", {
    data: {
      eventTypeId: "15min",
      start: `${date}T${free[1]}`,
      guestName: "Вера",
      guestEmail: "vera@example.com",
    },
  });
  expect(later.status()).toBe(201);
  await page.goto("/owner");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText(title);
  await expect(rows.nth(2)).toContainText("Встреча на 15 минут");
  await expect(rows.nth(2)).toContainText("Вера");
});
