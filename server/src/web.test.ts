import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedEventTypes } from "./store.js";
import { startServer, type TestServer } from "./test/server.js";

const now = Temporal.ZonedDateTime.from("2026-12-07T09:00[Europe/Moscow]");
const indexHtml = '<!doctype html><div id="root"></div>';

let webDir: string;
let server: TestServer;

beforeAll(async () => {
  webDir = await mkdtemp(join(tmpdir(), "web-dist-"));
  await mkdir(join(webDir, "assets"));
  await writeFile(join(webDir, "index.html"), indexHtml);
  await writeFile(join(webDir, "assets", "app.js"), "console.log(1);");
  server = await startServer(() => now, seedEventTypes, webDir);
});

afterAll(async () => {
  await server.close();
  await rm(webDir, { recursive: true, force: true });
});

describe("собранный web на одном origin с API", () => {
  it("главная — index.html", async () => {
    const res = await fetch(`${server.baseUrl}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/html/);
    expect(await res.text()).toBe(indexHtml);
  });

  it.each(["/owner", "/event-types/intro"])("маршрут SPA %s — index.html", async (path) => {
    const res = await fetch(`${server.baseUrl}${path}`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(indexHtml);
  });

  it("asset отдаётся как файл", async () => {
    const res = await fetch(`${server.baseUrl}/assets/app.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/javascript/);
    expect(await res.text()).toBe("console.log(1);");
  });

  it("неизвестный /api/* — 404 Hono, а не index.html", async () => {
    const res = await fetch(`${server.baseUrl}/api/nope`);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toBe(indexHtml);
  });

  it("API работает рядом со статикой", async () => {
    const res = await fetch(`${server.baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});
