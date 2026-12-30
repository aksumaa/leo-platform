// Test-only SMTP server with STARTTLS. Captured mail is served over HTTP.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import tls from "node:tls";

const smtpPort = Number(process.env.SMTP_STUB_PORT ?? 8766);
const httpPort = Number(process.env.SMTP_STUB_HTTP_PORT ?? 8767);
const certFile = process.env.SMTP_STUB_CERT ?? "/tmp/leo-e2e-smtp.pem";
const keyFile = `${certFile}.key`;

execFileSync(
  "openssl",
  ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=localhost",
    "-addext", "subjectAltName=DNS:localhost", "-addext", "basicConstraints=critical,CA:TRUE", "-addext", "keyUsage=critical,digitalSignature,keyCertSign",
    "-keyout", keyFile, "-out", certFile],
  { stdio: "ignore" },
);
const context = tls.createSecureContext({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) });
const mail = [];

function decode(raw) {
  const split = raw.indexOf("\r\n\r\n");
  const head = raw.slice(0, split);
  let body = raw.slice(split + 4);
  const part = body.split(/\r\n--/)[0];
  const encoding = (part.match(/Content-Transfer-Encoding: (\S+)/i) ?? head.match(/Content-Transfer-Encoding: (\S+)/i))?.[1];
  if (part.includes("\r\n\r\n")) body = part.slice(part.indexOf("\r\n\r\n") + 4);
  else body = part;
  if (encoding === "base64") return Buffer.from(body, "base64").toString();
  if (encoding === "quoted-printable") {
    const bytes = body.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    return Buffer.from(bytes, "latin1").toString();
  }
  return body;
}

function session(socket, secure) {
  let buffer = "";
  let to = "";
  let data = null;
  const reply = (line) => socket.write(`${line}\r\n`);
  const onData = (chunk) => {
    buffer += chunk.toString("latin1");
    let end;
    while ((end = buffer.indexOf("\r\n")) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (data) {
        if (line !== ".") {
          data.push(line.replace(/^\.\./, "."));
          continue;
        }
        mail.push({ to, secure, text: decode(data.join("\r\n")) });
        data = null;
        reply("250 OK");
        continue;
      }
      const command = line.split(/[ :]/)[0].toUpperCase();
      if (command === "EHLO") reply(secure ? "250-stub\r\n250 AUTH PLAIN" : "250-stub\r\n250 STARTTLS");
      else if (command === "STARTTLS") {
        reply("220 Ready");
        socket.off("data", onData);
        session(new tls.TLSSocket(socket, { isServer: true, secureContext: context }), true);
        return;
      } else if (command === "AUTH") reply("235 OK");
      else if (command === "MAIL") reply(secure ? "250 OK" : "530 STARTTLS required");
      else if (command === "RCPT") {
        to = line.match(/<(.+)>/)?.[1] ?? "";
        reply("250 OK");
      } else if (command === "DATA") {
        data = [];
        reply("354 Go");
      } else if (command === "QUIT") socket.end("221 Bye\r\n");
      else reply("250 OK");
    }
  };
  socket.on("data", onData);
  socket.on("error", () => {});
}

net
  .createServer((socket) => {
    socket.write("220 stub\r\n");
    session(socket, false);
  })
  .listen(smtpPort, "127.0.0.1");

http
  .createServer((req, res) => {
    const to = new URL(req.url, "http://stub").searchParams.get("to");
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(to ? mail.filter((item) => item.to === to) : { ok: true }));
  })
  .listen(httpPort, "127.0.0.1");
