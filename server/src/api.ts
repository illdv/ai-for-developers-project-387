import type { components } from "./generated/api.js";

export type EventType = components["schemas"]["EventType"];
export type SchedulingPolicy = components["schemas"]["SchedulingPolicy"];
export type DaySlots = components["schemas"]["DaySlots"];
export type Booking = components["schemas"]["Booking"];
export type Meeting = components["schemas"]["Meeting"];
type ErrorCode = components["schemas"]["ErrorCode"];
type ErrorResponse = components["schemas"]["ErrorResponse"];

export function errorBody(code: ErrorCode, message: string): ErrorResponse {
  return { error: { code, message } };
}
