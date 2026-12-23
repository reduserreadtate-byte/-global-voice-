import type { IncomingMessage, ServerResponse } from "node:http";
import {
  allowApiRequest,
  analyzeHighAccuracyVideoServer,
  createRequestAbortController,
  readJsonBody,
  readOptionalString,
  retranslateVideoSegmentsServer,
  sendJson,
  sendRouteError,
  translateLiveVideoAudioServer,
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
    const targetLanguageLabel =
      readOptionalString(body.targetLanguageLabel, 80)?.trim() || "Arabic";
    const action =
      body.action === "high-accuracy"
        ? "high-accuracy"
        : body.action === "retranslate-segments"
        ? "retranslate-segments"
        : "live-batch";

    if (action === "retranslate-segments") {
      const segments = Array.isArray(body.segments) ? body.segments : [];
      if (segments.length === 0) {
        sendJson(res, 400, {
          error: "At least one speech segment is required for translation.",
          code: "API_ERROR",
        });
        return;
      }

      const result = await retranslateVideoSegmentsServer({
        segments,
        targetLanguageLabel,
        signal: controller.signal,
      });
      sendJson(res, 200, result);
      return;
    }

    const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64 : "";
    if (!audioBase64.trim()) {
      sendJson(res, 400, {
        error: "Video audio data is required.",
        code: "API_ERROR",
      });
      return;
    }

    const previousContext = readOptionalString(body.previousContext, 400);

    if (action === "high-accuracy") {
      const chunkOffsetSec =
        typeof body.chunkOffsetSec === "number" && Number.isFinite(body.chunkOffsetSec)
          ? body.chunkOffsetSec
          : 0;
      const chunkDurationSec =
        typeof body.chunkDurationSec === "number" && Number.isFinite(body.chunkDurationSec)
          ? body.chunkDurationSec
          : 0;

      const result = await analyzeHighAccuracyVideoServer({
        audioBase64,
        mimeType: readOptionalString(body.mimeType, 80),
        targetLanguageLabel,
        chunkOffsetSec,
        chunkDurationSec,
        previousContext,
        glossary: readOptionalString(body.glossary, 1500),
        signal: controller.signal,
      });
      sendJson(res, 200, result);
      return;
    }

    const batchStartSec =
      typeof body.batchStartSec === "number" && Number.isFinite(body.batchStartSec)
        ? Math.max(0, body.batchStartSec)
        : 0;
    const batchEndSec =
      typeof body.batchEndSec === "number" && Number.isFinite(body.batchEndSec)
        ? body.batchEndSec
        : batchStartSec + 4;
    const wavDurationSec =
      typeof body.wavDurationSec === "number" && Number.isFinite(body.wavDurationSec)
        ? body.wavDurationSec
        : undefined;

    const result = await translateLiveVideoAudioServer({
      audioBase64,
      mimeType: readOptionalString(body.mimeType, 80),
      targetLanguageLabel,
      batchStartSec,
      batchEndSec,
      wavDurationSec,
      previousContext,
      glossary: readOptionalString(body.glossary, 1500),
      signal: controller.signal,
    });
    sendJson(res, 200, result);
  } catch (err) {
    sendRouteError(res, err);
  }
}
