/** Expenses page — shop expense records (expenses table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { Badge } from "../components/ui";
import { expenseTotalCents } from "../domain/calculations";
import { formatShortDate, titleCase } from "../lib/format";
import { money, statusBadge } from "../components/RecordsView";

export function ExpensesPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const userName = (id: string) => db.users.find((user) => user.id === id)?.name ?? id;
  const rows = useMemo(
    () => inScope(db.expenses, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.expenses, scope],
  );

  return (
    <RecordsView
      title="Expenses"
      rows={rows}
      subtitle="Operating costs with category, vendor and approval status."
      stats={[
        { label: "Expenses", value: rows.length, tone: "blue", icon: "receipt" },
        { label: "Total value", value: money(expenseTotalCents(rows), symbol), tone: "purple", icon: "wallet" },
        { label: "Approved", value: rows.filter((row) => row.status === "approved").length, tone: "cyan", icon: "check" },
        { label: "Pending", value: rows.filter((row) => row.status === "pending").length, tone: "amber", icon: "clock" },
      ]}
      columns={[
        { key: "incurredAt", header: "Date", render: (row) => formatShortDate(row.incurredAt) },
        { key: "category", header: "Category", render: (row) => <Badge tone="slate">{titleCase(row.category)}</Badge> },
        { key: "description", header: "Description", render: (row) => <strong>{row.description}</strong> },
        { key: "vendor", header: "Vendor", render: (row) => row.vendor ?? "—" },
        { key: "amount", header: "Amount", align: "right", render: (row) => money(row.amountCents, symbol) },
        { key: "method", header: "Method", render: (row) => titleCase(row.method) },
        { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
        { key: "createdByUserId", header: "Recorded by", render: (row) => userName(row.createdByUserId) },
      ]}
      search={(row, term) => `${row.description} ${row.category} ${row.vendor ?? ""}`.toLowerCase().includes(term)}
      emptyMessage="No expenses recorded yet."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Invoices, payments, returns                                        */
/* ------------------------------------------------------------------ */
