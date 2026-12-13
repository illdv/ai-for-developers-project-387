import type { EventType } from "./api.js";
import type { BusyInterval } from "./scheduling.js";

export const seedEventTypes: EventType[] = [
  {
    id: "intro",
    title: "Вступительный звонок",
    description: "Короткий вступительный звонок, чтобы познакомиться и обсудить задачи.",
    durationMinutes: 30,
  },
  { id: "30min", title: "Встреча на 30 минут", durationMinutes: 30 },
  { id: "15min", title: "Встреча на 15 минут", durationMinutes: 15 },
];

// Встреча: занятый интервал, тип и данные гостя.
export type StoredMeeting = BusyInterval & {
  eventType: EventType;
  guestName: string;
  guestEmail: string;
  topic?: string;
};

// Хранение в памяти процесса: перезапуск сбрасывает данные к стартовым типам.
// Map сохраняет порядок вставки — это и есть порядок каталога.
export function createStore(initialEventTypes: EventType[]) {
  const eventTypes = new Map(initialEventTypes.map((type) => [type.id, type]));
  // Встречи всех типов в порядке бронирования.
  const meetings: StoredMeeting[] = [];

  return {
    listEventTypes: () => [...eventTypes.values()],
    findEventType: (id: string) => eventTypes.get(id),
    listMeetings: (): readonly StoredMeeting[] => meetings,
    busyIntervals: (): BusyInterval[] => meetings,
    addMeeting: (meeting: StoredMeeting) => {
      meetings.push(meeting);
    },
    // false — id занят: типы иммутабельны, существующий не перезаписывается.
    addEventType: (type: EventType) => {
      if (eventTypes.has(type.id)) return false;
      eventTypes.set(type.id, type);
      return true;
    },
  };
}
