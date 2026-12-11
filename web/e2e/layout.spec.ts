import { expect, test, type Locator, type Page } from "@playwright/test";

import type { Slots } from "../src/client/types.gen.js";

// Относительная яркость цвета `rgb(r, g, b)` по WCAG 2.x.
function luminance(color: string): number {
  const [r, g, b] = color
    .match(/\d+(\.\d+)?/g)!
    .slice(0, 3)
    .map((c) => {
      const s = Number(c) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Контраст WCAG между цветом текста заголовка и фоном страницы. Колбэки
// evaluate выполняются в браузере; стиль читается через окно элемента
// (e2e-tsconfig без lib DOM, глобального getComputedStyle там нет).
async function contrastWithPage(page: Page, heading: Locator): Promise<number> {
  const text = luminance(
    await heading.evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el).color),
  );
  const background = luminance(
    await page
      .locator("body")
      .evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el).backgroundColor),
  );
  const [hi, lo] = text > background ? [text, background] : [background, text];
  return (hi + 0.05) / (lo + 0.05);
}

test.describe("тёмная тема ОС: заголовки читаются на светлом фоне", () => {
  test.use({ colorScheme: "dark" });

  test("«Выберите день» на странице записи", async ({ page }) => {
    await page.goto("/event-types/intro");
    const heading = page.getByRole("heading", { name: "Выберите день" });
    await expect(heading).toBeVisible();
    expect(await contrastWithPage(page, heading)).toBeGreaterThanOrEqual(4.5);
  });

  test("«Предстоящие встречи» на /owner", async ({ page }) => {
    await page.goto("/owner");
    const heading = page.getByRole("heading", { name: "Предстоящие встречи" });
    await expect(heading).toBeVisible();
    expect(await contrastWithPage(page, heading)).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe("телефон 375 px: /owner", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("список встреч под формой и в пределах экрана, без горизонтальной прокрутки", async ({
    page,
    request,
  }) => {
    // Таблица встреч шире телефона: страница не должна раздвигаться под неё.
    const { days } = (await (await request.get("/api/event-types/intro/slots")).json()) as Slots;
    const { date, slots } = days.find((day) => day.slots.length > 0)!;
    const booked = await request.post("/api/bookings", {
      data: {
        eventTypeId: "intro",
        start: `${date}T${slots[0]}`,
        guestName: "Анна Длинная-Фамилия",
        guestEmail: "anna.long.email@example.com",
      },
    });
    expect(booked.status()).toBe(201);

    await page.goto("/owner");
    const form = page.getByRole("heading", { name: "Создать тип встречи" });
    const meetings = page.getByRole("heading", { name: "Предстоящие встречи" });
    await expect(page.getByText("Анна Длинная-Фамилия")).toBeVisible();

    const formBox = (await form.boundingBox())!;
    const meetingsBox = (await meetings.boundingBox())!;
    expect(meetingsBox.y).toBeGreaterThan(formBox.y + formBox.height);
    expect(meetingsBox.x).toBeGreaterThanOrEqual(0);
    expect(meetingsBox.x + meetingsBox.width).toBeLessThanOrEqual(375);

    const root = page.locator("html");
    const [scrollWidth, clientWidth] = await root.evaluate((el) => [
      el.scrollWidth,
      el.clientWidth,
    ]);
    expect(scrollWidth).toBe(clientWidth);
  });
});
