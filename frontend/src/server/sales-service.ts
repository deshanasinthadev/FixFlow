import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "./database";
import * as s from "./database/schema";
import { RequestError } from "./http";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const methods = ["Cash", "Card", "Bank Transfer", "Online Payment"];
const minor = (value: unknown) => {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number) || number < 0 || number > 50_000_000) throw new RequestError("Invalid money amount.");
  return Math.round(number * 100);
};
const format = (cents: number) => (cents / 100).toFixed(2);
const method = (value: unknown) => {
  if (typeof value !== "string" || !methods.includes(value)) throw new RequestError("Choose a payment method.");
  return value;
};

export async function changeStock(tx: Tx, productId: number, qty: number, movement: { type: string; reference?: string; user?: string }) {
  if (!Number.isSafeInteger(productId) || !Number.isSafeInteger(qty) || qty === 0) throw new RequestError("Invalid stock movement.");
  const [product] = await tx.select().from(s.products).where(eq(s.products.id, productId)).for("update");
  if (!product || product.category === "Services") throw new RequestError("Choose a stocked product.");
  const stock = (product.stock ?? 0) + qty;
  if (stock < 0) throw new RequestError("Not enough stock for " + product.name + ".", 409);
  await tx.update(s.products).set({ stock }).where(eq(s.products.id, productId));
  const [{ id }] = await tx.insert(s.stockMovements).values({
    productId, productName: product.name, qty, type: movement.type, reference: movement.reference, user: movement.user,
  }).$returningId();
  return id;
}

export async function recordPayment(tx: Tx, number: string, amount: unknown, tender: unknown) {
  const [invoice] = await tx.select().from(s.invoices).where(eq(s.invoices.invoiceNo, number)).for("update");
  const cents = minor(amount);
  if (!invoice || cents <= 0 || invoice.status === "Refunded" || cents > minor(invoice.balance))
    throw new RequestError("Choose an unpaid invoice and enter an amount within its balance.", 409);
  const paymentMethod = method(tender);
  const paid = minor(invoice.paid) + cents;
  const remaining = minor(invoice.total) - paid;
  const [{ id }] = await tx.insert(s.payments).values({
    paymentId: "PAY-" + randomUUID().slice(0, 12), invoiceId: invoice.id, invoiceNo: invoice.invoiceNo,
    customerId: invoice.customerId, customerName: invoice.customerName, amount: format(cents), method: paymentMethod, status: "Completed",
  }).$returningId();
  await tx.update(s.invoices).set({ paid: format(paid), balance: format(remaining),
    status: remaining ? "Partial" : "Paid", paymentMethod }).where(eq(s.invoices.id, invoice.id));
  const [payment] = await tx.select().from(s.payments).where(eq(s.payments.id, id));
  return payment;
}

export async function checkout(input: { key?: string; customerName?: string; method?: string; tax?: number; discount?: number; items?: { id: number; qty: number }[] }) {
  if (!input.key || !/^[\da-f-]{36}$/i.test(input.key) || !Array.isArray(input.items) || !input.items.length || input.items.length > 100)
    throw new RequestError("The sale must contain at least one item.");
  const invoiceNo = "INV-" + input.key;
  const tender = method(input.method);
  const tax = minor(input.tax);
  const discount = minor(input.discount);
  const quantities = new Map<number, number>();
  for (const { id, qty } of input.items) {
    if (!Number.isSafeInteger(id) || !Number.isSafeInteger(qty) || qty < 1 || qty > 1000)
      throw new RequestError("Invalid item quantity.");
    quantities.set(id, (quantities.get(id) ?? 0) + qty);
  }
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(s.invoices).where(eq(s.invoices.invoiceNo, invoiceNo));
    if (existing) return existing;
    const lines = [];
    for (const [id, qty] of [...quantities].sort(([a], [b]) => a - b)) {
      const [product] = await tx.select().from(s.products).where(eq(s.products.id, id)).for("update");
      if (!product) throw new RequestError("This product is no longer available.", 409);
      if (product.category !== "Services")
        await changeStock(tx, id, -qty, { type: "Sale", reference: invoiceNo, user: "Demo POS" });
      lines.push({ id, productId: id, name: product.name, qty, price: Number(product.sellingPrice), cost: Number(product.costPrice) });
    }
    const subtotal = lines.reduce((sum, item) => sum + minor(item.price) * item.qty, 0);
    if (discount > subtotal) throw new RequestError("Discount exceeds the subtotal.");
    const total = subtotal - discount + tax;
    const name = typeof input.customerName === "string" ? input.customerName.trim().slice(0, 140) : "";
    const [customer] = name ? await tx.select().from(s.customers).where(eq(s.customers.name, name)).limit(1) : [];
    const [{ id }] = await tx.insert(s.invoices).values({
      invoiceNo, customerId: customer?.id, customerName: name || "Walk-in Customer", type: "Sale", items: lines,
      subtotal: format(subtotal), discount: format(discount), tax: format(tax), total: format(total), paid: format(total),
      balance: "0", paymentMethod: tender, status: "Paid",
    }).$returningId();
    if (total > 0) await tx.insert(s.payments).values({
      paymentId: "PAY-" + input.key, invoiceId: id, invoiceNo, customerId: customer?.id,
      customerName: name || "Walk-in Customer", amount: format(total), method: tender, status: "Completed",
    });
    await tx.insert(s.notifications).values({
      title: "Simulated checkout recorded", message: invoiceNo + " · Rs. " + format(total), type: "payment", isRead: false,
    });
    await tx.insert(s.auditLogs).values({ user: "Demo POS", action: "Completed checkout", module: "POS", description: invoiceNo });
    const [invoice] = await tx.select().from(s.invoices).where(eq(s.invoices.id, id));
    return invoice;
  });
}

export async function refund(input: { invoiceId: number; items: number[]; method: string; condition: string; reason: string; type: string }) {
  const tender = method(input.method);
  return db.transaction(async (tx) => {
    const [invoice] = await tx.select().from(s.invoices).where(eq(s.invoices.id, input.invoiceId)).for("update");
    if (!invoice || invoice.status === "Refunded" || !Array.isArray(invoice.items)) throw new RequestError("Invoice is unavailable for refund.", 409);
    const indexes = Array.isArray(input.items) ? [...new Set(input.items)] : [];
    const items = invoice.items as { id?: number; productId?: number; price: number; qty: number; cost?: number; name: string }[];
    if (!indexes.length || indexes.some((index) => !Number.isInteger(index) || !items[index]))
      throw new RequestError("Select the lines to refund.");
    const prior = await tx.select().from(s.returns).where(eq(s.returns.invoiceId, invoice.id));
    if (prior.length) throw new RequestError("A return has already been recorded for this invoice.", 409);
    const selected = indexes.map((index) => items[index]);
    const value = selected.reduce((sum,item) => sum + minor(item.price) * item.qty, 0);
    const deduction = indexes.length === items.length ? minor(invoice.discount) - minor(invoice.tax) :
      Math.round((minor(invoice.discount) - minor(invoice.tax)) * value / (minor(invoice.subtotal) || 1));
    const amount = value - deduction;
    if (amount <= 0 || amount > minor(invoice.paid)) throw new RequestError("Refund exceeds the recorded payment.", 409);
    const returnId = "RTN-" + randomUUID().slice(0, 12);
    if (input.condition === "Good — restock" && invoice.type === "Sale") {
      for (const item of [...selected].sort((a,b) => (a.productId ?? a.id ?? 0)-(b.productId ?? b.id ?? 0))) {
        const id = item.productId ?? item.id;
        if (!id) continue;
        const [product] = await tx.select().from(s.products).where(eq(s.products.id,id)).for("update");
        if (product && product.category !== "Services") await changeStock(tx,id,item.qty,{type:"Return",reference:returnId,user:"Demo POS"});
      }
    }
    await tx.insert(s.returns).values({returnId,invoiceId:invoice.id,invoiceNo:invoice.invoiceNo,customerId:invoice.customerId,
      customerName:invoice.customerName,type:input.type,items:selected,reason:input.reason,condition:input.condition,refundAmount:format(amount),method:tender});
    if (amount === minor(invoice.paid)) await tx.update(s.invoices).set({status:"Refunded"}).where(eq(s.invoices.id,invoice.id));
    await tx.insert(s.auditLogs).values({user:"Demo POS",action:"Recorded simulated refund",module:"Returns",description:returnId});
    return {returnId, refundAmount:format(amount)};
  });
}
