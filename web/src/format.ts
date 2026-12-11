export function formatDuration(minutes: number): string {
  return `${minutes} мин`;
}

// Интервал слота «11:00–11:30» по старту "HH:mm" и длительности; слот целиком
// в рабочих часах, через полночь не переходит.
export function formatInterval(start: string, durationMinutes: number): string {
  const [hours, minutes] = start.split(":").map(Number);
  const end = hours * 60 + minutes + durationMinutes;
  return `${start}–${pad(Math.floor(end / 60))}:${pad(end % 60)}`;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

const months = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

// Дата «8 декабря 2026» по наивной строке "YYYY-MM-DD" — без Date и таймзоны браузера.
export function formatDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day} ${months[month - 1]} ${year}`;
}

// Дата и время наивного "YYYY-MM-DDTHH:mm" — как есть, без Date и таймзоны браузера.
function splitDateTime(value: string): { date: string; time: string } {
  const [date, time] = value.split("T");
  return { date, time };
}

// «8 декабря 2026 · 10:00–10:30» по наивным началу и концу: встреча целиком
// в рабочих часах одного дня.
export function formatMeetingTime(start: string, end: string): string {
  const { date, time } = splitDateTime(start);
  return `${formatDate(date)} · ${time}–${splitDateTime(end).time}`;
}
