import { Alert, Card, Container, Group, Loader, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router";

import { listEventTypes } from "../client";
import { ownerName } from "../data/owner";
import { formatDuration } from "../format";
import { useLoad } from "../useLoad";

export function MainPage() {
  const [state] = useLoad("", async (signal) => {
    const { data } = await listEventTypes({ signal });
    return data ? { status: "ok" as const, eventTypes: data } : { status: "error" as const };
  });

  return (
    <Container size="sm" py="xl">
      <Title order={1} mb="xl">
        {ownerName}
      </Title>
      {state.status === "loading" ? <Loader /> : null}
      {state.status === "error" ? (
        <Alert color="red">Не удалось загрузить каталог, обновите страницу</Alert>
      ) : null}
      {state.status === "ok" ? (
        <Stack>
          {state.eventTypes.map((type) => (
            <Card
              key={type.id}
              component={Link}
              to={`/event-types/${type.id}`}
              withBorder
              padding="lg"
              radius="md"
            >
              <Group justify="space-between" mb={type.description ? "xs" : 0}>
                <Title order={2} size="h4">
                  {type.title}
                </Title>
                <Text c="dimmed">{formatDuration(type.durationMinutes)}</Text>
              </Group>
              {type.description ? <Text c="dimmed">{type.description}</Text> : null}
            </Card>
          ))}
        </Stack>
      ) : null}
    </Container>
  );
}
