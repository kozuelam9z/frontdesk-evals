import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { modelId, propose, transcribe, Input } from "./agent/openai";
const port = Number(process.env.PORT || 4173);
const page = readFileSync(new URL("./Frontdesk.html", import.meta.url));
const host = "127.0.0.1";
const allowed = new Set([host + ":" + port, "localhost:" + port]);
let inflight = 0;
export function server() {
  return createServer(async (req, res) => {
    const local = req.headers.host || "";
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    function send(code: number, data: unknown) {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    }
    if (!allowed.has(local) || req.headers["sec-fetch-site"] === "cross-site")
      return send(403, { error: "Loopback only" });
    if (req.method === "GET" && ["/", "/Frontdesk.html"].includes(req.url || "")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(page);
      return;
    }
    if (req.method === "GET" && req.url === "/api/config")
      return send(200, { enabled: !!process.env.OPENAI_API_KEY, model: modelId() });
    const audio = req.url === "/api/transcribe";
    if (req.method !== "POST" || (!audio && req.url !== "/api/plan"))
      return send(404, { error: "Unknown route" });
    if (req.headers.origin !== "http://" + local) return send(403, { error: "Same origin required" });
    if (!process.env.OPENAI_API_KEY) return send(503, { error: "No model key configured." });
    const type = (req.headers["content-type"] || "").split(";")[0];
    if (!(audio ? ["audio/webm", "audio/mp4", "audio/ogg"] : ["application/json"]).includes(type))
      return send(415, { error: "Unsupported media type" });
    if (inflight >= 2) return send(429, { error: "Finish the current turn first." });
    inflight++;
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const buf of req) {
        size += buf.length;
        if (size > (audio ? 2000000 : 8192)) return send(413, { error: "Please try a shorter turn." });
        chunks.push(buf);
      }
      const bytes = Buffer.concat(chunks);
      if (audio) return send(200, { text: await transcribe(bytes, type) });
      const parsed = Input.safeParse(JSON.parse(bytes.toString("utf8")));
      if (!parsed.success) return send(400, { error: "Invalid turn." });
      send(200, await propose(parsed.data));
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      if (error instanceof SyntaxError) return send(400, { error: "Invalid JSON." });
      send(502, {
        error: /^(Model request|Transcription failed|No valid proposal)/.test(msg)
          ? msg
          : "Could not process the turn. Try again or switch to the local planner.",
      });
    } finally {
      inflight--;
    }
  });
}
if (!process.env.FRONTDESK_TEST)
  server().listen(port, host, () =>
    console.log(
      `Frontdesk → http://${host}:${port}   •   ${process.env.OPENAI_API_KEY ? "OpenAI available" : "Local rules"}`
    )
  );
