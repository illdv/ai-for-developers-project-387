import {
  Alert,
  Box,
  Button,
  Container,
  Flex,
  NumberInput,
  Stack,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useState, type FormEvent } from "react";

import { createEventType } from "../client";
import {
  validateEventTypeForm,
  type EventTypeForm,
  type EventTypeFormErrors,
} from "../owner/eventTypeForm";
import { UpcomingMeetings } from "../owner/UpcomingMeetings";

const emptyForm: EventTypeForm = { id: "", title: "", description: "", durationMinutes: 30 };

type Result = { ok: true } | { ok: false; message: string };

// Экран владельца: слева создание типа встречи, справа предстоящие встречи.
export function OwnerPage() {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<EventTypeFormErrors>({});
  const [result, setResult] = useState<Result>();
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof EventTypeForm>(key: K, value: EventTypeForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const validated = validateEventTypeForm(form);
    if (!validated.ok) {
      setErrors(validated.errors);
      setResult(undefined);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const { data, error } = await createEventType({ body: validated.body });
      if (data) {
        setForm(emptyForm);
        setResult({ ok: true });
      } else {
        setResult({
          ok: false,
          message: error?.error.message ?? "Не удалось создать тип, попробуйте ещё раз",
        });
      }
    } catch {
      setResult({ ok: false, message: "Не удалось создать тип, попробуйте ещё раз" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container size="lg" py="xl">
      {/* Телефон: список встреч под формой; от md — рядом. */}
      <Flex direction={{ base: "column", md: "row" }} align="flex-start" gap="xl">
        <Box component="form" onSubmit={submit} noValidate w="100%" miw={0} maw={{ md: 420 }}>
          <Stack>
            <Title order={2}>Создать тип встречи</Title>
            {result ? (
              <Alert color={result.ok ? "teal" : "red"}>
                {result.ok ? "Тип создан — гость уже видит его в каталоге" : result.message}
              </Alert>
            ) : null}
            <TextInput
              label="id"
              description="Ссылка: /event-types/…"
              placeholder="intro-call"
              value={form.id}
              error={errors.id}
              onChange={(e) => set("id", e.currentTarget.value)}
            />
            <TextInput
              label="Название"
              value={form.title}
              error={errors.title}
              onChange={(e) => set("title", e.currentTarget.value)}
            />
            <Textarea
              label="Описание"
              description="Необязательно"
              autosize
              minRows={2}
              maxRows={4}
              value={form.description}
              error={errors.description}
              onChange={(e) => set("description", e.currentTarget.value)}
            />
            <NumberInput
              label="Длительность, минуты"
              min={15}
              max={540}
              step={15}
              allowDecimal={false}
              // Без подрезки: выход за 15–540 показывается ошибкой, а не молча исправляется.
              clampBehavior="none"
              value={form.durationMinutes}
              error={errors.durationMinutes}
              onChange={(v) => set("durationMinutes", typeof v === "number" ? v : "")}
            />
            <Button type="submit" loading={submitting}>
              Создать
            </Button>
          </Stack>
        </Box>

        <UpcomingMeetings />
      </Flex>
    </Container>
  );
}
