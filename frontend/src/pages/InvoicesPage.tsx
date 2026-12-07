/** Invoices page — invoices and outstanding balances (invoices table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { invoiceBalance } from "../domain/calculations";
import { formatShortDate } from "../lib/format";
import { money, statusBadge } from "../components/RecordsView";

export function InvoicesPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const rows = useMemo(
    () => inScope(db.invoices, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.invoices, scope],
  );
  const outstanding = rows.reduce((sum, row) => sum + invoiceBalance(row, db.payments).balance, 0);

  return (
    <RecordsView
      title="Invoices"
      rows={rows}
      subtitle="Issued invoices with live payment status."
      stats={[
        { label: "Invoices", value: rows.length, tone: "blue", icon: "file" },
        { label: "Invoiced total", value: money(rows.reduce((sum, row) => sum + row.totalCents, 0), symbol), tone: "purple", icon: "wallet" },
        { label: "Outstanding", value: money(outstanding, symbol), tone: "amber", icon: "clock" },
        { label: "Paid", value: rows.filter((row) => row.status === "paid").length, tone: "cyan", icon: "check" },
      ]}
      columns={[
        { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
        { key: "customerName", header: "Customer", render: (row) => row.customerName },
        { key: "createdAt", header: "Issued", render: (row) => formatShortDate(row.createdAt) },
        { key: "dueAt", header: "Due", render: (row) => row.dueAt ?? "—" },
        { key: "total", header: "Total", align: "right", render: (row) => money(row.totalCents, symbol) },
        { key: "paid", header: "Paid", align: "right", render: (row) => money(invoiceBalance(row, db.payments).paid, symbol) },
        { key: "balance", header: "Balance", align: "right", render: (row) => money(invoiceBalance(row, db.payments).balance, symbol) },
        { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
      ]}
      search={(row, term) => `${row.number} ${row.customerName}`.toLowerCase().includes(term)}
      emptyMessage="No invoices yet."
      rowKey={(row) => row.id}
    />
  );
}
