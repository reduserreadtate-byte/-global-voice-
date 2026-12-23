import type { IncomingMessage, ServerResponse } from "node:http";
import {
  allowApiRequest,
  createRequestAbortController,
  normalizeEmotionId,
  normalizeLanguageId,
  normalizePaceId,
  readJsonBody,
  readOptionalString,
  sendJson,
  sendRouteError,
  synthesizeSpeechServer,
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
        error: "Text is required to generate speech.",
        code: "API_ERROR",
      });
      return;
    }

    const mode = body.mode === "dialogue" ? "dialogue" : "single";
    const voiceName = typeof body.voiceName === "string" ? body.voiceName : "Kore";

    const result = await synthesizeSpeechServer({
      text,
      language: normalizeLanguageId(body.language),
      voiceName,
      voicePersonaHint: readOptionalString(body.voicePersonaHint, 1500),
      emotion: normalizeEmotionId(body.emotion),
      pace: normalizePaceId(body.pace),
      style: readOptionalString(body.style, 500),
      mode,
      isCustomVoice: body.isCustomVoice === true,
      speaker1Name: readOptionalString(body.speaker1Name, 60),
      speaker2Name: readOptionalString(body.speaker2Name, 60),
      speaker2VoiceName: readOptionalString(body.speaker2VoiceName, 40),
      speaker2VoicePersonaHint: readOptionalString(body.speaker2VoicePersonaHint, 1500),
      speaker2Text: readOptionalString(body.speaker2Text, 4500),
      signal: controller.signal,
    });

    sendJson(res, 200, result);
  } catch (err) {
    sendRouteError(res, err);
  }
}
