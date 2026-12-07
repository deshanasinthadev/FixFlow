import { NextRequest } from "next/server";
import { desc, eq, getTableColumns } from "drizzle-orm";
import { db } from "@/server/database";
import * as s from "@/server/database/schema";
import { assertLocal, failure, RequestError } from "@/server/http";
import { changeStock, recordPayment } from "@/server/sales-service";

const { seedState, ...tables } = s;
void seedState;
type Table = (typeof tables)[keyof typeof tables];

function tableFor(entity: unknown): Table {
  if (typeof entity !== "string" || !Object.hasOwn(tables, entity)) throw new RequestError("Unknown entity.");
  return tables[entity as keyof typeof tables];
}
function fields(table: Table, input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("Invalid record.");
  const columns = getTableColumns(table) as Record<string, {dataType:string; notNull:boolean}>;
  const result: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(input)) {
    if (name === "id" || !Object.hasOwn(columns, name)) continue;
    if (value === "" || value == null) {
      if (!columns[name].notNull) result[name] = null;
      continue;
    }
    if (columns[name].dataType === "date") {
      const date = new Date(String(value));
      if (!Number.isFinite(date.valueOf())) throw new RequestError("Invalid " + name + " date.");
      result[name] = date;
    } else result[name] = value;
  }
  return result;
}

export async function GET(request: NextRequest) {
  try {
    assertLocal(request);
    const table = tableFor(request.nextUrl.searchParams.get("entity"));
    const rows = await db.select().from(table).orderBy(desc(table.id)).limit(1000);
    return Response.json({ data: rows });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  try {
    assertLocal(request);
    const { entity, record } = await request.json();
    const table = tableFor(entity);
    const clean = fields(table, record);
    const row = await db.transaction(async (tx) => {
      if (entity === "payments") return recordPayment(tx, String(clean.invoiceNo ?? ""), clean.amount, clean.method);
      if (entity === "returns") throw new RequestError("Use the simulated refund form.");
      let id;
      if (entity === "stockMovements") {
        id = await changeStock(tx, Number(clean.productId), Number(clean.qty),
          {type:String(clean.type ?? "Adjustment"),reference:String(clean.reference ?? ""),user:"Demo inventory"});
      } else {
        const initialStock = entity === "products" ? Number(clean.stock ?? 0) : 0;
        if (entity === "products") {
          if (!Number.isSafeInteger(initialStock) || initialStock < 0 || (clean.category === "Services" && initialStock))
            throw new RequestError("Opening stock must be a non-negative quantity for stocked products.");
          clean.stock = 0;
        }
        if (!Object.keys(clean).length) throw new RequestError("Enter the required fields.");
        [{id}] = await tx.insert(table).values(clean).$returningId();
        if (initialStock) await changeStock(tx,id,initialStock,{type:"Opening",reference:String(clean.sku ?? id),user:"Demo inventory"});
        if (entity === "repairParts") await changeStock(tx,Number(clean.productId),-Number(clean.qty),
          {type:"Repair Usage",reference:String(clean.repairId),user:"Demo technician"});
      }
      const [saved] = await tx.select().from(table).where(eq(table.id,id));
      return saved;
    });
    return Response.json({ data: row }, {status:201});
  } catch (error) { return failure(error); }
}

export async function PUT(request: NextRequest) {
  try {
    assertLocal(request);
    const { entity, id, record } = await request.json();
    const table = tableFor(entity);
    if (!Number.isSafeInteger(id) || id < 1) throw new RequestError("Invalid record ID.");
    const clean = fields(table, record);
    const row = await db.transaction(async (tx) => {
      const [before] = await tx.select().from(table).where(eq(table.id,id)).for("update");
      if (!before) throw new RequestError("Record not found.",404);
      if (entity === "invoices" && "paid" in clean) {
        const invoice = before as typeof s.invoices.$inferSelect;
        await recordPayment(tx, String(invoice.invoiceNo), Number(clean.paid) - Number(invoice.paid), invoice.paymentMethod ?? "Cash");
      } else {
        if (entity === "purchases" && clean.status === "Received") {
          const purchase = before as typeof s.purchases.$inferSelect;
          if (purchase.status === "Received") return before;
          if (!Array.isArray(purchase.items) || !purchase.items.length) throw new RequestError("This order has no items to receive.");
          const quantities = new Map<number,number>();
          for (const item of purchase.items) {
            const [product] = await tx.select().from(s.products).where(
              item.productId ? eq(s.products.id, Number(item.productId)) : eq(s.products.name, String(item.name)),
            ).limit(1);
            const qty = Number(item.qty);
            if (!product || !Number.isSafeInteger(qty) || qty < 1) throw new RequestError("An order line has an invalid product or quantity.");
            quantities.set(product.id,(quantities.get(product.id) ?? 0)+qty);
          }
          for (const [productId,qty] of [...quantities].sort(([a],[b]) => a-b)) {
            await changeStock(tx,productId,qty,{type:"Purchase",reference:String(purchase.purchaseId),user:"Demo inventory"});
          }
        }
        if (entity === "products" && "stock" in clean) {
          const product = before as typeof s.products.$inferSelect;
          const delta = Number(clean.stock) - Number(product.stock ?? 0);
          if (delta) await changeStock(tx,id,delta,{type:"Adjustment",reference:String(product.sku ?? id),user:"Demo inventory"});
          delete clean.stock;
        }
        if (Object.keys(clean).length) await tx.update(table).set(clean).where(eq(table.id,id));
      }
      const [saved] = await tx.select().from(table).where(eq(table.id,id));
      return saved;
    });
    return Response.json({ data: row });
  } catch (error) { return failure(error); }
}

export async function DELETE(request: NextRequest) {
  try {
    assertLocal(request);
    const entity = request.nextUrl.searchParams.get("entity");
    const table = tableFor(entity);
    const id = Number(request.nextUrl.searchParams.get("id"));
    if (!Number.isSafeInteger(id) || id < 1) throw new RequestError("Invalid record ID.");
    if (entity && ["stockMovements","repairParts","invoices","payments","returns","auditLogs"].includes(entity))
      throw new RequestError("Posted history is retained.");
    try {
      const [result] = await db.delete(table).where(eq(table.id,id));
      if (!result.affectedRows) throw new RequestError("Record not found.",404);
    } catch (error) {
      if (error instanceof RequestError) throw error;
      if ((error as { cause?: { code?: string } }).cause?.code === "ER_ROW_IS_REFERENCED_2") {
        throw new RequestError("This record is referenced by existing transactions.",409);
      }
      throw error;
    }
    return Response.json({ ok:true });
  } catch (error) { return failure(error); }
}
