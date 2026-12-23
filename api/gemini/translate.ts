import type { IncomingMessage, ServerResponse } from "node:http";
import {
  allowApiRequest,
  createRequestAbortController,
  normalizeLanguageId,
  readJsonBody,
  sendJson,
  sendRouteError,
  translateTextServer,
} from "../../server/gemini.mjs";

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed", code: "API_ERROR" });
    return;
  }

  if (!allowApiRequest(req, res)) return;

  const controller = createRequestAbortController(res);
  try {
    const body = await readJsonBody(req);
    const text = typeof body.text === "string" ? body.text : "";
    if (!text.trim()) {
      sendJson(res, 400, {
        error: "Please enter text to translate.",
        code: "API_ERROR",
      });
      return;
    }

    const result = await translateTextServer({
      text,
      targetLanguage: normalizeLanguageId(body.targetLanguage),
      signal: controller.signal,
    });

    sendJson(res, 200, result);
  } catch (err) {
    sendRouteError(res, err);
  }
}
