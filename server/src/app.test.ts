import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedEventTypes } from "./store.js";
import { callApi, postJson } from "./test/contract.js";
import { startServer } from "./test/server.js";

const now = Temporal.ZonedDateTime.from("2026-12-07T09:00[Europe/Moscow]");

let server: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  server = await startServer(() => now, seedEventTypes);
});

afterAll(() => server.close());

describe("health", () => {
  it("server responds on /api/health", async () => {
    const res = await callApi("getHealth", `${server.baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });
});

describe("каталог типов встреч", () => {
  it("отдаёт стартовые типы в порядке создания", async () => {
    const res = await callApi("listEventTypes", `${server.baseUrl}/api/event-types`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        id: "intro",
        title: "Вступительный звонок",
        description: "Короткий вступительный звонок, чтобы познакомиться и обсудить задачи.",
        durationMinutes: 30,
      },
      { id: "30min", title: "Встреча на 30 минут", durationMinutes: 30 },
      { id: "15min", title: "Встреча на 15 минут", durationMinutes: 15 },
    ]);
  });

  it("отдаёт тип встречи по идентификатору", async () => {
    const res = await callApi("getEventType", `${server.baseUrl}/api/event-types/15min`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: "15min",
      title: "Встреча на 15 минут",
      durationMinutes: 15,
    });
  });

  it("отвечает 404 event_type_not_found на несуществующий тип", async () => {
    const res = await callApi("getEventType", `${server.baseUrl}/api/event-types/nope`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: "event_type_not_found", message: "Тип встречи не найден" },
    });
  });
});

describe("создание типа встречи", () => {
  let owner: Awaited<ReturnType<typeof startServer>>;

  beforeAll(async () => {
    owner = await startServer(() => now, seedEventTypes);
  });

  afterAll(() => owner.close());

  const post = (body: unknown) =>
    callApi("createEventType", `${owner.baseUrl}/api/event-types`, postJson(body));

  const valid = {
    id: "demo-60",
    title: "Разбор проекта",
    description: "Час на разбор кода.",
    durationMinutes: 60,
  };

  it("отвечает 201 созданным типом, и он последний в каталоге", async () => {
    const res = await post(valid);

    expect(res.status).toBe(201);
    expect(res.body).toEqual(valid);
    const catalog = (await callApi("listEventTypes", `${owner.baseUrl}/api/event-types`)).body;
    expect(catalog).toEqual([
      expect.objectContaining({ id: "intro" }),
      expect.objectContaining({ id: "30min" }),
      expect.objectContaining({ id: "15min" }),
      valid,
    ]);
  });

  it("хранит и отдаёт название без пробелов по краям; лимит длины — после обрезки", async () => {
    const title = "а".repeat(100);
    const res = await post({ id: "trimmed", title: `  ${title}  `, durationMinutes: 30 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: "trimmed", title, durationMinutes: 30 });
    const stored = await callApi("getEventType", `${owner.baseUrl}/api/event-types/trimmed`);
    expect(stored.body).toEqual({ id: "trimmed", title, durationMinutes: 30 });
  });

  it("создаёт тип без описания на граничных длительностях", async () => {
    const shortest = await post({ id: "min-15", title: "Коротко", durationMinutes: 15 });
    const longest = await post({ id: "max-540", title: "Весь день", durationMinutes: 540 });

    expect(shortest.status).toBe(201);
    expect(shortest.body).toEqual({ id: "min-15", title: "Коротко", durationMinutes: 15 });
    expect(longest.status).toBe(201);
  });

  const idFormat = "id — только a-z, 0-9 и «-», до 64 символов";

  it.each([
    ["slug с заглавными", { ...valid, id: "Demo" }, idFormat],
    ["slug с пробелом", { ...valid, id: "demo call" }, idFormat],
    ["пустой slug", { ...valid, id: "" }, idFormat],
    ["slug длиннее 64", { ...valid, id: "a".repeat(65) }, idFormat],
    ["пустое название", { ...valid, title: "" }, "Укажите название"],
    ["название из пробелов", { ...valid, title: "   " }, "Укажите название"],
    [
      "название длиннее 100",
      { ...valid, title: "а".repeat(101) },
      "Название — не длиннее 100 символов",
    ],
    [
      "описание длиннее 500",
      { ...valid, description: "а".repeat(501) },
      "Описание — не длиннее 500 символов",
    ],
    ["описание числом", { ...valid, description: 5 }, "Описание — строка"],
    ["длительность 14", { ...valid, durationMinutes: 14 }, "Длительность — не меньше 15"],
    ["длительность 541", { ...valid, durationMinutes: 541 }, "Длительность — не больше 540"],
    ["нецелая длительность", { ...valid, durationMinutes: 30.5 }, "Длительность — целое число"],
    ["длительность строкой", { ...valid, durationMinutes: "30" }, "Длительность — число"],
    ["нет обязательных полей", {}, "Укажите id"],
    ["тело — массив", [], "Тело запроса должно быть объектом"],
    ["невалидный JSON", "{", "Тело запроса — не JSON"],
  ])("отвечает 400 invalid_body: %s", async (_case, body, message) => {
    const res = await post(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: "invalid_body", message } });
  });

  it("отвечает 409 duplicate_id на существующий id", async () => {
    const res = await post({ ...valid, id: "intro" });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: "duplicate_id", message: "Тип встречи с id «intro» уже существует" },
    });
  });
});
