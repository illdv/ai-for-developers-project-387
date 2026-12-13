import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedEventTypes } from "./store.js";
import { callApi, postJson } from "./test/contract.js";
import { startServer, type TestServer } from "./test/server.js";

const at = (iso: string) => Temporal.ZonedDateTime.from(`${iso}[Europe/Moscow]`);

const guest = { guestName: "Анна", guestEmail: "anna@example.com" };

const hour = { id: "hour", title: "Встреча на час", durationMinutes: 60 };

describe("список предстоящих встреч", () => {
  // Часы двигает тест: бронировать можно только в окне записи,
  // а прошедшей и идущей встреча становится, когда часы уходят вперёд.
  let now = at("2026-12-07T09:00");
  let server: TestServer;

  const book = async (eventTypeId: string, start: string) => {
    const res = await callApi(
      "createBooking",
      `${server.baseUrl}/api/bookings`,
      postJson({ eventTypeId, start, ...guest }),
    );
    expect(res.status).toBe(201);
  };

  const list = async () => {
    const res = await callApi("listMeetings", `${server.baseUrl}/api/bookings`);
    expect(res.status).toBe(200);
    return res.body;
  };

  beforeAll(async () => {
    server = await startServer(() => now, [...seedEventTypes, hour]);
  });

  afterAll(() => server.close());

  it("без встреч — пустой список", async () => {
    expect(await list()).toEqual([]);
  });

  it("прошедшие скрыты, идущая видна, порядок — по началу, в элементе снимок типа", async () => {
    // Понедельник 09:00: окно записи — 2026-12-08 … 2026-12-21. Бронируем не по порядку.
    await book("30min", "2026-12-09T10:00");
    await book("hour", "2026-12-21T18:00");
    await book("15min", "2026-12-08T11:00");
    await book("intro", "2026-12-08T10:00");
    await book("30min", "2026-12-08T15:00");

    // Вторник 11:05: intro 10:00–10:30 прошла, 15min 11:00–11:15 идёт.
    // Окно уже начинается с 2026-12-09, но сегодняшние встречи не обрезаются.
    now = at("2026-12-08T11:05");

    expect(await list()).toEqual([
      {
        eventType: { id: "15min", title: "Встреча на 15 минут", durationMinutes: 15 },
        start: "2026-12-08T11:00",
        end: "2026-12-08T11:15",
        ...guest,
      },
      {
        eventType: { id: "30min", title: "Встреча на 30 минут", durationMinutes: 30 },
        start: "2026-12-08T15:00",
        end: "2026-12-08T15:30",
        ...guest,
      },
      {
        eventType: { id: "30min", title: "Встреча на 30 минут", durationMinutes: 30 },
        start: "2026-12-09T10:00",
        end: "2026-12-09T10:30",
        ...guest,
      },
      {
        eventType: { id: "hour", title: "Встреча на час", durationMinutes: 60 },
        start: "2026-12-21T18:00",
        end: "2026-12-21T19:00",
        ...guest,
      },
    ]);
  });

  it("встреча исчезает ровно в момент окончания", async () => {
    now = at("2026-12-08T11:15");

    const starts = ((await list()) as { start: string }[]).map((meeting) => meeting.start);

    expect(starts).toEqual(["2026-12-08T15:00", "2026-12-09T10:00", "2026-12-21T18:00"]);
  });
});

describe("тема звонка в списке предстоящих встреч", () => {
  const topicNow = at("2026-12-07T09:00");
  let server: TestServer;

  beforeAll(async () => {
    server = await startServer(() => topicNow, seedEventTypes);
  });

  afterAll(() => server.close());

  const bookTopic = (start: string, topic?: string) =>
    callApi(
      "createBooking",
      `${server.baseUrl}/api/bookings`,
      postJson({
        eventTypeId: "30min",
        start,
        ...guest,
        ...(topic === undefined ? {} : { topic }),
      }),
    );

  const list = async () => {
    const res = await callApi("listMeetings", `${server.baseUrl}/api/bookings`);
    expect(res.status).toBe(200);
    return res.body as { start: string; topic?: string }[];
  };

  it("встреча с темой: GET возвращает обрезанную тему", async () => {
    const res = await bookTopic("2026-12-08T10:00", "  Обсудить проект  ");
    expect(res.status).toBe(201);

    expect(await list()).toContainEqual(
      expect.objectContaining({ start: "2026-12-08T10:00", topic: "Обсудить проект" }),
    );
  });

  it("встреча без темы: поля topic в списке нет", async () => {
    const res = await bookTopic("2026-12-08T10:30");
    expect(res.status).toBe(201);

    const meeting = (await list()).find((item) => item.start === "2026-12-08T10:30");
    expect(meeting).not.toHaveProperty("topic");
  });

  it("бронь с темой на занятое время не появляется в списке", async () => {
    expect((await bookTopic("2026-12-08T11:00", "Первая тема")).status).toBe(201);
    expect((await bookTopic("2026-12-08T11:00", "Вторая тема")).status).toBe(409);

    const atTime = (await list()).filter((item) => item.start === "2026-12-08T11:00");
    expect(atTime).toHaveLength(1);
    expect(atTime[0]).toMatchObject({ topic: "Первая тема" });
  });

  it("гонка с темой: [201, 409], в списке одна встреча с темой победителя", async () => {
    const body = {
      eventTypeId: "30min",
      start: "2026-12-08T11:30",
      ...guest,
      topic: "Тема гонки",
    };

    const responses = await Promise.all([
      callApi("createBooking", `${server.baseUrl}/api/bookings`, postJson(body)),
      callApi("createBooking", `${server.baseUrl}/api/bookings`, postJson(body)),
    ]);
    expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);

    const atTime = (await list()).filter((item) => item.start === "2026-12-08T11:30");
    expect(atTime).toHaveLength(1);
    expect(atTime[0]).toMatchObject({ topic: "Тема гонки" });
  });
});
