import type { DaySlots, SchedulingPolicy } from "./api.js";

// Правила времени спеки: Europe/Moscow, пн–пт 10:00–19:00, шаг стартов 30 минут,
// окно записи — 14 календарных дней начиная с завтрашнего.
const workStart = Temporal.PlainTime.from("10:00");
const workEnd = Temporal.PlainTime.from("19:00");
const slotStepMinutes = 30;
const windowDays = 14;
const saturday = 6;

// Занятый интервал [start, end) в наивном времени Europe/Moscow.
export type BusyInterval = { start: Temporal.PlainDateTime; end: Temporal.PlainDateTime };

export function schedulingPolicy(now: Temporal.ZonedDateTime): SchedulingPolicy {
  const days = windowDates(now);
  return {
    timeZone: "Europe/Moscow",
    workingHours: { start: formatTime(workStart), end: formatTime(workEnd) },
    slotStepMinutes,
    bookingWindow: { startDate: days[0].toString(), endDate: days.at(-1)!.toString() },
  };
}

// Свободные старты по дням окна: слот на сетке шага целиком в рабочих часах
// рабочего дня и без строгого пересечения с занятыми интервалами.
export function freeSlots(
  now: Temporal.ZonedDateTime,
  durationMinutes: number,
  busy: BusyInterval[],
): DaySlots[] {
  return windowDates(now).map((date) => ({
    date: date.toString(),
    slots: date.dayOfWeek < saturday ? daySlots(date, durationMinutes, busy) : [],
  }));
}

function daySlots(date: Temporal.PlainDate, durationMinutes: number, busy: BusyInterval[]) {
  const dayEnd = date.toPlainDateTime(workEnd);
  const slots: string[] = [];
  for (
    let start = date.toPlainDateTime(workStart);
    Temporal.PlainDateTime.compare(start.add({ minutes: durationMinutes }), dayEnd) <= 0;
    start = start.add({ minutes: slotStepMinutes })
  ) {
    const end = start.add({ minutes: durationMinutes });
    if (!overlapsBusy({ start, end }, busy)) slots.push(formatTime(start.toPlainTime()));
  }
  return slots;
}

type StartCheck = { ok: true; interval: BusyInterval } | { ok: false; message: string };

// Пять статичных проверок начала встречи по порядку: формат → сетка → рабочие
// часы с учётом длительности → рабочий день → окно записи.
export function checkStart(
  now: Temporal.ZonedDateTime,
  start: string,
  durationMinutes: number,
): StartCheck {
  const parsed = parseLocalDateTime(start);
  if (!parsed) return { ok: false, message: "Время начала — в формате ГГГГ-ММ-ДДTЧЧ:ММ" };
  const end = parsed.add({ minutes: durationMinutes });
  const date = parsed.toPlainDate();
  const fromWorkStart = parsed.toPlainTime().since(workStart).total("minutes");
  if (fromWorkStart % slotStepMinutes !== 0) {
    return { ok: false, message: "Время начала — с шагом 30 минут от 10:00" };
  }
  if (fromWorkStart < 0 || Temporal.PlainDateTime.compare(end, date.toPlainDateTime(workEnd)) > 0) {
    return { ok: false, message: "Встреча должна целиком уместиться в рабочие часы 10:00–19:00" };
  }
  if (date.dayOfWeek >= saturday) {
    return { ok: false, message: "Запись — только на рабочие дни, пн–пт" };
  }
  const days = windowDates(now);
  if (
    Temporal.PlainDate.compare(date, days[0]) < 0 ||
    Temporal.PlainDate.compare(date, days.at(-1)!) > 0
  ) {
    return { ok: false, message: "Запись — только на 14 дней начиная с завтрашнего" };
  }
  return { ok: true, interval: { start: parsed, end } };
}

// Только `YYYY-MM-DDTHH:mm`: без секунд и смещения, с существующей датой.
function parseLocalDateTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
  try {
    return Temporal.PlainDateTime.from(value);
  } catch {
    return undefined;
  }
}

// Строгое пересечение: подряд идущая встреча (start = чужой end) не пересекается.
export function overlapsBusy(candidate: BusyInterval, busy: BusyInterval[]) {
  return busy.some(
    (interval) =>
      Temporal.PlainDateTime.compare(candidate.start, interval.end) < 0 &&
      Temporal.PlainDateTime.compare(candidate.end, interval.start) > 0,
  );
}

function windowDates(now: Temporal.ZonedDateTime) {
  const tomorrow = now.toPlainDate().add({ days: 1 });
  return Array.from({ length: windowDays }, (_, i) => tomorrow.add({ days: i }));
}

function formatTime(time: Temporal.PlainTime) {
  return time.toString({ smallestUnit: "minute" });
}
