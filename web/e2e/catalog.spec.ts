import { expect, test } from "@playwright/test";

test("гость идёт из каталога на страницу записи выбранного типа", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Kirill" })).toBeVisible();
  const intro = page.getByRole("link", { name: /Вступительный звонок/ });
  await expect(intro.getByRole("heading", { level: 2 })).toHaveText("Вступительный звонок");
  await expect(intro).toContainText(
    "Короткий вступительный звонок, чтобы познакомиться и обсудить задачи.",
  );
  await expect(intro).toContainText("30 мин");
  await expect(page.getByRole("link", { name: /Встреча на 30 минут/ })).toContainText("30 мин");
  await expect(page.getByRole("link", { name: /Встреча на 15 минут/ })).toContainText("15 мин");

  await intro.click();

  await expect(page).toHaveURL("/event-types/intro");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Вступительный звонок");
  await expect(page.getByText("30 мин")).toBeVisible();
  await expect(page.getByText("Europe/Moscow · МСК")).toBeVisible();
  await expect(
    page.getByText("Короткий вступительный звонок, чтобы познакомиться и обсудить задачи."),
  ).toBeVisible();

  await page.getByRole("link", { name: "← Каталог" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Kirill" })).toBeVisible();
});

test("несуществующий тип встречи — «Тип встречи не найден»", async ({ page }) => {
  await page.goto("/event-types/nope");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Тип встречи не найден");
  await page.getByRole("link", { name: "← Каталог" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Kirill" })).toBeVisible();
});
