import { Alert, Box, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { listMeetings } from "../client";
import { formatDuration, formatMeetingTime } from "../format";
import { useLoad } from "../useLoad";

// Предстоящие встречи всех типов: фильтр и порядок задаёт сервер.
export function UpcomingMeetings() {
  const [state] = useLoad("", async (signal) => {
    const { data } = await listMeetings({ signal });
    return data ? { status: "ok" as const, meetings: data } : { status: "error" as const };
  });

  return (
    <Stack w="100%" miw={0}>
      <Title order={2}>Предстоящие встречи</Title>
      {state.status === "loading" ? <Loader /> : null}
      {state.status === "error" ? (
        <Alert color="red">Не удалось загрузить встречи, обновите страницу</Alert>
      ) : null}
      {state.status === "ok" && state.meetings.length === 0 ? (
        <Box p="xl" ta="center" c="dimmed" style={{ border: "1px dashed currentColor" }}>
          <Text>Предстоящих встреч нет</Text>
          <Text>Когда гость забронирует слот, встреча появится здесь.</Text>
        </Box>
      ) : null}
      {state.status === "ok" && state.meetings.length > 0 ? (
        // Уже 480 px колонки «Когда» и «Гость» ломаются по слогам — дальше прокрутка.
        <Table.ScrollContainer minWidth={480} type="native">
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Тип</Table.Th>
                <Table.Th>Когда (МСК)</Table.Th>
                <Table.Th>Гость</Table.Th>
                <Table.Th>Тема</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {state.meetings.map((meeting) => (
                // Встречи не пересекаются: начало однозначно задаёт строку.
                <Table.Tr key={meeting.start}>
                  <Table.Td>
                    <Text fw={700}>{meeting.eventType.title}</Text>
                    <Text fz="xs" c="dimmed">
                      {formatDuration(meeting.eventType.durationMinutes)}
                    </Text>
                  </Table.Td>
                  <Table.Td>{formatMeetingTime(meeting.start, meeting.end)}</Table.Td>
                  <Table.Td>
                    <Text>{meeting.guestName}</Text>
                    <Text fz="xs" c="dimmed">
                      {meeting.guestEmail}
                    </Text>
                  </Table.Td>
                  <Table.Td style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>
                    {meeting.topic ?? "—"}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : null}
    </Stack>
  );
}
