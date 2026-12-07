// AI routes — REST endpoints for the Python ML service.
//
// The UI normally calls these through POST /api/fn/runAiDiagnosis; the direct
// endpoints below expose the machine-learning predictions (fault class,
// cost estimate, time estimate) individually, e.g. for testing and demos.
import { Router } from "express";
import {
  runChat,
  runDiagnosis,
  confirmDiagnosis,
  diagnosisHistory,
  chatHistory,
  saveChatMessage,
  predictFault,
  predictCost,
  predictTime,
} from "../services/aiService.js";

export const aiRouter = Router();

/** POST /api/ai/diagnose — rule-based diagnosis + ML predictions. */
aiRouter.post("/api/ai/diagnose", async (req, res) => {
  try {
    res.json(await runDiagnosis(req.body ?? {}));
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** POST /api/ai/chat — conversational assistant reply. */
aiRouter.post("/api/ai/chat", async (req, res) => {
  try {
    res.json(await runChat(req.body ?? {}));
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** POST /api/ai/diagnosis/confirm — attach a diagnosis to a repair. */
aiRouter.post("/api/ai/diagnosis/confirm", async (req, res) => {
  try {
    res.json(await confirmDiagnosis({ diagnosisId: String(req.body?.diagnosisId ?? ""), repairId: String(req.body?.repairId ?? "") }));
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** GET /api/ai/diagnoses?repairId= — previous diagnoses. */
aiRouter.get("/api/ai/diagnoses", async (req, res) => {
  try {
    res.json(await diagnosisHistory({ repairId: req.query.repairId ? String(req.query.repairId) : undefined }));
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** GET /api/ai/chat-history — saved chat messages. */
aiRouter.get("/api/ai/chat-history", async (req, res) => {
  try {
    res.json(await chatHistory({ userId: req.query.userId ? String(req.query.userId) : undefined, limit: req.query.limit ? Number(req.query.limit) : undefined }));
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** POST /api/ai/chat-history — save one chat message. */
aiRouter.post("/api/ai/chat-history", async (req, res) => {
  try {
    res.json(await saveChatMessage({ userId: req.body?.userId, role: req.body?.role ?? "user", content: String(req.body?.content ?? "") }));
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** POST /api/ai/predict/fault — ML fault classification. */
aiRouter.post("/api/ai/predict/fault", async (req, res) => {
  try {
    res.json(await predictFault(req.body ?? {}));
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** POST /api/ai/predict/cost — ML repair cost estimation (LKR). */
aiRouter.post("/api/ai/predict/cost", async (req, res) => {
  try {
    res.json(await predictCost(req.body ?? {}));
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** POST /api/ai/predict/time — ML repair duration estimation (hours). */
aiRouter.post("/api/ai/predict/time", async (req, res) => {
  try {
    res.json(await predictTime(req.body ?? {}));
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
