import type { IncomingMessage, ServerResponse } from "node:http";
import {
  allowApiRequest,
  createRequestAbortController,
  normalizeLanguageId,
  normalizeTranscribeMode,
  readJsonBody,
  readOptionalString,
  sendJson,
  sendRouteError,
  transcribeMediaServer,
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
    const body = await readJsonBody(req, 10 * 1024 * 1024);
    const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64 : "";
    if (!audioBase64.trim()) {
      sendJson(res, 400, {
        error: "Media audio data is required for transcription.",
        code: "API_ERROR",
      });
      return;
    }

    const rawLang = typeof body.languageHint === "string" ? body.languageHint : "auto";
    const languageHint = rawLang === "auto" ? "auto" : normalizeLanguageId(rawLang);
    const chunkOffsetSec =
      typeof body.chunkOffsetSec === "number" && Number.isFinite(body.chunkOffsetSec)
        ? body.chunkOffsetSec
        : 0;
    const chunkDurationSec =
      typeof body.chunkDurationSec === "number" && Number.isFinite(body.chunkDurationSec)
        ? body.chunkDurationSec
        : 0;

    const result = await transcribeMediaServer({
      audioBase64,
      mimeType: readOptionalString(body.mimeType, 80),
      languageHint,
      mode: normalizeTranscribeMode(body.mode),
      chunkOffsetSec,
      chunkDurationSec,
      previousContext: readOptionalString(body.previousContext, 400),
      customTerms: readOptionalString(body.customTerms, 500),
      signal: controller.signal,
    });

    sendJson(res, 200, result);
  } catch (err) {
    sendRouteError(res, err);
  }
}
