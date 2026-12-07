/** Returns & Refunds page — refund requests and processing (refunds table). */
import { useMemo, useState } from "react";
import { useDatabase, useStore } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { Button, Field, Modal, Select, TextArea, TextInput } from "../components/ui";
import { formatShortDate, titleCase } from "../lib/format";
import { requestRefund } from "../services/salesService";
import { money, statusBadge } from "../components/RecordsView";

export function ReturnsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const { run, pushToast, can } = useStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ saleId: "", amount: "", reason: "", method: "cash" as "cash" | "card" | "bank" | "other" });
  const [error, setError] = useState("");

  const rows = useMemo(
    () => inScope(db.refunds, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.refunds, scope],
  );

  const submit = async () => {
    const sale = db.sales.find((item) => item.id === form.saleId);
    if (!sale) {
      setError("Select the sale being returned.");
      return;
    }
    const amountCents = Math.round(Number(form.amount) * 100);
    const result = await run((draft, actor) =>
      requestRefund(
        draft,
        {
          saleId: sale.id,
          amountCents: Number.isFinite(amountCents) ? amountCents : 0,
          reason: form.reason,
          method: form.method,
          items: sale.items.map((item) => ({ productId: item.productId, quantity: item.quantity, restock: true })),
        },
        actor,
      ),
    );
    if (result.ok) {
      pushToast("success", `Return ${result.value.number} requested.`);
      setOpen(false);
      setForm({ saleId: "", amount: "", reason: "", method: "cash" });
      setError("");
    } else {
      setError(result.error);
    }
  };

  return (
    <>
      <RecordsView
        title="Returns & Refunds"
        rows={rows}
        subtitle="Customer returns, refund approvals and restocking decisions."
        stats={[
          { label: "Requests", value: rows.length, tone: "blue", icon: "transfer" },
          { label: "Processed", value: rows.filter((row) => row.status === "processed").length, tone: "purple", icon: "check" },
          {
            label: "Refunded value",
            value: money(rows.filter((row) => row.status === "processed" || row.status === "approved").reduce((sum, row) => sum + row.amountCents, 0), symbol),
            tone: "cyan",
            icon: "wallet",
          },
          { label: "Awaiting approval", value: rows.filter((row) => row.status === "requested").length, tone: "amber", icon: "clock" },
        ]}
        actions={
          can("pos.refund") ? (
            <Button icon="plus" onClick={() => setOpen(true)}>
              Request return
            </Button>
          ) : undefined
        }
        columns={[
          { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
          { key: "createdAt", header: "Requested", render: (row) => formatShortDate(row.createdAt) },
          {
            key: "saleId",
            header: "Against",
            render: (row) => db.sales.find((sale) => sale.id === row.saleId)?.number ?? row.invoiceId ?? "—",
          },
          {
            key: "customerId",
            header: "Customer",
            render: (row) => db.customers.find((customer) => customer.id === row.customerId)?.name ?? "Walk-in",
          },
          { key: "amount", header: "Amount", align: "right", render: (row) => money(row.amountCents, symbol) },
          { key: "reason", header: "Reason", render: (row) => row.reason },
          { key: "method", header: "Method", render: (row) => titleCase(row.method) },
          { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
        ]}
        search={(row, term) => `${row.number} ${row.reason}`.toLowerCase().includes(term)}
        emptyMessage="No returns or refunds yet."
        rowKey={(row) => row.id}
      />
      <Modal
        open={open}
        title="Request a return"
        subtitle="Returns are approved by a manager before money moves."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button kind="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button icon="check" onClick={submit}>
              Submit request
            </Button>
          </>
        }
      >
        <Field label="Sale" required>
          <Select
            value={form.saleId}
            onChange={(value) => {
              const sale = db.sales.find((item) => item.id === value);
              setForm({ ...form, saleId: value, amount: sale ? (sale.totalCents / 100).toFixed(2) : form.amount });
            }}
            options={[
              { value: "", label: "Select a completed sale…" },
              ...db.sales
                .slice()
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .slice(0, 40)
                .map((sale) => ({ value: sale.id, label: `${sale.number} — ${sale.customerName ?? "Walk-in"} (${money(sale.totalCents, symbol)})` })),
            ]}
          />
        </Field>
        <Field label="Refund amount (LKR)" required>
          <TextInput type="number" value={form.amount} onChange={(value) => setForm({ ...form, amount: value })} placeholder="0.00" />
        </Field>
        <Field label="Refund method" required>
          <Select
            value={form.method}
            onChange={(value) => setForm({ ...form, method: value as typeof form.method })}
            options={[
              { value: "cash", label: "Cash" },
              { value: "card", label: "Card" },
              { value: "bank", label: "Bank transfer" },
              { value: "other", label: "Other" },
            ]}
          />
        </Field>
        <Field label="Reason" required>
          <TextArea value={form.reason} onChange={(value) => setForm({ ...form, reason: value })} rows={3} placeholder="Why is the customer returning this?" />
        </Field>
        {error && <Field label=" " error={error}><span /></Field>}
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Warranties and claims                                              */
/* ------------------------------------------------------------------ */
