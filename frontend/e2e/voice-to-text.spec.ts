import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";
const stubURL = process.env.SPEECH_STUB_URL ?? "http://127.0.0.1:8765";
const TRANSCRIPT = "Meeting notes for the launch plan";

test.use({
  permissions: ["microphone"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
});

interface Session {
  access: string;
  refresh: string;
}

function wav(seconds = 1): Buffer {
  const samples = 8000 * seconds;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(8000, 24);
  buffer.writeUInt32LE(16000, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  return buffer;
}

const headers = (session: Session) => ({ Authorization: `Bearer ${session.access}` });

async function createUser(request: APIRequestContext, language = "en"): Promise<Session> {
  const email = `voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const response = await request.post(`${apiURL}/api/auth/register`, {
    data: { email, password: "TestPass123!", full_name: "Voice User" },
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  const session = { access: body.access_token, refresh: body.refresh_token };
  const onboarded = await request.post(`${apiURL}/api/auth/onboarding/complete`, {
    headers: headers(session),
    data: { preferred_language: language, libraries: ["Work"] },
  });
  expect(onboarded.ok()).toBe(true);
  return session;
}

async function signIn(page: Page, session: Session) {
  await page.addInitScript(({ access, refresh }) => {
    if (window.sessionStorage.getItem("e2e.signed")) return;
    window.sessionStorage.setItem("e2e.signed", "1");
    window.localStorage.setItem("leo.access", access);
    window.localStorage.setItem("leo.refresh", refresh);
    window.localStorage.setItem("leo.remember", "1");
  }, session);
}

async function stub(request: APIRequestContext, mode = "ok", reset = false) {
  const response = await request.post(`${stubURL}/control`, { data: { mode, reset } });
  return (await response.json()) as { calls: number; lastLanguage: string | null };
}

async function stubState(request: APIRequestContext) {
  return (await (await request.get(`${stubURL}/control`)).json()) as { calls: number; lastLanguage: string | null };
}

async function openVoice(page: Page) {
  await page.goto("/thoughts/new");
  await page.getByRole("button", { name: "Voice to text" }).click();
  await expect(page.getByRole("button", { name: "Start recording" })).toBeVisible();
}

async function upload(page: Page, name = "launch.wav", buffer = wav(), mimeType = "audio/wav") {
  await page.getByTestId("voice-file-input").setInputFiles({ name, mimeType, buffer });
}

async function notes(request: APIRequestContext, session: Session) {
  const response = await request.get(`${apiURL}/api/thoughts`, { headers: headers(session) });
  return (await response.json()).items as Array<Record<string, string | null>>;
}

async function libraries(request: APIRequestContext, session: Session) {
  const response = await request.get(`${apiURL}/api/libraries`, { headers: headers(session) });
  return (await response.json()) as Array<{ id: string; name: string; kind: string }>;
}

const panel = (page: Page) => page.getByTestId("voice-to-text");
const alert = (page: Page) => panel(page).getByRole("alert");

test.beforeEach(async ({ request }) => {
  await stub(request, "ok", true);
});

test("record, stop, transcribe, edit, save to Notes, and persist after refresh", async ({ page, request }) => {
  const session = await createUser(request);
  await signIn(page, session);
  await openVoice(page);

  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(panel(page).getByText("Recording", { exact: true })).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText("00:01");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(panel(page).getByText("Paused")).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(panel(page).getByText("Recording", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();

  await expect(page.getByRole("heading", { name: "Audio is ready" })).toBeVisible();
  await expect(panel(page).locator("audio")).toBeVisible();
  expect((await stubState(request)).calls).toBe(0);

  await page.getByRole("button", { name: "Transcribe", exact: true }).click();
  const transcript = page.getByLabel("Transcript");
  await expect(transcript).toHaveValue(TRANSCRIPT);
  await expect(page.getByText("Detected language: English")).toBeVisible();
  expect(await notes(request, session)).toHaveLength(0);

  await transcript.fill("Edited launch plan");
  await page.getByLabel("Note title").fill("Launch plan");
  await expect(page.getByLabel("Save to")).toHaveValue("notes");
  await page.getByRole("button", { name: "Save note" }).click();

  await expect(page).toHaveURL(/\/thoughts\/[0-9a-f-]{36}/);
  await expect(page.getByText("Note and original audio saved.")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("Launch plan");
  await expect(page.getByLabel("Content")).toHaveValue("Edited launch plan");
  const saved = page.getByTestId("saved-voice");
  await expect(saved.locator("audio")).toBeVisible();
  await expect(saved.getByText("Detected language: English")).toBeVisible();

  const [note] = await notes(request, session);
  const inbox = (await libraries(request, session)).find((item) => item.kind === "inbox");
  expect(note.library_id).toBe(inbox?.id);
  expect(note.document_id).toBeTruthy();
  expect(note.source_filename).toBe("voice-note.webm");
});

test("cancel discards a recording", async ({ page, request }) => {
  await signIn(page, await createUser(request));
  await openVoice(page);
  await page.getByRole("button", { name: "Start recording" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Start recording" })).toBeVisible();
  await expect(panel(page).locator("audio")).toHaveCount(0);
});

test("upload audio and save to an existing library", async ({ page, request }) => {
  const session = await createUser(request);
  await signIn(page, session);
  await openVoice(page);
  await upload(page);
  await expect(page.getByRole("heading", { name: "Audio is ready" })).toBeVisible();
  await page.getByLabel("Spoken language").selectOption("uz");
  await page.getByRole("button", { name: "Transcribe", exact: true }).click();
  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect(page.getByLabel("Note title")).toHaveValue("launch");
  await expect(page.getByText("Detected language: Uzbek")).toBeVisible();
  expect((await stubState(request)).lastLanguage).toBe("uz");

  await page.getByLabel("Save to").selectOption({ label: "Work" });
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page).toHaveURL(/\/thoughts\/[0-9a-f-]{36}/);

  const work = (await libraries(request, session)).find((item) => item.name === "Work");
  const [note] = await notes(request, session);
  expect(note.library_id).toBe(work?.id);
  expect(note.detected_language).toBe("uz");
  await page.goto(`/libraries/${work?.id}`);
  await expect(page.getByRole("heading", { name: "launch" })).toBeVisible();
});

test("save to a new library", async ({ page, request }) => {
  const session = await createUser(request);
  await signIn(page, session);
  await openVoice(page);
  await upload(page);
  await page.getByRole("button", { name: "Transcribe", exact: true }).click();
  await page.getByLabel("Save to").selectOption("new");
  await page.getByLabel("Library name").fill("Interviews");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page).toHaveURL(/\/thoughts\/[0-9a-f-]{36}/);
  const created = (await libraries(request, session)).find((item) => item.name === "Interviews");
  expect((await notes(request, session))[0].library_id).toBe(created?.id);
  await expect(page.getByLabel("Library").filter({ visible: true })).toHaveValue(created!.id);
});

test("retry a failed transcription", async ({ page, request }) => {
  await signIn(page, await createUser(request));
  await openVoice(page);
  await upload(page);
  await stub(request, "fail");
  await page.getByRole("button", { name: "Transcribe", exact: true }).click();
  await expect(alert(page)).toContainText("Transcription failed");
  await stub(request, "ok");
  await alert(page).getByRole("button", { name: "Retry" }).click();
  await expect(page.getByLabel("Transcript")).toHaveValue(TRANSCRIPT);
  expect((await stubState(request)).calls).toBe(2);

  await stub(request, "empty");
  await page.getByRole("button", { name: "Retry transcription" }).click();
  await expect(alert(page)).toContainText("No speech was found");
  await expect(page.getByLabel("Transcript")).toHaveValue(TRANSCRIPT);

  await stub(request, "limited");
  await alert(page).getByRole("button", { name: "Retry" }).click();
  await expect(alert(page)).toContainText("Too many transcription requests");
});

test("validation, network, save, and session errors", async ({ page, request }) => {
  const session = await createUser(request);
  await signIn(page, session);
  await openVoice(page);

  await upload(page, "notes.pdf", Buffer.from("%PDF"), "application/pdf");
  await expect(alert(page)).toContainText("This format is not supported");
  await upload(page, "empty.wav", Buffer.alloc(0));
  await expect(alert(page)).toContainText("This audio file is empty");

  await upload(page);
  await page.route("**/api/transcriptions", (route) => route.abort("internetdisconnected"), { times: 1 });
  await page.getByRole("button", { name: "Transcribe", exact: true }).click();
  await expect(alert(page)).toContainText("The connection was interrupted");
  await alert(page).getByRole("button", { name: "Retry" }).click();
  await expect(page.getByLabel("Transcript")).toHaveValue(TRANSCRIPT);

  await page.route(
    "**/api/thoughts/voice",
    (route) => route.fulfill({ status: 503, json: { detail: "down", code: "save_failed" } }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(alert(page)).toContainText("The note could not be saved");
  await expect(page.getByLabel("Transcript")).toHaveValue(TRANSCRIPT);

  await page.evaluate(() => {
    window.localStorage.setItem("leo.access", "expired");
    window.localStorage.setItem("leo.refresh", "expired");
  });
  await alert(page).getByRole("button", { name: "Retry" }).click();
  await expect(alert(page)).toContainText("Your session has expired");
  await expect(alert(page).getByRole("link", { name: "Sign in again" })).toBeVisible();

  await page.evaluate(({ access, refresh }) => {
    window.localStorage.setItem("leo.access", access);
    window.localStorage.setItem("leo.refresh", refresh);
  }, session);
  await alert(page).getByRole("button", { name: "Retry" }).click();
  await expect(page).toHaveURL(/\/thoughts\/[0-9a-f-]{36}/);
});

test("microphone and size errors can be retried", async ({ page, request }) => {
  await signIn(page, await createUser(request));
  await page.route("**/api/transcriptions/config", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), max_bytes: 10_000 } });
  });
  await page.addInitScript(() => {
    // Simulate a microphone that produces no audio data.
    const descriptor = Object.getOwnPropertyDescriptor(MediaRecorder.prototype, "ondataavailable")!;
    Object.defineProperty(MediaRecorder.prototype, "ondataavailable", {
      ...descriptor,
      set() {
        descriptor.set!.call(this, null);
      },
    });
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let attempt = 0;
    navigator.mediaDevices.getUserMedia = (constraints) => {
      attempt += 1;
      if (attempt === 1) return Promise.reject(new DOMException("denied", "NotAllowedError"));
      if (attempt === 2) return Promise.reject(new DOMException("missing", "NotFoundError"));
      return original(constraints);
    };
  });
  await openVoice(page);
  await upload(page);
  await expect(alert(page)).toContainText("This audio is too large");

  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(alert(page)).toContainText("Microphone access was denied");
  await alert(page).getByRole("button", { name: "Retry" }).click();
  await expect(alert(page)).toContainText("No microphone is available");
  await alert(page).getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("timer")).toHaveText("00:01");
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(alert(page)).toContainText("The recording is empty");
});

test("without storage only the text is saved", async ({ page, request }) => {
  const session = await createUser(request);
  await signIn(page, session);
  await page.route("**/api/transcriptions/config", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), audio_storage_enabled: false } });
  });
  await openVoice(page);
  await upload(page);
  await page.getByRole("button", { name: "Transcribe", exact: true }).click();
  await expect(page.getByText("Audio storage is unavailable")).toBeVisible();
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Note saved. The audio was not stored.")).toBeVisible();
  await expect(page.getByTestId("saved-voice")).toContainText("The original audio was not stored");
  expect((await notes(request, session))[0].document_id).toBeNull();
});

test("another user cannot see a voice note", async ({ page, request }) => {
  const owner = await createUser(request);
  const created = await request.post(`${apiURL}/api/thoughts/voice`, {
    headers: headers(owner),
    multipart: {
      title: "Private voice",
      content: "Only for me",
      file: { name: "private.wav", mimeType: "audio/wav", buffer: wav() },
    },
  });
  expect(created.status()).toBe(201);
  const note = await created.json();

  const other = await createUser(request);
  await signIn(page, other);
  await page.goto(`/thoughts/${note.id}`);
  await expect(page.getByText("Your ideas start here.")).toBeVisible();
  await expect(page.getByText("Private voice")).toHaveCount(0);
  const audio = await request.get(`${apiURL}/api/documents/${note.document_id}/file`, { headers: headers(other) });
  expect(audio.status()).toBe(404);
});

for (const [language, label, start] of [
  ["ru", "Голос в текст", "Начать запись"],
  ["uz", "Ovozdan matnga", "Yozishni boshlash"],
] as const) {
  test(`voice to text is localized in ${language}`, async ({ page, request }) => {
    await signIn(page, await createUser(request, language));
    await page.goto("/thoughts/new");
    await page.getByRole("button", { name: label }).click();
    await expect(page.getByRole("button", { name: start })).toBeVisible();
  });
}
