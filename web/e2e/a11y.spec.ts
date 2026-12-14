import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import type { Slots } from "../src/client/types.gen.js";

// Только правила из обращения: контраст и единственный ориентир main.
async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withRules(["color-contrast", "landmark-one-main"])
    .analyze();
  expect(
    violations.flatMap((violation) =>
      violation.nodes.map(
        (node) =>
          `${violation.id}: ${node.target.join(" ")} | ${node.html} | ${node.failureSummary}`,
      ),
    ),
  ).toEqual([]);
}

async function expectSingleMain(page: Page) {
  const main = page.getByRole("main");
  await expect(main).toHaveCount(1);
  return main;
}

test("/: вторичный текст читается, единственный main с заголовком", async ({ page }) => {
  await page.goto("/");
  const main = await expectSingleMain(page);
  await expect(main.getByRole("heading", { level: 1, name: "Kirill" })).toBeVisible();
  await expect(main.getByText("30 мин").first()).toBeVisible();
  await expect(
    main.getByText("Короткий вступительный звонок, чтобы познакомиться и обсудить задачи."),
  ).toBeVisible();
  await expectAccessible(page);
});

test("/event-types/intro: вторичный текст читается, единственный main с заголовком", async ({
  page,
}) => {
  await page.goto("/event-types/intro");
  const main = await expectSingleMain(page);
  await expect(main.getByRole("heading", { level: 1, name: "Вступительный звонок" })).toBeVisible();
  await expect(main.getByText("30 мин")).toBeVisible();
  await expect(
    main.getByText("Короткий вступительный звонок, чтобы познакомиться и обсудить задачи."),
  ).toBeVisible();
  await expectAccessible(page);
});

// Сервер общий на файл: пустое состояние проверяем до брони, заполненный
// список — после. serial делает этот порядок явным.
test.describe("owner: пустой и заполненный список", () => {
  test.describe.configure({ mode: "serial" });

  test("/owner без встреч: пустое состояние читается, единственный main", async ({ page }) => {
    await page.goto("/owner");
    const main = await expectSingleMain(page);
    await expect(main.getByRole("heading", { name: "Создать тип встречи" })).toBeVisible();
    await expect(main.getByText("Предстоящих встреч нет")).toBeVisible();
    await expect(main.getByText("Ссылка: /event-types/…")).toBeVisible();
    await expect(main.getByText("Необязательно")).toBeVisible();
    await expectAccessible(page);
  });

  test("/owner со встречей: таблица и подсказки читаются, единственный main", async ({
    page,
    request,
  }) => {
    const { days } = (await (await request.get("/api/event-types/intro/slots")).json()) as Slots;
    const { date, slots } = days.find((day) => day.slots.length > 0)!;
    const guest = { name: "Анна", email: "anna@example.com" };
    const booked = await request.post("/api/bookings", {
      data: {
        eventTypeId: "intro",
        start: `${date}T${slots[0]}`,
        guestName: guest.name,
        guestEmail: guest.email,
      },
    });
    expect(booked.status()).toBe(201);

    await page.goto("/owner");
    const main = await expectSingleMain(page);
    await expect(main.getByRole("heading", { name: "Создать тип встречи" })).toBeVisible();
    await expect(main.getByText(guest.name)).toBeVisible();
    await expect(main.getByText(guest.email)).toBeVisible();
    await expect(main.getByText("30 мин")).toBeVisible();
    await expect(main.getByText("Ссылка: /event-types/…")).toBeVisible();
    await expect(main.getByText("Необязательно")).toBeVisible();
    await expectAccessible(page);
  });
});
