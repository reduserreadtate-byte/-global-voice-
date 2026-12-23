import type { IncomingMessage, ServerResponse } from "node:http";
import {
  allowApiRequest,
  createRequestAbortController,
  normalizeEmotionId,
  normalizeLanguageId,
  normalizePaceId,
  previewVoiceServer,
  readJsonBody,
  readOptionalString,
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
    const voiceName = typeof body.voiceName === "string" ? body.voiceName : "Kore";

    const result = await previewVoiceServer({
      language: normalizeLanguageId(body.language),
      voiceName,
      voicePersonaHint: readOptionalString(body.voicePersonaHint, 1500),
      emotion: normalizeEmotionId(body.emotion),
      pace: normalizePaceId(body.pace),
      customStyle: readOptionalString(body.customStyle, 500),
      isCustomVoice: body.isCustomVoice === true,
      signal: controller.signal,
    });

    sendJson(res, 200, result);
  } catch (err) {
    sendRouteError(res, err);
  }
}
