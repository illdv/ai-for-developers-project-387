import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { seedEventTypes } from "./store.js";

const port = Number(process.env.PORT ?? 3000);
const app = createApp({
  now: () => Temporal.Now.zonedDateTimeISO("Europe/Moscow"),
  eventTypes: seedEventTypes,
  // Прод (Docker) задаёт каталог собранного web; в dev web отдаёт Vite.
  webDir: process.env.WEB_DIR,
});

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Server is running on http://localhost:${info.port}`);
});
