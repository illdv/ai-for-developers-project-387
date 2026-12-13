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

test("гость видит предупреждение о публичности темы рядом с полем", async ({ page, request }) => {
  const type = await createType(request);
  const slot = await firstFreeSlot(request, type.id);
  await page.goto(`/event-types/${type.id}`);
  await openForm(page, slot.date);

  const warning = "Тема звонка видна всем. Не указывайте конфиденциальные данные.";
  const topic = page.getByLabel("Тема звонка");
  await expect(topic).toBeVisible();
  await expect(topic).toHaveAccessibleDescription(warning);
  await expect(page.getByText(warning)).toBeVisible();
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

test.describe("телефон 375 px: длинная тема звонка", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("длинная тема не раздвигает экран успеха по горизонтали", async ({ page, request }) => {
    const type = await createType(request);
    const slot = await firstFreeSlot(request, type.id);
    // Лимит темы — 200 символов; без пробелов проверяем худший случай переноса.
    const longTopic = "Т".repeat(200);

    await page.goto(`/event-types/${type.id}`);
    await openForm(page, slot.date);
    await page.getByLabel("Имя").fill(guest.guestName);
    await page.getByLabel("Email").fill(guest.guestEmail);
    await page.getByLabel("Тема звонка").fill(longTopic);
    await page.getByRole("button", { name: "Записаться" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Вы записаны");
    const topic = page.getByTestId("booking-topic");
    await expect(topic).toHaveText(`Тема звонка: ${longTopic}`);

    const root = page.locator("html");
    const [scrollWidth, clientWidth] = await root.evaluate((el) => [
      el.scrollWidth,
      el.clientWidth,
    ]);
    expect(scrollWidth).toBe(clientWidth);

    const box = (await topic.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  });
});

test("владелец видит тему в списке предстоящих встреч", async ({ page, request }) => {
  const type = await createType(request);
  const { days } = (await (await request.get(`/api/event-types/${type.id}/slots`)).json()) as Slots;
  const day = days.find((d) => d.slots.length >= 3)!;
  const longTopic =
    "Обсудить архитектуру проекта, интеграции, сроки, риски и дальнейшие шаги команды на ближайший квартал, включая вопросы поддержки";

  const bookings = [
    { guestName: "Гость с темой", guestEmail: "with-topic@example.com", topic: "Обсудить проект" },
    { guestName: "Гость без темы", guestEmail: "without-topic@example.com" },
    { guestName: "Гость с длинной темой", guestEmail: "long-topic@example.com", topic: longTopic },
  ];
  for (const [index, booking] of bookings.entries()) {
    const res = await request.post("/api/bookings", {
      data: { eventTypeId: type.id, start: `${day.date}T${day.slots[index]}`, ...booking },
    });
    expect(res.status()).toBe(201);
  }

  await page.goto("/owner");
  await expect(page.getByRole("columnheader", { name: "Тема" })).toBeVisible();

  // Колонку берём по заголовку, а не по номеру: проверяем содержимое именно «Темы».
  const headers = await page.getByRole("columnheader").allTextContents();
  const topicColumn = headers.indexOf("Тема");
  expect(topicColumn).toBeGreaterThanOrEqual(0);
  const topicCell = (guestName: string) =>
    page.getByRole("row").filter({ hasText: guestName }).getByRole("cell").nth(topicColumn);

  await expect(topicCell("Гость с темой")).toHaveText("Обсудить проект");
  await expect(topicCell("Гость без темы")).toHaveText("—");
  await expect(topicCell("Гость с длинной темой")).toHaveText(longTopic);
});
