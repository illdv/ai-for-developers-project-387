import { expect, test } from "@playwright/test";

test("владелец создаёт тип на /owner, и гость видит его в каталоге", async ({ page }) => {
  // Сервер один на прогон: уникальный id, чтобы повторы не ловили 409.
  const id = `e2e-${Date.now()}`;
  const title = `Разбор проекта ${id}`;
  await page.goto("/owner");

  await expect(page.getByRole("heading", { name: "Создать тип встречи" })).toBeVisible();
  await expect(page.getByText("Предстоящих встреч нет")).toBeVisible();

  await page.getByLabel("id").fill(id);
  await page.getByLabel("Название").fill(title);
  await page.getByLabel("Описание").fill("Час на разбор кода.");
  await page.getByLabel("Длительность, минуты").fill("60");
  await page.getByRole("button", { name: "Создать" }).click();

  await expect(page.getByRole("alert")).toHaveText("Тип создан — гость уже видит его в каталоге");
  await expect(page.getByLabel("id")).toHaveValue("");
  await expect(page.getByLabel("Название")).toHaveValue("");

  await page.goto("/");
  const card = page.getByRole("link", { name: new RegExp(title) });
  await expect(card).toContainText("Час на разбор кода.");
  await expect(card).toContainText("60 мин");
  await card.click();
  await expect(page).toHaveURL(`/event-types/${id}`);
});

test("дубль id — Alert с текстом ошибки сервера", async ({ page }) => {
  await page.goto("/owner");

  await page.getByLabel("id").fill("intro");
  await page.getByLabel("Название").fill("Ещё одно интро");
  await page.getByRole("button", { name: "Создать" }).click();

  await expect(page.getByRole("alert")).toHaveText("Тип встречи с id «intro» уже существует");
  await expect(page.getByLabel("id")).toHaveValue("intro");
});

test("клиентская валидация не пускает невалидную форму на сервер", async ({ page }) => {
  await page.goto("/owner");

  await page.getByLabel("id").fill("Bad Id");
  await page.getByLabel("Длительность, минуты").fill("10");
  await page.getByRole("button", { name: "Создать" }).click();

  await expect(page.getByText("id — от 1 до 64 символов: a-z, 0-9, «-»")).toBeVisible();
  await expect(page.getByText("Укажите название")).toBeVisible();
  await expect(page.getByText("Длительность — от 15 до 540 минут")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
