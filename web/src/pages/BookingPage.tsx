import {
  Alert,
  Anchor,
  Badge,
  Button,
  Container,
  Group,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useState } from "react";
import { Link, useParams } from "react-router";

import { BookingPanel } from "../booking/BookingPanel";
import { getEventType, type Booking, type EventType } from "../client";
import { formatDuration, formatMeetingTime } from "../format";
import { useLoad } from "../useLoad";

// Страница записи — двухпанельный мастер: слева шапка типа,
// справа панель «календарь + слоты дня → форма».
export function BookingPage() {
  const { id = "" } = useParams();
  const [state] = useLoad(id, async (signal) => {
    const { data, error } = await getEventType({ path: { id }, signal });
    if (data) return { status: "ok" as const, eventType: data };
    if (error?.error.code === "event_type_not_found") return { status: "not-found" as const };
    return { status: "error" as const };
  });
  // Успех — полная замена содержимого страницы, не маршрут.
  const [booking, setBooking] = useState<Booking>();

  if (state.status === "ok" && booking?.eventTypeId === id) {
    return (
      <BookingSuccess
        eventType={state.eventType}
        booking={booking}
        onAgain={() => setBooking(undefined)}
      />
    );
  }

  return (
    <Container size="lg" py="xl">
      <Anchor component={Link} to="/">
        ← Каталог
      </Anchor>
      {state.status === "loading" ? <Loader mt="md" /> : null}
      {state.status === "error" ? (
        <Alert color="red" mt="md">
          Не удалось загрузить тип встречи, обновите страницу
        </Alert>
      ) : null}
      {state.status === "not-found" ? (
        <Title order={1} mt="md">
          Тип встречи не найден
        </Title>
      ) : null}
      {state.status === "ok" ? (
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl" mt="md">
          <Stack gap="xs">
            <Title order={1}>{state.eventType.title}</Title>
            <Group gap="sm">
              <Text c="dimmed">{formatDuration(state.eventType.durationMinutes)}</Text>
              <Badge variant="light">Europe/Moscow · МСК</Badge>
            </Group>
            {state.eventType.description ? (
              <Text c="dimmed">{state.eventType.description}</Text>
            ) : null}
          </Stack>
          <BookingPanel
            key={state.eventType.id}
            eventType={state.eventType}
            onBooked={setBooking}
          />
        </SimpleGrid>
      ) : null}
    </Container>
  );
}

// Экран успеха: тип, интервал, данные гостя; «Записаться ещё» возвращает
// к перечитанным слотам, ссылка — в каталог.
function BookingSuccess({
  eventType,
  booking,
  onAgain,
}: {
  eventType: EventType;
  booking: Booking;
  onAgain: () => void;
}) {
  return (
    <Container size="sm" py="xl">
      <Stack align="center" gap="sm">
        <Title order={1}>Вы записаны</Title>
        <Text fw={700}>{eventType.title}</Text>
        <Text>{formatMeetingTime(booking.start, booking.end)} (МСК)</Text>
        {booking.topic ? (
          <Text data-testid="booking-topic" maw="100%" style={{ overflowWrap: "anywhere" }}>
            Тема звонка: {booking.topic}
          </Text>
        ) : null}
        <Text c="dimmed">
          {booking.guestName} · {booking.guestEmail}
        </Text>
        <Group>
          <Button onClick={onAgain}>Записаться ещё</Button>
          <Anchor component={Link} to="/">
            Вернуться в каталог
          </Anchor>
        </Group>
      </Stack>
    </Container>
  );
}
