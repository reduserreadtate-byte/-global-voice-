import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import {
  allowApiRequest,
  analyzeHighAccuracyVideoServer,
  createRequestAbortController,
  normalizeEmotionId,
  normalizeLanguageId,
  normalizePaceId,
  normalizePolishGoal,
  normalizeTranscribeMode,
  polishScriptServer,
  previewVoiceServer,
  readOptionalString,
  retranslateVideoSegmentsServer,
  sendRouteError,
  synthesizeSpeechServer,
  transcribeMediaServer,
  translateLiveVideoAudioServer,
  translateTextServer,
} from "./server/gemini.mjs";

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  // Runs before body parsing so refused requests cost almost nothing
  app.use("/api/gemini", (req: Request, res: Response, next: NextFunction) => {
    if (allowApiRequest(req, res)) next();
  });
  app.use(express.json({ limit: "12mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post("/api/gemini/translate", async (req: Request, res: Response) => {
    const controller = createRequestAbortController(res);
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const text = typeof body.text === "string" ? body.text : "";
      if (!text.trim()) {
        res.status(400).json({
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

      res.json(result);
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  app.post("/api/gemini/polish", async (req: Request, res: Response) => {
    const controller = createRequestAbortController(res);
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const text = typeof body.text === "string" ? body.text : "";
      if (!text.trim()) {
        res.status(400).json({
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

      res.json(result);
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  app.post("/api/gemini/preview", async (req: Request, res: Response) => {
    const controller = createRequestAbortController(res);
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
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

      res.json(result);
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  app.post("/api/gemini/synthesize", async (req: Request, res: Response) => {
    const controller = createRequestAbortController(res);
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const text = typeof body.text === "string" ? body.text : "";
      if (!text.trim()) {
        res.status(400).json({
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

      res.json(result);
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  app.post("/api/gemini/transcribe", async (req: Request, res: Response) => {
    const controller = createRequestAbortController(res);
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64 : "";
      if (!audioBase64.trim()) {
        res.status(400).json({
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

      res.json(result);
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  app.post("/api/gemini/video-live-translate", async (req: Request, res: Response) => {
    const controller = createRequestAbortController(res);
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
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
          res.status(400).json({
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
        res.json(result);
        return;
      }

      const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64 : "";
      if (!audioBase64.trim()) {
        res.status(400).json({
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
        res.json(result);
        return;
      }

      const batchStartSec =
        typeof body.batchStartSec === "number" && Number.isFinite(body.batchStartSec)
          ? body.batchStartSec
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
      res.json(result);
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  app.all("/api/*", (_req: Request, res: Response) => {
    res.status(404).json({ error: "API route not found.", code: "API_ERROR" });
  });

  // Always return JSON (never Express default HTML) for /api/* middleware/parser errors
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith("/api/") || req.originalUrl.startsWith("/api/")) {
      const e = err as {
        status?: number;
        statusCode?: number;
        type?: string;
        message?: string;
      };
      const rawStatus =
        e?.type === "entity.too.large"
          ? 413
          : e?.statusCode || e?.status || 400;
      const safeStatus =
        rawStatus === 403
          ? 400
          : rawStatus >= 502 && rawStatus <= 504
          ? 500
          : rawStatus;
      const message =
        e?.type === "entity.too.large"
          ? "Request payload exceeds the maximum allowed size."
          : e?.message || "Invalid request payload.";
      res.status(safeStatus).json({
        error: message,
        code: "API_ERROR",
        ...(safeStatus !== rawStatus ? { upstreamStatus: rawStatus } : {}),
      });
      return;
    }
    next(err);
  });

  const distPath = path.resolve(process.cwd(), "dist");
  const distIndexPath = path.join(distPath, "index.html");
  if (process.env.NODE_ENV !== "production" || !fs.existsSync(distIndexPath)) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(distIndexPath);
    });
  }

  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = 300_000;
}

startServer();
