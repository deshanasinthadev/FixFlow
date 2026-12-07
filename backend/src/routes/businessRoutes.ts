// Business function routes — the named workflows the UI invokes
// (callFunction("runAiDiagnosis", …) → POST /api/fn/runAiDiagnosis).
//
// Each case is one business operation; heavy lifting happens in the Python
// AI service (services/aiService) or in MySQL (database/).
import { Router } from "express";
import { bearer, requireAuth, sessionForToken, type AppSession } from "../authentication/authService.js";
import {
  runChat,
  runDiagnosis,
  confirmDiagnosis,
  diagnosisHistory,
  chatHistory,
  saveChatMessage,
} from "../services/aiService.js";

export const businessRouter = Router();

businessRouter.post("/api/fn/:name", requireAuth, async (req, res) => {
  const session = (await sessionForToken(bearer(req) ?? "")) as AppSession | null;
  const name = req.params.name;
  const body = req.body ?? {};
  try {
    switch (name) {
      case "runAiDiagnosis": {
        // Chat mode (prompt only) vs diagnosis mode (device + complaint).
        if (typeof body.prompt === "string" && !body.device) {
          res.json(await runChat(body));
          return;
        }
        const result = await runDiagnosis({
          device: body.device ?? { type: "unknown", brand: "unknown", model: "unknown" },
          complaint: String(body.complaint ?? ""),
          observations: body.observations,
          repairId: body.repairId,
          technicianId: session?.userId,
        });
        res.json(result);
        return;
      }
      case "runAiChat": {
        res.json(await runChat(body));
        return;
      }
      case "confirmAiDiagnosis": {
        res.json(await confirmDiagnosis({ diagnosisId: String(body.diagnosisId ?? ""), repairId: String(body.repairId ?? "") }));
        return;
      }
      case "getAiDiagnosisHistory": {
        res.json(await diagnosisHistory({ repairId: body.repairId }));
        return;
      }
      case "getAiChatHistory": {
        res.json(await chatHistory({ userId: body.userId ?? session?.userId, limit: body.limit }));
        return;
      }
      case "saveAiChatMessage": {
        res.json(
          await saveChatMessage({
            userId: body.userId ?? session?.userId,
            role: body.role ?? "user",
            content: String(body.content ?? ""),
          }),
        );
        return;
      }
      default:
        res.status(404).json({ ok: false, error: `Unknown function "${name}".` });
    }
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
