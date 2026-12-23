import type { IncomingMessage, ServerResponse } from "node:http";
import {
  allowApiRequest,
  createRequestAbortController,
  normalizeEmotionId,
  normalizeLanguageId,
  normalizePolishGoal,
  polishScriptServer,
  readJsonBody,
  sendJson,
  sendRouteError,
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
        error: "Please enter script text first.",
        code: "API_ERROR",
      });
      return;
    }

    const result = await polishScriptServer({
      text,
      language: normalizeLanguageId(body.language),
      emotion: normalizeEmotionId(body.emotion),
      goal: normalizePolishGoal(body.goal),
      signal: controller.signal,
    });

    sendJson(res, 200, result);
  } catch (err) {
    sendRouteError(res, err);
  }
}
