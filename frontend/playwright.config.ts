import { defineConfig, devices } from "@playwright/test";

// Use localhost (not 127.0.0.1) so FastAPI CORS matches the default dev origin.
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER
    ? undefined
    : [
        {
          command: "node e2e/speech-stub.mjs",
          url: "http://127.0.0.1:8765/health",
          reuseExistingServer: true,
        },
        {
          command: "node e2e/smtp-stub.mjs",
          url: "http://127.0.0.1:8767/",
          reuseExistingServer: true,
        },
        {
          command: `bash -c 'cd ../backend && . .venv/bin/activate && DATABASE_URL=postgresql+psycopg://leo:leo@localhost:5432/leo JWT_SECRET=local-test-secret APP_ENV=development REDIS_URL=redis://localhost:6379/0 TRANSCRIPTION_API_KEY=e2e-stub TRANSCRIPTION_BASE_URL=http://127.0.0.1:8765/v1 BOT_TOKEN=1:e2e TELEGRAM_WEBHOOK_SECRET=e2e-secret TELEGRAM_API_URL=http://127.0.0.1:8765/telegram ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=e2e-only-admin-password ADMIN_TOTP_SECRET=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ SMTP_HOST=localhost SMTP_PORT=8766 SMTP_USERNAME=leo@example.com SMTP_PASSWORD=e2e SMTP_FROM=leo@example.com SSL_CERT_FILE=/tmp/leo-e2e-smtp.pem uvicorn app.main:app --host 127.0.0.1 --port 8000'`,
          url: `${apiURL}/api/health`,
          reuseExistingServer: true,
          timeout: 120_000,
        },
        {
          command: "npm run start",
          url: baseURL,
          reuseExistingServer: true,
          env: {
            ...process.env,
            NEXT_PUBLIC_API_URL: apiURL,
          },
          timeout: 120_000,
        },
      ],
});