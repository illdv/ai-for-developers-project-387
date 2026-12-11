import { expect, test, type APIRequestContext } from "@playwright/test";
import type { Slots } from "../src/client/types.gen.js";
import { formatInterval } from "../src/format.js";
import { showDay } from "./calendar.js";

const guest = { guestName: "Анна", guestEmail: "anna@example.com" };

// Тип с уникальным id: сервер общий на файл, повторы не ловят 409.
async function createType(request: APIRequestContext, durationMinutes: number) {
  const id = `e2e-book-${Date.now()}`;
  const title = `Звонок ${id}`;
  const res = await request.post("/api/event-types", { data: { id, title, durationMinutes } });
  expect(res.status()).toBe(201);
  return { id, title };
}

// Первый день со слотами и его первый слот — из ответа сервера, не из часов браузера.
async function firstFreeSlot(request: APIRequestContext, id: string) {
  const { days } = (await (await request.get(`/api/event-types/${id}/slots`)).json()) as Slots;
  const day = days.find((d) => d.slots.length > 0)!;
  return { date: day.date, start: day.slots[0], next: day.slots[1] };
}

test("гость бронирует слот: день → слот → форма → экран успеха, слот пропадает", async ({
  page,
  request,
}) => {
  const type = await createType(request, 30);
  const slot = await firstFreeSlot(request, type.id);
  await page.goto(`/event-types/${type.id}`);

  const calendar = page.getByTestId("booking-calendar");
  await (await showDay(calendar, slot.date)).click();
  await expect(page.getByLabel("Имя")).toHaveCount(0);
  await page.getByRole("group", { name: "Свободное время" }).getByRole("button").first().click();

  // Клиентская валидация не пускает пустую форму на сервер.
  await page.getByRole("button", { name: "Записаться" }).click();
  await expect(page.getByText("Укажите имя")).toBeVisible();
  await expect(page.getByText("Неверный формат email")).toBeVisible();

  await page.getByLabel("Имя").fill(guest.guestName);
  await page.getByLabel("Email").fill(guest.guestEmail);
  await page.getByRole("button", { name: "Записаться" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Вы записаны");
  await expect(page.getByText(type.title)).toBeVisible();
  await expect(page.getByText(`${slot.start}–${slot.next} (МСК)`)).toBeVisible();
  await expect(page.getByText(`${guest.guestName} · ${guest.guestEmail}`)).toBeVisible();
  await expect(page.getByTestId("booking-calendar")).toHaveCount(0);

  await page.getByRole("button", { name: "Записаться ещё" }).click();
  await (await showDay(page.getByTestId("booking-calendar"), slot.date)).click();
  const slots = page.getByRole("group", { name: "Свободное время" });
  await expect(slots.getByRole("button").first()).toHaveText(formatInterval(slot.next, 30));
  await expect(slots.getByRole("button", { name: `${slot.start}–${slot.next}` })).toHaveCount(0);

  await page.getByRole("link", { name: "← Каталог" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Kirill" })).toBeVisible();
});

test("слот заняли между загрузкой и отправкой — Alert и перечитанные слоты без него", async ({
  page,
  request,
}) => {
  const type = await createType(request, 30);
  const slot = await firstFreeSlot(request, type.id);
  await page.goto(`/event-types/${type.id}`);

  await (await showDay(page.getByTestId("booking-calendar"), slot.date)).click();
  const taken = `${slot.start}–${slot.next}`;
  await page.getByRole("button", { name: taken }).click();
  await page.getByLabel("Имя").fill(guest.guestName);
  await page.getByLabel("Email").fill(guest.guestEmail);

  // Другой гость успел раньше.
  const rival = await request.post("/api/bookings", {
    data: { eventTypeId: type.id, start: `${slot.date}T${slot.start}`, ...guest },
  });
  expect(rival.status()).toBe(201);

  await page.getByRole("button", { name: "Записаться" }).click();

  await expect(page.getByRole("alert")).toContainText("Время только что заняли, выберите другое");
  await expect(page.getByLabel("Имя")).toHaveCount(0);
  const slots = page.getByRole("group", { name: "Свободное время" });
  await expect(slots.getByRole("button").first()).toHaveText(formatInterval(slot.next, 30));
  await expect(slots.getByRole("button", { name: taken })).toHaveCount(0);
});
