import {
  Alert,
  Anchor,
  Box,
  Button,
  Group,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { DatePicker } from "@mantine/dates";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import {
  createBooking,
  getSchedulingPolicy,
  listSlots,
  type Booking,
  type EventType,
} from "../client";
import { formatDate, formatInterval } from "../format";
import { useLoad } from "../useLoad";
import { validateBookingForm, type BookingFormErrors } from "./bookingForm";

// Выбранный слот: дата и старт как есть из ответа слотов — их и отправит бронирование.
type Selection = { date: string; start: string };

// Правая панель страницы записи: календарь окна → слоты дня → форма бронирования.
// Окно и слоты считает сервер; даты — наивные строки, через Date их не пропускаем.
export function BookingPanel({
  eventType,
  onBooked,
}: {
  eventType: EventType;
  onBooked: (booking: Booking) => void;
}) {
  const [state, setState] = useLoad(eventType.id, async (signal) => {
    const [policy, slots] = await Promise.all([
      getSchedulingPolicy({ signal }),
      listSlots({ path: { id: eventType.id }, signal }),
    ]);
    if (!policy.data || !slots.data) return { status: "error" as const };
    return { status: "ok" as const, window: policy.data.bookingWindow, days: slots.data.days };
  });
  const [date, setDate] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  // Слот заняли, пока гость заполнял форму: слоты перечитаны, выбор сброшен.
  const [conflict, setConflict] = useState(false);

  if (state.status === "loading") return <Loader />;
  if (state.status === "error")
    return <Alert color="red">Не удалось загрузить свободное время, обновите страницу</Alert>;

  const onConflict = async () => {
    setSelection(null);
    setConflict(true);
    try {
      const { data } = await listSlots({ path: { id: eventType.id } });
      setState(data ? { ...state, days: data.days } : { status: "error" });
    } catch {
      setState({ status: "error" });
    }
  };

  if (selection) {
    return (
      <BookingForm
        eventType={eventType}
        selection={selection}
        onBack={() => setSelection(null)}
        onBooked={onBooked}
        onConflict={onConflict}
      />
    );
  }

  const slotsByDate = new Map(state.days.map((day) => [day.date, day.slots]));
  if (state.days.every((day) => day.slots.length === 0)) {
    return (
      <Stack align="center" gap="sm" py="xl">
        <Title order={2} size="h3">
          Расписание заполнено
        </Title>
        <Text c="dimmed">На ближайшие две недели свободного времени нет.</Text>
        <Anchor component={Link} to="/">
          Вернуться в каталог
        </Anchor>
      </Stack>
    );
  }

  const daySlots = date ? (slotsByDate.get(date) ?? []) : [];

  return (
    <Stack>
      {conflict ? (
        <Alert color="red" title="Слот занят">
          Время только что заняли, выберите другое
        </Alert>
      ) : null}
      <Title order={2} size="h4">
        Выберите день
      </Title>
      <DatePicker
        data-testid="booking-calendar"
        value={date}
        onChange={setDate}
        defaultDate={date ?? state.window.startDate}
        minDate={state.window.startDate}
        maxDate={state.window.endDate}
        excludeDate={(day) => (slotsByDate.get(day) ?? []).length === 0}
        hideOutsideDates
        nextLabel="Следующий месяц"
        previousLabel="Предыдущий месяц"
      />
      {date ? (
        <>
          <Title order={2} size="h4">
            Свободное время
          </Title>
          {daySlots.length === 0 ? (
            <Text c="dimmed">В этот день свободного времени нет, выберите другой.</Text>
          ) : null}
          <SimpleGrid cols={2} spacing="xs" role="group" aria-label="Свободное время">
            {daySlots.map((start) => (
              <Button
                key={start}
                variant="default"
                onClick={() => {
                  setConflict(false);
                  setSelection({ date, start });
                }}
              >
                {formatInterval(start, eventType.durationMinutes)}
              </Button>
            ))}
          </SimpleGrid>
        </>
      ) : null}
    </Stack>
  );
}

// Форма гостя выбранного слота: клиент валидирует теми же правилами, что сервер.
function BookingForm({
  eventType,
  selection,
  onBack,
  onBooked,
  onConflict,
}: {
  eventType: EventType;
  selection: Selection;
  onBack: () => void;
  onBooked: (booking: Booking) => void;
  onConflict: () => void;
}) {
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [topic, setTopic] = useState("");
  const [errors, setErrors] = useState<BookingFormErrors>({});
  const [failure, setFailure] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const validated = validateBookingForm({ guestName, guestEmail, topic });
    if (!validated.ok) {
      setErrors(validated.errors);
      return;
    }
    setErrors({});
    setFailure(undefined);
    setSubmitting(true);
    try {
      const { data, error } = await createBooking({
        body: {
          eventTypeId: eventType.id,
          start: `${selection.date}T${selection.start}`,
          ...validated.guest,
        },
      });
      if (data) onBooked(data);
      else if (error?.error.code === "slot_conflict") onConflict();
      else {
        setFailure(error?.error.message ?? "Не удалось записаться, попробуйте ещё раз");
        setSubmitting(false);
      }
    } catch {
      setFailure("Не удалось записаться, попробуйте ещё раз");
      setSubmitting(false);
    }
  };

  return (
    <Box component="form" onSubmit={submit} noValidate>
      <Stack>
        <Title order={2} size="h4">
          Ваши данные
        </Title>
        <Text>
          {formatDate(selection.date)} ·{" "}
          {formatInterval(selection.start, eventType.durationMinutes)} (МСК)
        </Text>
        {failure ? <Alert color="red">{failure}</Alert> : null}
        <TextInput
          label="Имя"
          value={guestName}
          error={errors.guestName}
          onChange={(e) => setGuestName(e.currentTarget.value)}
        />
        <TextInput
          label="Email"
          type="email"
          value={guestEmail}
          error={errors.guestEmail}
          onChange={(e) => setGuestEmail(e.currentTarget.value)}
        />
        <TextInput
          label="Тема звонка"
          description="Тема звонка видна всем. Не указывайте конфиденциальные данные."
          value={topic}
          error={errors.topic}
          onChange={(e) => setTopic(e.currentTarget.value)}
        />
        <Group>
          <Button variant="default" onClick={onBack}>
            Назад
          </Button>
          <Button type="submit" loading={submitting}>
            Записаться
          </Button>
        </Group>
      </Stack>
    </Box>
  );
}
