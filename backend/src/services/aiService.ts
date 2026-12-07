import crypto from "node:crypto";
import { config } from "../config/appConfig.js";
import { q } from "../database/connection.js";

/**
 * Client for the Python AI service (ai-service/app.py) plus MySQL persistence
 * for AI diagnosis history and assistant chat history.
 */

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export interface DiagnosisResult {
  causes: { rank: number; title: string; detail: string; likelihood: "high" | "medium" | "low" }[];
  inspectionSteps: string[];
  safetyWarnings: string[];
  suggestedParts: string[];
  confidence: number;
  disclaimer: string;
}

async function callAi(path: string, body: object): Promise<any> {
  const response = await fetch(`${config.aiUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`AI service returned ${response.status}`);
  return response.json();
}

export async function aiHealth(): Promise<{ ok: boolean; detail?: string }> {
  try {
    const response = await fetch(`${config.aiUrl}/health`, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) return { ok: false, detail: `HTTP ${response.status}` };
    return { ok: true };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

/** runAiDiagnosis in "chat" mode (AI Assistant page). */
export async function runChat(payload: { prompt: string; device?: object; complaint?: string }): Promise<{ ok: true; response: string } | { ok: false; error: string }> {
  try {
    const result = await callAi("/chat", payload);
    return { ok: true, response: String(result.response ?? "") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "AI service unavailable" };
  }
}

/** runAiDiagnosis in "diagnosis" mode (AI Diagnosis page) — persists history. */
export async function runDiagnosis(payload: {
  device: { type: string; brand: string; model: string; serial?: string };
  complaint: string;
  observations?: string;
  repairId?: string;
  technicianId?: string;
}): Promise<
  { ok: true; diagnosis: DiagnosisResult; diagnosisId: string; model: string; provider: string } | { ok: false; error: string }
> {
  try {
    const result = await callAi("/diagnose", payload);
    const diagnosis = result.diagnosis as DiagnosisResult;
    const id = uid("ai-dia");
    const record = {
      id,
      repairId: payload.repairId,
      device: payload.device,
      complaint: payload.complaint,
      observations: payload.observations,
      result: diagnosis,
      model: result.model ?? "fixflow-local-rules-v1",
      provider: result.provider ?? "FixFlow Local AI",
      technicianId: payload.technicianId,
      addedToNotes: false,
      createdAt: new Date().toISOString(),
    };
    await q(
      "INSERT INTO ai_diagnoses (id, branch_id, created_at, data, repair_id) VALUES (?, ?, ?, ?, ?)",
      [id, null, record.createdAt, JSON.stringify(record), payload.repairId ?? null],
    );
    return { ok: true, diagnosis, diagnosisId: id, model: record.model, provider: record.provider };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "AI service unavailable" };
  }
}

export async function confirmDiagnosis(payload: { diagnosisId: string; repairId: string }): Promise<{ ok: boolean; error?: string }> {
  const rows = await q("SELECT id, data FROM ai_diagnoses WHERE id = ?", [payload.diagnosisId]);
  if (rows.length === 0) return { ok: false, error: "Diagnosis not found." };
  const record = JSON.parse(rows[0].data);
  record.addedToNotes = true;
  record.repairId = payload.repairId;
  await q("UPDATE ai_diagnoses SET data = ?, repair_id = ? WHERE id = ?", [
    JSON.stringify(record),
    payload.repairId,
    payload.diagnosisId,
  ]);
  return { ok: true };
}

export async function diagnosisHistory(payload: { repairId?: string }): Promise<{ ok: true; diagnoses: any[] }> {
  const rows = payload.repairId
    ? await q("SELECT data FROM ai_diagnoses WHERE repair_id = ? ORDER BY created_at DESC, id DESC", [payload.repairId])
    : await q("SELECT data FROM ai_diagnoses ORDER BY created_at DESC, id DESC");
  return { ok: true, diagnoses: rows.map((row) => JSON.parse(row.data)) };
}

export async function chatHistory(payload: { userId?: string; limit?: number }): Promise<{ ok: true; messages: any[] }> {
  const limit = Math.min(Number(payload.limit ?? 200), 500);
  const rows = payload.userId
    ? await q("SELECT data FROM ai_chat_messages WHERE user_id = ? ORDER BY created_at, id LIMIT ?", [payload.userId, limit])
    : await q("SELECT data FROM ai_chat_messages ORDER BY created_at, id LIMIT ?", [limit]);
  return { ok: true, messages: rows.map((row) => JSON.parse(row.data)) };
}

export async function saveChatMessage(payload: {
  userId?: string;
  role: "user" | "assistant" | "system";
  content: string;
}): Promise<{ ok: true; id: string }> {
  const id = uid("chat");
  const record = { id, role: payload.role, content: payload.content, timestamp: new Date().toISOString() };
  await q("INSERT INTO ai_chat_messages (id, branch_id, created_at, data, user_id) VALUES (?, ?, ?, ?, ?)", [
    id,
    null,
    record.timestamp,
    JSON.stringify(record),
    payload.userId ?? null,
  ]);
  return { ok: true, id };
}

// ---------------------------------------------------------------------------
// Machine-learning predictions (Python ML service — see ai/ folder)
// ---------------------------------------------------------------------------

/** Fault classification: device details + symptom → most likely fault category. */
export async function predictFault(payload: {
  deviceType: string;
  brandTier?: string;
  deviceAgeYears?: number;
  symptom: string;
  usageHoursDaily?: number;
}): Promise<any> {
  return postJson("/predict/fault", payload);
}

/** Repair cost estimation (LKR) from device + fault details. */
export async function predictCost(payload: {
  deviceType: string;
  faultCategory: string;
  brandTier?: string;
  deviceAgeYears?: number;
  partsQuality?: string;
}): Promise<any> {
  return postJson("/predict/cost", payload);
}

/** Repair time estimation (hours) from device + fault + workload. */
export async function predictTime(payload: {
  deviceType: string;
  faultCategory: string;
  workload?: number;
  technicianSkill?: string;
}): Promise<any> {
  return postJson("/predict/time", payload);
}

async function postJson(path: string, body: object): Promise<any> {
  try {
    const response = await fetch(`${config.aiUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return await response.json();
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
