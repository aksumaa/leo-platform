// Test-only stand-in for an OpenAI-compatible speech-to-text provider and the Telegram Bot API.
import http from "node:http";

const port = Number(process.env.SPEECH_STUB_PORT ?? 8765);
let mode = "ok";
let calls = 0;
let lastLanguage = null;
const telegramMessages = [];

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

http
  .createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (req.url === "/health") return json(res, 200, { ok: true });
      if (req.url === "/control") {
        if (req.method === "POST") {
          const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
          mode = body.mode ?? "ok";
          if (body.reset) {
            calls = 0;
            lastLanguage = null;
          }
        }
        return json(res, 200, { mode, calls, lastLanguage });
      }
      if (req.method === "POST" && req.url === "/v1/audio/transcriptions") {
        calls += 1;
        const raw = Buffer.concat(chunks).toString("latin1");
        const match = raw.match(/name="languages\[\]"\r\n\r\n([a-z]+)/);
        lastLanguage = match ? match[1] : null;
        if (mode === "fail") return json(res, 500, { error: "stub failure" });
        if (mode === "empty") return json(res, 200, { text: "" });
        if (mode === "limited") return json(res, 429, { error: "stub limit" });
        if (raw.includes('name="language"')) return json(res, 400, { error: "use languages" });
        const languages = [{ code: lastLanguage ?? "en" }];
        return setTimeout(() => json(res, 200, { text: "Meeting notes for the launch plan", languages }), 300);
      }
      if (req.method === "POST" && req.url?.startsWith("/telegram/bot")) {
        const method = req.url.split("/").pop();
        const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
        if (method === "getMe") return json(res, 200, { ok: true, result: { username: "leo_e2e_bot" } });
        if (method === "sendMessage" || method === "editMessageText") telegramMessages.push(body);
        return json(res, 200, { ok: true, result: true });
      }
      if (req.url === "/telegram/messages") return json(res, 200, telegramMessages);
      return json(res, 404, { error: "not found" });
    });
  })
  .listen(port, "127.0.0.1");
