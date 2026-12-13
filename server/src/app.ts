import { serveStatic } from "@hono/node-server/serve-static";
import { Mutex } from "async-mutex";
import { Hono, type Context } from "hono";
import { errorBody, type Booking, type EventType, type Meeting } from "./api.js";
import { readJsonBody } from "./body.js";
import { checkStart, freeSlots, overlapsBusy, schedulingPolicy } from "./scheduling.js";
import { zCreateBookingBody, zCreateEventTypeBody } from "./generated/zod/zod.gen.js";
import { createStore } from "./store.js";

export type AppDeps = {
  // Текущее время в Europe/Moscow: прод — системные часы, тесты — фиксированные.
  now: () => Temporal.ZonedDateTime;
  // Стартовые типы встреч: прод — seed, тесты — seed и нужные им типы.
  eventTypes: EventType[];
  // Каталог собранного web: прод отдаёт его на том же origin, dev/тесты API — без него.
  webDir?: string;
};

export function createApp(deps: AppDeps) {
  const store = createStore(deps.eventTypes);
  // Проверка пересечения и запись встречи — одна критическая секция:
  // из одновременных бронирований одного времени успешно только одно.
  const bookingLock = new Mutex();

  const app = new Hono()
    .get("/api/health", (c) => c.json({ status: "ok" }))
    .get("/api/scheduling-policy", (c) => c.json(schedulingPolicy(deps.now())))
    .get("/api/event-types", (c) => c.json(store.listEventTypes()))
    .post("/api/event-types", async (c) => {
      const body = await readJsonBody(c, zCreateEventTypeBody);
      if (!body.ok) return body.response;
      if (!store.addEventType(body.data)) {
        return c.json(
          errorBody("duplicate_id", `Тип встречи с id «${body.data.id}» уже существует`),
          409,
        );
      }
      return c.json(body.data, 201);
    })
    .get("/api/event-types/:id", (c) => {
      const eventType = store.findEventType(c.req.param("id"));
      if (!eventType) return eventTypeNotFound(c);
      return c.json(eventType);
    })
    .get("/api/event-types/:id/slots", (c) => {
      const eventType = store.findEventType(c.req.param("id"));
      if (!eventType) return eventTypeNotFound(c);
      return c.json({
        days: freeSlots(deps.now(), eventType.durationMinutes, store.busyIntervals()),
      });
    })
    .post("/api/bookings", async (c) => {
      const body = await readJsonBody(c, zCreateBookingBody);
      if (!body.ok) return body.response;
      const { eventTypeId, guestName, guestEmail } = body.data;
      // Пустая после обрезки тема — всё равно что отсутствует: поля в ответе нет.
      const topic = body.data.topic || undefined;
      const eventType = store.findEventType(eventTypeId);
      if (!eventType) return eventTypeNotFound(c);
      const checked = checkStart(deps.now(), body.data.start, eventType.durationMinutes);
      if (!checked.ok) return c.json(errorBody("invalid_start", checked.message), 400);
      const { start, end } = checked.interval;
      const booked = await bookingLock.runExclusive(() => {
        if (overlapsBusy(checked.interval, store.busyIntervals())) return false;
        store.addMeeting({ start, end, eventType, guestName, guestEmail, topic });
        return true;
      });
      if (!booked) {
        return c.json(errorBody("slot_conflict", "Время только что заняли, выберите другое"), 409);
      }
      const booking: Booking = {
        eventTypeId,
        start: formatDateTime(start),
        end: formatDateTime(end),
        guestName,
        guestEmail,
        ...(topic ? { topic } : {}),
      };
      return c.json(booking, 201);
    })
    .get("/api/bookings", (c) => {
      // Предстоящие — ещё не закончившиеся: идущая встреча видна до конца,
      // окно записи список не обрезает.
      const now = deps.now().toPlainDateTime();
      const upcoming = store
        .listMeetings()
        .filter((meeting) => Temporal.PlainDateTime.compare(meeting.end, now) > 0)
        .sort((a, b) => Temporal.PlainDateTime.compare(a.start, b.start))
        .map(({ eventType, start, end, guestName, guestEmail, topic }): Meeting => ({
          eventType: {
            id: eventType.id,
            title: eventType.title,
            durationMinutes: eventType.durationMinutes,
          },
          start: formatDateTime(start),
          end: formatDateTime(end),
          guestName,
          guestEmail,
          ...(topic ? { topic } : {}),
        }));
      return c.json(upcoming);
    });

  if (deps.webDir) {
    // Собранный SPA: файлы как есть, остальные не-API пути — index.html (маршрут
    // решает react-router). /api/* сюда не доходит, неизвестный API — 404 Hono.
    const root = deps.webDir;
    const index = serveStatic({ root, path: "index.html" });
    app
      .get("*", serveStatic({ root }))
      .get("*", (c, next) => (c.req.path.startsWith("/api/") ? next() : index(c, next)));
  }
  return app;
}

function eventTypeNotFound(c: Context) {
  return c.json(errorBody("event_type_not_found", "Тип встречи не найден"), 404);
}

function formatDateTime(value: Temporal.PlainDateTime) {
  return value.toString({ smallestUnit: "minute" });
}
