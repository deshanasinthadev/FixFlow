import { availableStock, computeTotals } from "../domain/calculations";
import { assertBranchAccess, assertCan, type Actor } from "../domain/permissions";
import type {
  Customer,
  Database,
  Invoice,
  Payment,
  Refund,
  Sale,
  SaleItem,
  StockMovement,
} from "../domain/types";
import { audit, documentNumber, notify, nowIso, uid, type Result } from "./repairService";

/**
 * POS / sales business logic. Same contract as repairService: pure mutations of
 * a draft Database with validation, audit trail and Result returns.
 */

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string): Result<never> => ({ ok: false, error });

export type CartLine = { productId: string; quantity: number };

export type CheckoutInput = {
  branchId: string;
  customerId?: string;
  customerName?: string;
  lines: CartLine[];
  method: "cash" | "card" | "bank" | "other";
  discountCents?: number;
};

/** Creates a customer record (used by the Customers screen). */
export function createCustomer(
  db: Database,
  input: { name: string; phone: string; email?: string; address?: string; branchId: string },
  actor: Actor,
): Result<Customer> {
  try {
    assertCan(actor, "customers.edit");
    assertBranchAccess(actor, input.branchId);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Permission denied.");
  }
  if (!input.name.trim()) return fail("Customer name is required.");
  if (!input.phone.trim()) return fail("Customer phone number is required.");
  const duplicate = db.customers.find(
    (customer) => customer.phone.replace(/\s/g, "") === input.phone.replace(/\s/g, ""),
  );
  if (duplicate) return fail(`A customer with phone ${input.phone} already exists (${duplicate.name}).`);

  const customer: Customer = {
    id: uid("cus"),
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: input.email?.trim() || undefined,
    address: input.address?.trim() || undefined,
    homeBranchId: input.branchId,
    status: "active",
    emailNotifications: true,
    smsNotifications: true,
    registeredAt: nowIso(),
  };
  db.customers.push(customer);
  audit(db, {
    action: "repair.create",
    actor,
    entityType: "customer",
    entityId: customer.id,
    branchId: input.branchId,
    summary: `Customer ${customer.name} registered.`,
  });
  return ok(customer);
}

/**
 * Completes a POS sale: sale + invoice + payment + stock movements + audit,
 * all in one mutation so the numbers can never drift apart.
 */
export function completeSale(db: Database, input: CheckoutInput, actor: Actor): Result<Sale> {
  try {
    assertCan(actor, "pos.access");
    assertBranchAccess(actor, input.branchId);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Permission denied.");
  }

  const lines = input.lines.filter((line) => line.quantity > 0);
  if (lines.length === 0) return fail("Add at least one product to the cart.");

  const items: SaleItem[] = [];
  for (const line of lines) {
    const product = db.products.find((item) => item.id === line.productId && item.isActive);
    if (!product) return fail(`Product ${line.productId} is not available.`);
    const balance = db.inventory.find(
      (item) => item.productId === line.productId && item.branchId === input.branchId,
    );
    const available = balance ? availableStock(balance) : 0;
    if (available < line.quantity) {
      return fail(`Not enough stock for ${product.name} (available: ${available}).`);
    }
    items.push({
      id: uid("sli"),
      productId: product.id,
      sku: product.sku,
      name: product.name,
      quantity: line.quantity,
      unitPriceCents: product.sellingPriceCents,
      lineTotalCents: product.sellingPriceCents * line.quantity,
      costPriceCents: product.costPriceCents,
    });
  }

  const totals = computeTotals({ lines: items, taxEnabled: db.business.taxEnabled });
  const discountCents = Math.max(0, Math.min(input.discountCents ?? 0, totals.subtotalCents));
  const totalCents = totals.totalCents - discountCents;
  const customer = input.customerId ? db.customers.find((item) => item.id === input.customerId) : undefined;

  const saleId = uid("sal");
  const sale: Sale = {
    id: saleId,
    number: documentNumber(db, "sale"),
    branchId: input.branchId,
    customerId: customer?.id,
    customerName: customer?.name ?? input.customerName ?? "Walk-in customer",
    items,
    subtotalCents: totals.subtotalCents,
    discountCents,
    taxCents: totals.taxCents,
    totalCents,
    payments: [{ method: input.method, amountCents: totalCents }],
    userId: actor.userId,
    status: "completed",
    createdAt: nowIso(),
  };

  // Stock movements and balances.
  for (const item of items) {
    const balance = db.inventory.find(
      (entry) => entry.productId === item.productId && entry.branchId === input.branchId,
    );
    if (!balance) continue;
    balance.onHand -= item.quantity;
    balance.updatedAt = nowIso();
    const movement: StockMovement = {
      id: uid("mov"),
      productId: item.productId,
      branchId: input.branchId,
      type: "sale",
      quantity: -item.quantity,
      balanceAfter: balance.onHand,
      unitCostCents: item.costPriceCents,
      reference: { type: "sale", id: saleId },
      userId: actor.userId,
      createdAt: nowIso(),
    };
    db.stockMovements.push(movement);
  }

  // Invoice + payment so receivables and sales always agree.
  const invoiceId = uid("inv");
  const invoice: Invoice = {
    id: invoiceId,
    number: documentNumber(db, "invoice"),
    branchId: input.branchId,
    customerId: customer?.id ?? "cus-0001",
    customerName: customer?.name ?? "Walk-in customer",
    saleId,
    items: items.map((item) => ({
      id: uid("ivi"),
      kind: "product" as const,
      productId: item.productId,
      name: item.name,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      lineTotalCents: item.lineTotalCents,
    })),
    subtotalCents: totals.subtotalCents,
    discountCents,
    taxCents: totals.taxCents,
    totalCents,
    status: "paid",
    dueAt: nowIso().slice(0, 10),
    createdByUserId: actor.userId,
    createdAt: nowIso(),
  };
  sale.invoiceId = invoiceId;
  db.invoices.push(invoice);

  const payment: Payment = {
    id: uid("pay"),
    number: documentNumber(db, "payment"),
    invoiceId,
    customerId: invoice.customerId,
    branchId: input.branchId,
    amountCents: totalCents,
    method: input.method,
    receivedByUserId: actor.userId,
    receivedAt: nowIso(),
    cashSessionId: db.cashSessions.find((session) => session.branchId === input.branchId && session.status === "open")?.id,
  };
  db.payments.push(payment);

  db.sales.push(sale);

  audit(db, {
    action: "payment.record",
    actor,
    entityType: "sale",
    entityId: saleId,
    branchId: input.branchId,
    summary: `POS sale ${sale.number} completed for ${sale.customerName} — ${items.length} item(s).`,
  });
  notify(db, {
    type: "payment_received",
    title: "POS sale completed",
    body: `${sale.number} — ${items.length} item(s) paid by ${input.method}.`,
    audience: { role: "manager", branchId: input.branchId },
    link: { route: "/sales", id: saleId },
  });

  return ok(sale);
}

/** Requests a return/refund against a completed sale. */
export function requestRefund(
  db: Database,
  input: { saleId: string; amountCents: number; reason: string; method: Refund["method"]; items: Refund["items"] },
  actor: Actor,
): Result<Refund> {
  try {
    assertCan(actor, "pos.refund");
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Permission denied.");
  }
  const sale = db.sales.find((item) => item.id === input.saleId);
  if (!sale) return fail("Sale not found.");
  if (!input.reason.trim()) return fail("A reason is required for returns.");
  if (input.amountCents <= 0) return fail("Refund amount must be greater than zero.");

  const refund: Refund = {
    id: uid("rfd"),
    number: `RFD-${new Date().getFullYear()}-${String(db.refunds.length + 1).padStart(4, "0")}`,
    saleId: sale.id,
    customerId: sale.customerId,
    branchId: sale.branchId,
    amountCents: input.amountCents,
    reason: input.reason.trim(),
    method: input.method,
    status: "requested",
    items: input.items,
    requestedByUserId: actor.userId,
    createdAt: nowIso(),
  };
  db.refunds.push(refund);
  audit(db, {
    action: "refund.request",
    actor,
    entityType: "refund",
    entityId: refund.id,
    branchId: sale.branchId,
    summary: `Refund ${refund.number} requested against ${sale.number}.`,
  });
  return ok(refund);
}
