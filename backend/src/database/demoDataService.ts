import bcrypt from "bcryptjs";
// Shared demo dataset — single source of truth for demo record IDs and shapes.
// (This file is generated data, not a database: the seeder below writes it to MySQL.)
// Demo logins (password for all: Demo@123):
//   admin@fixflow.com | manager@fixflow.com | manager2@fixflow.com
//   technician@fixflow.com | technician2@fixflow.com | technician3@fixflow.com
//   cashier@fixflow.com | customer1@fixflow.com .. customer12@fixflow.com
import { createSeedDatabase, DEMO_PASSWORD } from "../../../database/demo-data/seedDemoData.js";
import { COLLECTION_TABLES } from "./schema.js";
import { getPool, q } from "./connection.js";
import { upsertMeta, tableCounts, type AppDatabase, type Row } from "./stateSyncService.js";

export const SEED_VERSION = 3;

const nowIso = () => new Date().toISOString();

function at(daysOffset: number, hour = 10, minute = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + daysOffset);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

/**
 * Demo records for the modules the original dataset left empty, so every
 * module has rows after seeding: purchases, goods receipts, returns/refunds,
 * stock reservations, AI diagnoses, attachments and audit logs. IDs are
 * deterministic, so re-running the seeder is a no-op for these rows.
 */
function extensionRecords(): Partial<AppDatabase> {
  return {
    stockReservations: [
      {
        id: "rsr-0001",
        productId: "prd-0008",
        branchId: "br-colombo",
        quantity: 1,
        reference: { type: "repair", id: "rep-0002" },
        status: "held",
        createdAt: at(0, 9, 15),
      },
      {
        id: "rsr-0002",
        productId: "prd-0010",
        branchId: "br-colombo",
        quantity: 1,
        reference: { type: "repair", id: "rep-0005" },
        status: "consumed",
        createdAt: at(-2, 11),
      },
    ],
    purchaseOrders: [
      {
        id: "po-0001",
        number: "PO-2026-0101",
        supplierId: "sup-metro",
        supplierName: "Metro Tech Distributors",
        branchId: "br-colombo",
        items: [
          { id: "poi-0001", productId: "prd-0001", name: "65W Laptop Charger", quantityOrdered: 10, quantityReceived: 10, unitCostCents: 420000, lineTotalCents: 4200000 },
          { id: "poi-0002", productId: "prd-0003", name: "USB-C Fast Cable", quantityOrdered: 20, quantityReceived: 20, unitCostCents: 90000, lineTotalCents: 1800000 },
        ],
        subtotalCents: 6000000,
        status: "received",
        supplierInvoiceNo: "MT-2026-0442",
        expectedAt: at(-6).slice(0, 10),
        createdByUserId: "usr-manager",
        createdAt: at(-12),
        receivedAt: at(-6, 11, 30),
      },
      {
        id: "po-0002",
        number: "PO-2026-0102",
        supplierId: "sup-island",
        supplierName: "Island Components (Pvt) Ltd",
        branchId: "br-colombo",
        items: [
          { id: "poi-0003", productId: "prd-0008", name: "iPhone 13 Display", quantityOrdered: 4, quantityReceived: 2, unitCostCents: 2950000, lineTotalCents: 11800000 },
          { id: "poi-0004", productId: "prd-0009", name: "Samsung S23 Display", quantityOrdered: 4, quantityReceived: 2, unitCostCents: 2640000, lineTotalCents: 10560000 },
        ],
        subtotalCents: 22360000,
        status: "partial",
        supplierInvoiceNo: "IC-88213",
        expectedAt: at(3).slice(0, 10),
        createdByUserId: "usr-manager",
        createdAt: at(-4),
      },
      {
        id: "po-0003",
        number: "PO-2026-0103",
        supplierId: "sup-celtron",
        supplierName: "Celtron Lanka",
        branchId: "br-kandy",
        items: [
          { id: "poi-0005", productId: "prd-0005", name: "DDR4 8GB RAM Module", quantityOrdered: 6, quantityReceived: 0, unitCostCents: 710000, lineTotalCents: 4260000 },
          { id: "poi-0006", productId: "prd-0011", name: "Cooling Fan (Universal)", quantityOrdered: 8, quantityReceived: 0, unitCostCents: 260000, lineTotalCents: 2080000 },
        ],
        subtotalCents: 6340000,
        status: "sent",
        expectedAt: at(5).slice(0, 10),
        createdByUserId: "usr-manager-kandy",
        createdAt: at(-1),
      },
    ],
    goodsReceipts: [
      {
        id: "gr-0001",
        purchaseOrderId: "po-0001",
        branchId: "br-colombo",
        lines: [
          { productId: "prd-0001", quantity: 10 },
          { productId: "prd-0003", quantity: 20 },
        ],
        receivedByUserId: "usr-manager",
        receivedAt: at(-6, 11, 30),
      },
      {
        id: "gr-0002",
        purchaseOrderId: "po-0002",
        branchId: "br-colombo",
        lines: [
          { productId: "prd-0008", quantity: 2 },
          { productId: "prd-0009", quantity: 2 },
        ],
        receivedByUserId: "usr-manager",
        receivedAt: at(-1, 15),
      },
    ],
    refunds: [
      {
        id: "rfd-0001",
        number: "RFD-2026-0001",
        saleId: "sal-0003",
        customerId: "cus-0006",
        branchId: "br-colombo",
        amountCents: 260000,
        reason: "Sleeve returned unused within seven days — change of mind.",
        method: "cash",
        status: "processed",
        items: [{ productId: "prd-0015", quantity: 1, restock: true }],
        requestedByUserId: "usr-cashier",
        approvedByUserId: "usr-manager",
        createdAt: at(-1, 14),
        processedAt: at(-1, 14, 25),
      },
      {
        id: "rfd-0002",
        number: "RFD-2026-0002",
        invoiceId: "inv-0005",
        customerId: "cus-0001",
        branchId: "br-colombo",
        amountCents: 920000,
        reason: "RAM module faulty — memtest errors on two machines.",
        method: "card",
        status: "requested",
        items: [{ productId: "prd-0005", quantity: 1, restock: true }],
        requestedByUserId: "usr-cashier",
        createdAt: at(0, 10, 40),
      },
    ],
    diagnoses: [
      {
        id: "dia-0001",
        repairId: "rep-0001",
        source: "ai",
        model: "fixflow-local-rules-v1",
        causes: [
          { rank: 1, title: "Failing battery cells", detail: "Charge cycles exceeded design life; voltage sag under load.", likelihood: "high" },
          { rank: 2, title: "DC-in board wear", detail: "Intermittent charging can mimic battery faults.", likelihood: "medium" },
        ],
        inspectionSteps: [
          "Run a full charge/discharge cycle and log capacity.",
          "Measure DC-in voltage under load.",
          "Inspect battery swelling and connector seating.",
        ],
        safetyWarnings: ["Do not puncture or bend a swollen battery.", "Disconnect the battery before probing the board."],
        suggestedParts: ["Laptop Battery 45Wh"],
        confidence: 0.82,
        technicianConfirmed: true,
        createdByUserId: "usr-tech1",
        createdAt: at(-3, 11, 20),
      },
      {
        id: "dia-0002",
        repairId: "rep-0002",
        source: "ai",
        model: "fixflow-local-rules-v1",
        causes: [
          { rank: 1, title: "Cracked OLED panel", detail: "Impact damage consistent with reported drop; bleeding visible at corners.", likelihood: "high" },
          { rank: 2, title: "Digitizer fault", detail: "Touch dead zones may need a separate digitizer swap.", likelihood: "low" },
        ],
        inspectionSteps: ["Power on and check for image bleed.", "Run touch grid test.", "Check frame alignment before quoting."],
        safetyWarnings: ["Power down and disconnect the battery before opening the device."],
        suggestedParts: ["iPhone 13 Display"],
        confidence: 0.91,
        technicianConfirmed: false,
        createdByUserId: "usr-tech1",
        createdAt: at(-1, 16, 5),
      },
    ],
    attachments: [
      {
        id: "att-0001",
        repairId: "rep-0001",
        url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='320' height='200'><rect width='320' height='200' fill='%23e2e8f0'/><text x='160' y='105' text-anchor='middle' fill='%2364748b' font-family='sans-serif' font-size='14'>Intake photo — Latitude 5420</text></svg>",
        name: "intake-latitude-5420.jpg",
        kind: "intake",
        uploadedByUserId: "usr-tech1",
        uploadedAt: at(-3, 10, 5),
      },
      {
        id: "att-0002",
        repairId: "rep-0002",
        url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='320' height='200'><rect width='320' height='200' fill='%23ede9fe'/><text x='160' y='105' text-anchor='middle' fill='%237c3aed' font-family='sans-serif' font-size='14'>Signed estimate — iPhone 13</text></svg>",
        name: "signed-estimate-iphone13.pdf",
        kind: "document",
        uploadedByUserId: "usr-manager",
        uploadedAt: at(-1, 12, 30),
      },
    ],
    auditLogs: [
      { id: "aud-0001", action: "auth.login", actorUserId: "usr-admin", actorName: "Admin Perera", actorRole: "admin", entityType: "session", entityId: "ses-0001", branchId: "br-colombo", summary: "Signed in from the demo workstation.", createdAt: at(0, 8, 5) },
      { id: "aud-0002", action: "repair.create", actorUserId: "usr-manager", actorName: "Kaveesha Gehan", actorRole: "manager", entityType: "repair", entityId: "rep-0001", branchId: "br-colombo", summary: "Created repair FX-2026-000118 for Nimal Perera.", createdAt: at(-3, 10) },
      { id: "aud-0003", action: "repair.status_change", actorUserId: "usr-tech1", actorName: "John Silva", actorRole: "technician", entityType: "repair", entityId: "rep-0001", branchId: "br-colombo", summary: "Status changed to in_progress.", changedFields: ["status"], createdAt: at(-2, 9, 30) },
      { id: "aud-0004", action: "estimate.approve", actorUserId: "usr-cus-0001", actorName: "Nimal Perera", actorRole: "customer", entityType: "estimate", entityId: "est-0001", branchId: "br-colombo", summary: "Customer approved estimate EST-2026-000121.", createdAt: at(-2, 12) },
      { id: "aud-0005", action: "invoice.create", actorUserId: "usr-cashier", actorName: "Dinithi Perera", actorRole: "cashier", entityType: "invoice", entityId: "inv-0001", branchId: "br-colombo", summary: "Issued invoice INV-2026-1021 for POS-2026-8801.", createdAt: at(0, 10, 12) },
      { id: "aud-0006", action: "payment.record", actorUserId: "usr-cashier", actorName: "Dinithi Perera", actorRole: "cashier", entityType: "payment", entityId: "pay-0001", branchId: "br-colombo", summary: "Recorded cash payment of Rs. 8,350.00.", createdAt: at(0, 10, 13) },
      { id: "aud-0007", action: "purchase.receive", actorUserId: "usr-manager", actorName: "Kaveesha Gehan", actorRole: "manager", entityType: "purchaseOrder", entityId: "po-0001", branchId: "br-colombo", summary: "Received PO-2026-0101 in full (30 units).", createdAt: at(-6, 11, 30) },
      { id: "aud-0008", action: "stock.adjust", actorUserId: "usr-manager", actorName: "Kaveesha Gehan", actorRole: "manager", entityType: "stockMovement", entityId: "mov-0001", branchId: "br-colombo", summary: "Opening stock count recorded for 16 products.", createdAt: at(0, 8) },
    ],
  };
}

/** AI module persistence (own tables, not part of the synced app state). */
function aiSeedRows(): { diagnoses: Row[]; chats: Row[] } {
  const disclaimer = "Advisory output from the FixFlow local diagnostic engine. Inspect the device before quoting.";
  return {
    diagnoses: [
      {
        id: "ai-dia-0001",
        repairId: "rep-0001",
        created_at: at(-3, 11, 15),
        data: {
          id: "ai-dia-0001",
          repairId: "rep-0001",
          device: { type: "laptop", brand: "Dell", model: "Latitude 5420", serial: "DL5420-78X2" },
          complaint: "Battery drains in under an hour and the laptop shuts down suddenly.",
          observations: "Battery health at 61%, slight swelling.",
          result: {
            causes: [
              { rank: 1, title: "Battery end of life", detail: "Capacity below 70% with voltage sag under load.", likelihood: "high" },
              { rank: 2, title: "DC-in board wear", detail: "Worn jack can mimic battery failure.", likelihood: "low" },
            ],
            inspectionSteps: ["Run a full charge cycle test.", "Measure charging current.", "Inspect the battery pack for swelling."],
            safetyWarnings: ["Do not use a swollen battery.", "Disconnect AC power before opening the chassis."],
            suggestedParts: ["Laptop Battery 45Wh"],
            confidence: 0.84,
            disclaimer,
          },
          model: "fixflow-local-rules-v1",
          provider: "FixFlow Local AI",
          technicianId: "usr-tech1",
          addedToNotes: true,
          createdAt: at(-3, 11, 15),
        },
      },
      {
        id: "ai-dia-0002",
        repairId: "rep-0002",
        created_at: at(-1, 16),
        data: {
          id: "ai-dia-0002",
          repairId: "rep-0002",
          device: { type: "mobile", brand: "Apple", model: "iPhone 13", serial: "IP13-DX9K2L" },
          complaint: "Dropped the phone — screen has a black bleed and touch is dead on the left side.",
          result: {
            causes: [
              { rank: 1, title: "Cracked OLED panel", detail: "Impact damage with corner bleed.", likelihood: "high" },
              { rank: 2, title: "Digitizer damage", detail: "Dead touch zones usually need a full assembly.", likelihood: "medium" },
            ],
            inspectionSteps: ["Check for image bleed under a white screen.", "Run the touch grid test.", "Verify True Tone before quoting."],
            safetyWarnings: ["Power the device off before opening."],
            suggestedParts: ["iPhone 13 Display"],
            confidence: 0.9,
            disclaimer,
          },
          model: "fixflow-local-rules-v1",
          provider: "FixFlow Local AI",
          technicianId: "usr-tech1",
          addedToNotes: false,
          createdAt: at(-1, 16),
        },
      },
      {
        id: "ai-dia-0003",
        created_at: at(0, 9, 45),
        data: {
          id: "ai-dia-0003",
          device: { type: "printer", brand: "Canon", model: "PIXMA G3010", serial: "CNG3-5512A" },
          complaint: "Printer shows error 5B00 and refuses to print.",
          result: {
            causes: [
              { rank: 1, title: "Ink absorber full", detail: "Error 5B00 is the waste-ink counter overflow.", likelihood: "high" },
              { rank: 2, title: "Firmware lockout", detail: "Rare secondary cause after repeated resets.", likelihood: "low" },
            ],
            inspectionSteps: ["Confirm the 5B00 code.", "Inspect the absorber pad.", "Reset the counter after service."],
            safetyWarnings: ["Wear gloves — waste ink stains and is an irritant."],
            suggestedParts: ["Full Service & Cleaning"],
            confidence: 0.77,
            disclaimer,
          },
          model: "fixflow-local-rules-v1",
          provider: "FixFlow Local AI",
          technicianId: "usr-tech2",
          addedToNotes: false,
          createdAt: at(0, 9, 45),
        },
      },
    ],
    chats: [
      { id: "chat-0001", user_id: "usr-tech1", created_at: at(-1, 17, 2), data: { id: "chat-0001", role: "user", content: "What should I check first on a laptop that shuts down under load?", timestamp: at(-1, 17, 2) } },
      { id: "chat-0002", user_id: "usr-tech1", created_at: at(-1, 17, 2), data: { id: "chat-0002", role: "assistant", content: "Start with thermals and power: check CPU temperatures under load, then measure the charger output and battery health. If temperatures spike within seconds, reseat the heatsink and replace the thermal paste before condemning the board.", timestamp: at(-1, 17, 2) } },
      { id: "chat-0003", user_id: "usr-tech1", created_at: at(-1, 17, 4), data: { id: "chat-0003", role: "user", content: "The fan is very loud and the bottom case is hot.", timestamp: at(-1, 17, 4) } },
      { id: "chat-0004", user_id: "usr-tech1", created_at: at(-1, 17, 4), data: { id: "chat-0004", role: "assistant", content: "That points to a clogged heatsink or failing fan bearing. Run the machine on a cooling pad, clean the fins with compressed air, and verify the fan RPM reading in the BIOS. If the fan still races at idle, replace the cooling fan (universal part FAN-UNV-001 fits most 15-inch chassis).", timestamp: at(-1, 17, 4) } },
      { id: "chat-0005", user_id: "usr-tech2", created_at: at(0, 9, 40), data: { id: "chat-0005", role: "user", content: "iPhone 13 touch is dead on one side after a drop — digitizer or display?", timestamp: at(0, 9, 40) } },
      { id: "chat-0006", user_id: "usr-tech2", created_at: at(0, 9, 40), data: { id: "chat-0006", role: "assistant", content: "On the iPhone 13 the display assembly includes the digitizer, so dead touch zones after impact almost always mean a full display replacement. Quote the OLED assembly (DSP-IP13-O) and check True Tone transfer tooling before you close the unit.", timestamp: at(0, 9, 40) } },
    ],
  };
}

export interface SeedResult {
  inserted: number;
  existing: number;
  counts: Record<string, number>;
}

/** Builds the complete demo database (core dataset + module extensions). */
export function buildDemoDatabase(): AppDatabase {
  const db = createSeedDatabase() as unknown as AppDatabase;
  const extra = extensionRecords();
  for (const [key, rows] of Object.entries(extra)) {
    if (Array.isArray(rows)) db[key] = [...(db[key] ?? []), ...rows];
  }
  return db;
}

export async function isDatabaseEmpty(): Promise<boolean> {
  const users = await q("SELECT COUNT(*) AS n FROM users");
  const customers = await q("SELECT COUNT(*) AS n FROM customers");
  return Number(users[0]?.n ?? 0) === 0 && Number(customers[0]?.n ?? 0) === 0;
}

/**
 * Idempotent demo seeder.
 *
 * - INSERTS rows whose id is not in the table yet.
 * - NEVER updates, overwrites or deletes existing rows (real business records
 *   and any edits made during the demo survive re-seeding).
 * - Safe to run repeatedly; running it twice inserts nothing the second time.
 */
export async function seedDemoData(): Promise<SeedResult> {
  const db = buildDemoDatabase();
  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 8);
  const conn = await getPool().getConnection();
  let inserted = 0;
  let existing = 0;
  try {
    await conn.beginTransaction().catch(() => undefined);

    for (const spec of COLLECTION_TABLES) {
      const records: Row[] = Array.isArray(db[spec.collection]) ? db[spec.collection] : [];
      const [idRows] = await conn.query(`SELECT id FROM ${spec.table}`);
      const known = new Set((idRows as Row[]).map((row) => row.id as string));
      for (const record of records) {
        const id = record?.id;
        if (typeof id !== "string" || id.length === 0) continue;
        if (known.has(id)) {
          existing += 1;
          continue;
        }
        const base = [
          id,
          record.branchId ?? record.homeBranchId ?? null,
          record.createdAt ?? record.registeredAt ?? record.openedAt ?? record.receivedAt ?? record.date ?? null,
          JSON.stringify(record),
        ];
        if (spec.collection === "users") {
          await conn.query(
            `INSERT INTO ${spec.table} (id, branch_id, created_at, data, email, role, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [...base, record.email ?? null, record.role ?? null, passwordHash],
          );
        } else {
          await conn.query(`INSERT INTO ${spec.table} (id, branch_id, created_at, data) VALUES (?, ?, ?, ?)`, base);
        }
        inserted += 1;
        known.add(id);
      }
    }

    // App metadata (business settings + document number sequences).
    for (const [key, value] of [
      ["business", db.business],
      ["sequences", db.sequences],
    ] as const) {
      const [metaRows] = await conn.query("SELECT meta_key FROM app_meta WHERE meta_key = ?", [key]);
      if ((metaRows as Row[]).length === 0) {
        await conn.query("INSERT INTO app_meta (meta_key, meta_value, updated_at) VALUES (?, ?, ?)", [
          key,
          JSON.stringify(value ?? {}),
          nowIso(),
        ]);
      }
    }
    await upsertMeta("seed_info", { seedVersion: SEED_VERSION, lastRunAt: nowIso() });

    // AI module tables (diagnosis history + chat history).
    const ai = aiSeedRows();
    for (const [table, rows] of [
      ["ai_diagnoses", ai.diagnoses],
      ["ai_chat_messages", ai.chats],
    ] as const) {
      const [idRows] = await conn.query(`SELECT id FROM ${table}`);
      const known = new Set((idRows as Row[]).map((row) => row.id as string));
      for (const row of rows) {
        if (known.has(row.id)) {
          existing += 1;
          continue;
        }
        const repairId = row.repairId ?? null;
        const userId = row.user_id ?? row.data?.technicianId ?? null;
        await conn.query(
          `INSERT INTO ${table} (id, branch_id, created_at, data${table === "ai_diagnoses" ? ", repair_id" : ", user_id"}) VALUES (?, ?, ?, ?, ?)`,
          [row.id, null, row.created_at, JSON.stringify(row.data), table === "ai_diagnoses" ? repairId : userId],
        );
        inserted += 1;
      }
    }

    await conn.commit().catch(() => undefined);
    return { inserted, existing, counts: await tableCounts() };
  } catch (error) {
    await conn.rollback().catch(() => undefined);
    throw error;
  } finally {
    conn.release();
  }
}

/** Convenience for tests: total rows across all seeded tables. */
export async function totalRows(): Promise<number> {
  const counts = await tableCounts();
  return Object.values(counts).reduce((sum, n) => sum + Math.max(0, n), 0);
}
