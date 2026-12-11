import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { operations } from "../generated/api.js";
import {
  zCreateBookingResponse,
  zCreateEventTypeResponse,
  zErrorResponse,
  zGetEventTypeResponse,
  zGetHealthResponse,
  zGetSchedulingPolicyResponse,
  zListEventTypesResponse,
  zListMeetingsResponse,
  zListSlotsResponse,
} from "../generated/zod/zod.gen.js";

type Operation = keyof operations;
type Responses<O extends Operation> = operations[O]["responses"];
type JsonBody<R> = R extends { content: { "application/json": infer B } } ? B : never;

// Сгенерированная схема тела на каждый статус каждой операции контракта: тип
// не даёт пропустить операцию или статус. Плагин генерирует схемы только для
// успешных ответов, тело всех ошибок — единое ErrorResponse.
const responseSchemas = {
  getHealth: { 200: zGetHealthResponse },
  getSchedulingPolicy: { 200: zGetSchedulingPolicyResponse },
  listEventTypes: { 200: zListEventTypesResponse },
  createEventType: { 201: zCreateEventTypeResponse, 400: zErrorResponse, 409: zErrorResponse },
  getEventType: { 200: zGetEventTypeResponse, 404: zErrorResponse },
  listSlots: { 200: zListSlotsResponse, 404: zErrorResponse },
  listMeetings: { 200: zListMeetingsResponse },
  createBooking: {
    201: zCreateBookingResponse,
    400: zErrorResponse,
    404: zErrorResponse,
    409: zErrorResponse,
  },
} satisfies {
  [O in Operation]: { [S in keyof Responses<O>]: z.ZodType<JsonBody<Responses<O>[S]>> };
};

export type ApiResponse = { status: number; body: unknown };

// Запрос к операции контракта: статус ответа объявлен у операции, JSON проходит
// сгенерированную схему этого статуса, лишних полей нет (схемы их молча
// отбрасывают — сравниваем разобранное с исходным).
export async function callApi(
  operation: Operation,
  url: string,
  init?: RequestInit,
): Promise<ApiResponse> {
  const res = await fetch(url, init);
  const schemas: Partial<Record<number, z.ZodType>> = responseSchemas[operation];
  const schema = schemas[res.status];
  if (!schema) throw new Error(`${operation}: статус ${res.status} не объявлен в контракте`);
  const body: unknown = await res.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new Error(
      `${operation} ${res.status}: тело не по контракту\n${z.prettifyError(parsed.error)}`,
    );
  }
  if (!isDeepStrictEqual(parsed.data, body)) {
    throw new Error(
      `${operation} ${res.status}: в теле поля вне контракта\n${JSON.stringify(body)}`,
    );
  }
  return { status: res.status, body };
}

export const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: typeof body === "string" ? body : JSON.stringify(body),
});
