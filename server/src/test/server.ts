import { serve } from "@hono/node-server";
import type { EventType } from "../api.js";
import { createApp } from "../app.js";

export type TestServer = { baseUrl: string; close: () => Promise<void> };

// Настоящий serve() на ephemeral-порту; часы задаёт тест, чтобы правила
// времени были детерминированы.
export async function startServer(
  now: () => Temporal.ZonedDateTime,
  eventTypes: EventType[],
  webDir?: string,
): Promise<TestServer> {
  const server = serve({ fetch: createApp({ now, eventTypes, webDir }).fetch, port: 0 });
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("server has no TCP address");
  }
  return {
    baseUrl: `http://localhost:${address.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
