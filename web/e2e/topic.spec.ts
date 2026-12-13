import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import type { Slots } from "../src/client/types.gen.js";
import { showDay } from "./calendar.js";

const guest = { guestName: "Анна", guestEmail: "anna@example.com" };

// Тип с уникальным id: сервер общий на файл, повторы не ловят 409.
async function createType(request: APIRequestContext) {
  const id = `e2e-topic-${Date.now()}`;
  const title = `Звонок ${id}`;
  const res = await request.post("/api/event-types", {
    data: { id, title, durationMinutes: 30 },
  });
  expect(res.status()).toBe(201);
  return { id, title };
}

// Первый день со слотами и его первый слот — из ответа сервера, не из часов браузера.
async function firstFreeSlot(request: APIRequestContext, id: string) {
  const { days } = (await (await request.get(`/api/event-types/${id}/slots`)).json()) as Slots;
  const day = days.find((d) => d.slots.length > 0)!;
  return { date: day.date, start: day.slots[0] };
}

async function openForm(page: Page, date: string) {
  await (await showDay(page.getByTestId("booking-calendar"), date)).click();
  await page.getByRole("group", { name: "Свободное время" }).getByRole("button").first().click();
}

test("гость указывает тему звонка: поле есть, тема видна на экране успеха", async ({
  page,
  request,
}) => {
  const type = await createType(request);
  const slot = await firstFreeSlot(request, type.id);
  await page.goto(`/event-types/${type.id}`);
  await openForm(page, slot.date);

  await expect(page.getByLabel("Тема звонка")).toBeVisible();
  await page.getByLabel("Имя").fill(guest.guestName);
  await page.getByLabel("Email").fill(guest.guestEmail);
  await page.getByLabel("Тема звонка").fill("Обсудить проект");
  await page.getByRole("button", { name: "Записаться" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Вы записаны");
  await expect(page.getByTestId("booking-topic")).toHaveText("Тема звонка: Обсудить проект");
});

test("гость без темы: на экране успеха нет блока темы", async ({ page, request }) => {
  const type = await createType(request);
  const slot = await firstFreeSlot(request, type.id);
  await page.goto(`/event-types/${type.id}`);
  await openForm(page, slot.date);

  await page.getByLabel("Имя").fill(guest.guestName);
  await page.getByLabel("Email").fill(guest.guestEmail);
  await page.getByRole("button", { name: "Записаться" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Вы записаны");
  await expect(page.getByTestId("booking-topic")).toHaveCount(0);
});
