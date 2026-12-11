import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedEventTypes } from "./store.js";
import { callApi } from "./test/contract.js";
import { startServer } from "./test/server.js";

// Понедельник 2026-12-07: окно записи — вт 2026-12-08 … пн 2026-12-21.
const now = Temporal.ZonedDateTime.from("2026-12-07T09:00[Europe/Moscow]");

let server: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  server = await startServer(
    () => now,
    [
      ...seedEventTypes,
      { id: "45min", title: "Встреча на 45 минут", durationMinutes: 45 },
      { id: "full-day", title: "Встреча на весь день", durationMinutes: 540 },
    ],
  );
});

afterAll(() => server.close());

describe("политика записи", () => {
  it("отдаёт таймзону, рабочие часы, шаг и окно [завтра, завтра+13]", async () => {
    const res = await callApi("getSchedulingPolicy", `${server.baseUrl}/api/scheduling-policy`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      timeZone: "Europe/Moscow",
      workingHours: { start: "10:00", end: "19:00" },
      slotStepMinutes: 30,
      bookingWindow: { startDate: "2026-12-08", endDate: "2026-12-21" },
    });
  });
});

type SlotsBody = { days: { date: string; slots: string[] }[] };

async function slotsOf(baseUrl: string, id: string): Promise<SlotsBody> {
  const res = await callApi("listSlots", `${baseUrl}/api/event-types/${id}/slots`);
  expect(res.status).toBe(200);
  return res.body as SlotsBody;
}

describe("слоты типа встречи", () => {
  it("отдаёт ровно 14 дней окна [завтра, завтра+13] по возрастанию", async () => {
    const { days } = await slotsOf(server.baseUrl, "30min");

    expect(days.map((day) => day.date)).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
      "2026-12-21",
    ]);
  });

  it("окно переходит через месяц и год", async () => {
    // Пятница 2026-12-25 23:30 по Москве: завтра — 2026-12-26.
    const late = await startServer(
      () => Temporal.ZonedDateTime.from("2026-12-25T23:30[Europe/Moscow]"),
      seedEventTypes,
    );
    try {
      const policy = await callApi("getSchedulingPolicy", `${late.baseUrl}/api/scheduling-policy`);
      expect(policy.body).toMatchObject({
        bookingWindow: { startDate: "2026-12-26", endDate: "2027-01-08" },
      });

      const { days } = await slotsOf(late.baseUrl, "30min");
      expect(days).toHaveLength(14);
      expect(days[0].date).toBe("2026-12-26");
      expect(days[6].date).toBe("2027-01-01");
      expect(days[13].date).toBe("2027-01-08");
    } finally {
      await late.close();
    }
  });

  it("суббота и воскресенье — без слотов", async () => {
    const { days } = await slotsOf(server.baseUrl, "30min");
    const byDate = new Map(days.map((day) => [day.date, day.slots]));

    expect(byDate.get("2026-12-12")).toEqual([]);
    expect(byDate.get("2026-12-13")).toEqual([]);
    expect(byDate.get("2026-12-19")).toEqual([]);
    expect(byDate.get("2026-12-20")).toEqual([]);
  });

  it("старты рабочего дня идут с шагом 30 минут с 10:00", async () => {
    const { days } = await slotsOf(server.baseUrl, "30min");

    expect(days[0].slots).toEqual([
      "10:00",
      "10:30",
      "11:00",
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
      "18:30",
    ]);
  });

  it.each([
    ["15min", "18:30"],
    ["30min", "18:30"],
    ["45min", "18:00"],
    ["full-day", "10:00"],
  ])("последний старт типа %s — %s, встреча заканчивается не позже 19:00", async (id, last) => {
    const { days } = await slotsOf(server.baseUrl, id);

    expect(days[0].slots.at(-1)).toBe(last);
  });

  it("на 540 минут в рабочий день ровно один слот", async () => {
    const { days } = await slotsOf(server.baseUrl, "full-day");

    expect(days[0].slots).toEqual(["10:00"]);
  });

  it("отвечает 404 event_type_not_found на несуществующий тип", async () => {
    const res = await callApi("listSlots", `${server.baseUrl}/api/event-types/nope/slots`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: "event_type_not_found", message: "Тип встречи не найден" },
    });
  });
});
