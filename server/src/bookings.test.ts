import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedEventTypes } from "./store.js";
import { callApi, postJson } from "./test/contract.js";
import { startServer, type TestServer } from "./test/server.js";

// Понедельник 2026-12-07: окно записи — вт 2026-12-08 … пн 2026-12-21,
// выходные 12–13 и 19–20 декабря.
const now = Temporal.ZonedDateTime.from("2026-12-07T09:00[Europe/Moscow]");

const guest = { guestName: "Анна", guestEmail: "anna@example.com" };

const book = (server: TestServer, body: unknown) =>
  callApi("createBooking", `${server.baseUrl}/api/bookings`, postJson(body));

describe("бронирование слота", () => {
  let server: TestServer;

  beforeAll(async () => {
    server = await startServer(
      () => now,
      [...seedEventTypes, { id: "60min", title: "Встреча на 60 минут", durationMinutes: 60 }],
    );
  });

  afterAll(() => server.close());

  it("отвечает 201 встречей с end = start + длительность типа", async () => {
    const res = await book(server, { eventTypeId: "15min", start: "2026-12-08T10:00", ...guest });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      eventTypeId: "15min",
      start: "2026-12-08T10:00",
      end: "2026-12-08T10:15",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    });
  });

  const valid = { eventTypeId: "30min", start: "2026-12-09T10:00", ...guest };

  it.each([
    ["пустое имя", { ...valid, guestName: "" }, "Укажите имя"],
    ["имя из пробелов", { ...valid, guestName: "   " }, "Укажите имя"],
    ["имя длиннее 100", { ...valid, guestName: "а".repeat(101) }, "Имя — не длиннее 100 символов"],
    ["email без @", { ...valid, guestEmail: "anna.example.com" }, "Email — неверный формат"],
    ["email без домена", { ...valid, guestEmail: "anna@" }, "Email — неверный формат"],
    [
      "email длиннее 254",
      { ...valid, guestEmail: `${"a".repeat(64)}@${"b".repeat(186)}.com` },
      "Email — не длиннее 254 символов",
    ],
    ["нет типа", { start: valid.start, ...guest }, "Укажите тип встречи"],
    ["start числом", { ...valid, start: 10 }, "Время начала — строка"],
    ["невалидный JSON", "{", "Тело запроса — не JSON"],
  ])("отвечает 400 invalid_body: %s", async (_case, body, message) => {
    const res = await book(server, body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: "invalid_body", message } });
  });

  it("отвечает 404 event_type_not_found на несуществующий тип", async () => {
    const res = await book(server, { ...valid, eventTypeId: "nope" });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: "event_type_not_found", message: "Тип встречи не найден" },
    });
  });

  it.each([
    ["формат: секунды", "30min", "2026-12-09T10:00:00"],
    ["формат: смещение", "30min", "2026-12-09T10:00Z"],
    ["формат: несуществующая дата", "30min", "2026-02-30T10:00"],
    ["сетка: не кратно 30 минутам", "30min", "2026-12-09T10:15"],
    ["часы: старт до 10:00", "30min", "2026-12-09T09:30"],
    ["часы: 60 минут в 18:30 заканчиваются после 19:00", "60min", "2026-12-09T18:30"],
    ["рабочий день: суббота", "30min", "2026-12-12T10:00"],
    ["окно: сегодня", "30min", "2026-12-07T10:00"],
    ["окно: завтра + 14", "30min", "2026-12-22T10:00"],
  ])("отвечает 400 invalid_start: %s", async (_case, eventTypeId, start) => {
    const res = await book(server, { ...valid, eventTypeId, start });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: "invalid_start", message: expect.any(String) },
    });
  });

  it("хранит и отдаёт имя без пробелов по краям; лимит длины — после обрезки", async () => {
    const guestName = "а".repeat(100);
    const res = await book(server, {
      ...valid,
      start: "2026-12-11T10:00",
      guestName: `  ${guestName}  `,
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ start: "2026-12-11T10:00", guestName });
    const meetings = (await callApi("listMeetings", `${server.baseUrl}/api/bookings`)).body;
    expect(meetings).toContainEqual(
      expect.objectContaining({ start: "2026-12-11T10:00", guestName }),
    );
  });

  it("принимает последний слот дня и последний день окна", async () => {
    const lastSlot = await book(server, {
      ...valid,
      eventTypeId: "60min",
      start: "2026-12-10T18:00",
    });
    const lastDay = await book(server, { ...valid, start: "2026-12-21T10:00" });

    expect(lastSlot.status).toBe(201);
    expect(lastDay.status).toBe(201);
  });
});

type SlotsBody = { days: { date: string; slots: string[] }[] };

async function slotsOn(server: TestServer, eventTypeId: string, date: string) {
  const res = await callApi("listSlots", `${server.baseUrl}/api/event-types/${eventTypeId}/slots`);
  const { days } = res.body as SlotsBody;
  return days.find((day) => day.date === date)!.slots;
}

describe("запрет частичного пересечения разных типов встреч", () => {
  let server: TestServer;

  beforeAll(async () => {
    server = await startServer(() => now, seedEventTypes);
    const created = await callApi(
      "createEventType",
      `${server.baseUrl}/api/event-types`,
      postJson({ id: "hour", title: "Встреча на час", durationMinutes: 60 }),
    );
    expect(created.status).toBe(201);
  });

  afterAll(() => server.close());

  it("встреча на 30 минут в 10:30 внутри встречи 10:00–11:00 другого типа — 409 slot_conflict", async () => {
    const hour = await book(server, { eventTypeId: "hour", start: "2026-12-08T10:00", ...guest });
    expect(hour.status).toBe(201);

    const res = await book(server, { eventTypeId: "30min", start: "2026-12-08T10:30", ...guest });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: "slot_conflict", message: "Время только что заняли, выберите другое" },
    });
  });

  it("встреча на час в 10:30 поверх 10:00–11:00 того же типа — 409", async () => {
    const res = await book(server, { eventTypeId: "hour", start: "2026-12-08T10:30", ...guest });

    expect(res.status).toBe(409);
  });

  it("подряд идущая встреча в 11:00 после 10:00–11:00 — 201", async () => {
    const res = await book(server, { eventTypeId: "30min", start: "2026-12-08T11:00", ...guest });

    expect(res.status).toBe(201);
  });

  it("занятое время не предлагается в слотах ни своему, ни другому типу", async () => {
    // Заняты 10:00–11:00 (час) и 11:00–11:30 (30 минут).
    expect(await slotsOn(server, "hour", "2026-12-08")).toEqual([
      "11:30",
      "12:00",
      "12:30",
      "13:00",
      "13:30",
      "14:00",
      "14:30",
      "15:00",
      "15:30",
      "16:00",
      "16:30",
      "17:00",
      "17:30",
      "18:00",
    ]);
    expect((await slotsOn(server, "30min", "2026-12-08")).slice(0, 2)).toEqual(["11:30", "12:00"]);
    expect((await slotsOn(server, "15min", "2026-12-08")).slice(0, 2)).toEqual(["11:30", "12:00"]);
  });

  it("забронированный слот исчезает из слотов", async () => {
    expect(await slotsOn(server, "30min", "2026-12-09")).toContain("15:00");

    const res = await book(server, { eventTypeId: "30min", start: "2026-12-09T15:00", ...guest });
    expect(res.status).toBe(201);

    const slots = await slotsOn(server, "30min", "2026-12-09");
    expect(slots).not.toContain("15:00");
    expect(slots).toContain("14:30");
    expect(slots).toContain("15:30");
  });
});

describe("гонка за одно время", () => {
  let server: TestServer;

  beforeAll(async () => {
    server = await startServer(() => now, seedEventTypes);
  });

  afterAll(() => server.close());

  it("из двух одновременных одинаковых бронирований успешно ровно одно, второе — 409", async () => {
    const body = { eventTypeId: "30min", start: "2026-12-08T10:00", ...guest };

    const responses = await Promise.all([book(server, body), book(server, body)]);

    expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
  });
});

describe("тема звонка при бронировании", () => {
  let server: TestServer;

  beforeAll(async () => {
    server = await startServer(() => now, seedEventTypes);
  });

  afterAll(() => server.close());

  const bookWithTopic = (body: Record<string, unknown>) =>
    callApi("createBooking", `${server.baseUrl}/api/bookings`, postJson({ ...body, ...guest }));

  it("с темой: 201, тема обрезается по краям и возвращается в ответе", async () => {
    const res = await bookWithTopic({
      eventTypeId: "30min",
      start: "2026-12-08T10:00",
      topic: "  Обсудить проект  ",
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ start: "2026-12-08T10:00", topic: "Обсудить проект" });
  });

  it("без темы: поля topic в ответе нет", async () => {
    const res = await bookWithTopic({ eventTypeId: "30min", start: "2026-12-08T10:30" });

    expect(res.status).toBe(201);
    expect(res.body).not.toHaveProperty("topic");
  });

  it("тема из одних пробелов равна отсутствию темы", async () => {
    const res = await bookWithTopic({
      eventTypeId: "30min",
      start: "2026-12-08T11:00",
      topic: "   ",
    });

    expect(res.status).toBe(201);
    expect(res.body).not.toHaveProperty("topic");
  });

  it("200 символов после обрезки принимаются", async () => {
    const topic = "а".repeat(200);
    const res = await bookWithTopic({
      eventTypeId: "30min",
      start: "2026-12-08T11:30",
      topic: `  ${topic}  `,
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ topic });
  });

  it("201 символ после обрезки — 400 invalid_body с лимитом", async () => {
    const res = await bookWithTopic({
      eventTypeId: "30min",
      start: "2026-12-08T12:00",
      topic: "а".repeat(201),
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: "invalid_body", message: "Тема звонка — не длиннее 200 символов" },
    });
  });

  it("тема не строкой — 400 invalid_body", async () => {
    const res = await bookWithTopic({
      eventTypeId: "30min",
      start: "2026-12-08T12:30",
      topic: 123,
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: "invalid_body", message: "Тема звонка — строка" },
    });
  });

  it("бронь с темой на занятое время — 409, вторая встреча не создаётся", async () => {
    const first = await bookWithTopic({
      eventTypeId: "30min",
      start: "2026-12-08T13:00",
      topic: "Первая тема",
    });
    expect(first.status).toBe(201);

    const second = await bookWithTopic({
      eventTypeId: "30min",
      start: "2026-12-08T13:00",
      topic: "Вторая тема",
    });
    expect(second.status).toBe(409);
    expect(second.body).toEqual({
      error: { code: "slot_conflict", message: "Время только что заняли, выберите другое" },
    });

    const meetings = (await callApi("listMeetings", `${server.baseUrl}/api/bookings`)).body as {
      start: string;
    }[];
    expect(meetings.filter((meeting) => meeting.start === "2026-12-08T13:00")).toHaveLength(1);
  });
});
