import type { IncomingMessage, ServerResponse } from "node:http";
import { sendJson } from "../server/gemini.mjs";

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "Method not allowed", code: "API_ERROR" });
    return;
  }
  sendJson(res, 200, { ok: true });
}
