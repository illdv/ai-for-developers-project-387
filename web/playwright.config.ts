import { readdirSync } from "node:fs";
import { createServer } from "node:net";
import { defineConfig, devices } from "@playwright/test";

// Свободный порт от ОС: параллельные прогоны (worktree, dev-сервер) не конфликтуют.
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().once("error", reject);
    server.listen(0, () => {
      const address = server.address();
      server.close(() =>
        typeof address === "object" && address ? resolve(address.port) : reject(),
      );
    });
  });
}

// Каждый спек-файл получает свой стенд — настоящий сервер и vite preview к нему:
// данные в памяти сервера не текут между файлами (брони одного спека не закрывают
// слоты другому), и результат не зависит от порядка запуска. Внутри файла сервер
// общий — создавайте сущности с уникальными id.
const specs = readdirSync(new URL("e2e", import.meta.url)).filter((file) =>
  file.endsWith(".spec.ts"),
);

// Конфиг перечитывается в каждом воркере: порты выбирает основной процесс
// и передаёт воркерам через окружение.
process.env.E2E_PORTS ??= JSON.stringify(
  await Promise.all(specs.map(async () => ({ api: await freePort(), web: await freePort() }))),
);
const stands = (JSON.parse(process.env.E2E_PORTS) as { api: number; web: number }[]).map(
  (ports, i) => ({
    spec: specs[i],
    apiUrl: `http://localhost:${ports.api}`,
    webPort: ports.web,
    webUrl: `http://localhost:${ports.web}`,
  }),
);

const recordEvidence = process.env.GITHUB_EVENT_NAME === "pull_request";

// Браузерный сценарий: собранный фронтенд (vite preview, /api проксируется)
// и настоящий сервер с системными часами.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  workers: 1,
  reporter: recordEvidence
    ? [["github"], ["json", { outputFile: "test-results/results.json" }]]
    : process.env.CI
      ? "github"
      : "list",
  use: {
    trace: recordEvidence ? "on" : "retain-on-failure",
    screenshot: recordEvidence ? "on" : "off",
  },
  projects: stands.map(({ spec, webUrl }) => ({
    name: spec.replace(".spec.ts", ""),
    testMatch: spec,
    use: { ...devices["Desktop Chrome"], baseURL: webUrl },
  })),
  // Серверы стартуют по очереди: бандл собирает первый preview, остальные его переиспользуют.
  // --bypass-lock: несколько preview одного проекта здесь намеренны (vite по умолчанию запрещает).
  webServer: stands.flatMap(({ apiUrl, webPort, webUrl }, i) => [
    {
      command: "npm run start:test -w server",
      cwd: "..",
      env: { PORT: new URL(apiUrl).port } as Record<string, string>,
      url: `${apiUrl}/api/health`,
    },
    {
      command: `${i === 0 ? "vite build && " : ""}vite preview --port ${webPort} --strictPort --bypass-lock`,
      env: { API_ORIGIN: apiUrl },
      url: webUrl,
    },
  ]),
});
