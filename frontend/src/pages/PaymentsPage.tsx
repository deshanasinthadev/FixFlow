/** Payments page — payment records (payments table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { formatDateTime, titleCase } from "../lib/format";
import { money } from "../components/RecordsView";

export function PaymentsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const userName = (id: string) => db.users.find((user) => user.id === id)?.name ?? id;
  const rows = useMemo(
    () => inScope(db.payments, scope).slice().sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()),
    [db.payments, scope],
  );

  return (
    <RecordsView
      title="Payments"
      rows={rows}
      subtitle="Money received against invoices, with method and the staff member who recorded it."
      stats={[
        { label: "Payments", value: rows.length, tone: "blue", icon: "card" },
        { label: "Total received", value: money(rows.reduce((sum, row) => sum + row.amountCents, 0), symbol), tone: "purple", icon: "wallet" },
        { label: "Cash", value: money(rows.filter((row) => row.method === "cash").reduce((sum, row) => sum + row.amountCents, 0), symbol), tone: "cyan", icon: "cash" },
        { label: "Card / bank", value: money(rows.filter((row) => row.method !== "cash").reduce((sum, row) => sum + row.amountCents, 0), symbol), tone: "amber", icon: "card" },
      ]}
      columns={[
        { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
        { key: "receivedAt", header: "Received", render: (row) => formatDateTime(row.receivedAt) },
        { key: "invoiceId", header: "Invoice", render: (row) => db.invoices.find((invoice) => invoice.id === row.invoiceId)?.number ?? row.invoiceId },
        {
          key: "customerId",
          header: "Customer",
          render: (row) => db.customers.find((customer) => customer.id === row.customerId)?.name ?? row.customerId,
        },
        { key: "method", header: "Method", render: (row) => titleCase(row.method) },
        { key: "amount", header: "Amount", align: "right", render: (row) => money(row.amountCents, symbol) },
        { key: "receivedByUserId", header: "Recorded by", render: (row) => userName(row.receivedByUserId) },
      ]}
      search={(row, term) => `${row.number} ${row.method}`.toLowerCase().includes(term)}
      emptyMessage="No payments recorded yet."
      rowKey={(row) => row.id}
    />
  );
}
