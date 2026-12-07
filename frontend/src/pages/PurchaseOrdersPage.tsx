/** Purchase Orders page — stock purchasing workflow (purchase_orders table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { formatShortDate } from "../lib/format";
import { money, statusBadge } from "../components/RecordsView";

export function PurchaseOrdersPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const rows = useMemo(
    () => inScope(db.purchaseOrders, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.purchaseOrders, scope],
  );

  return (
    <RecordsView
      title="Purchase Orders"
      rows={rows}
      subtitle="Orders placed with suppliers, newest first."
      stats={[
        { label: "Orders", value: rows.length, tone: "blue", icon: "file" },
        { label: "Received", value: rows.filter((row) => row.status === "received").length, tone: "purple", icon: "check" },
        { label: "In transit / partial", value: rows.filter((row) => row.status === "sent" || row.status === "partial").length, tone: "amber", icon: "package" },
        { label: "Committed spend", value: money(rows.reduce((sum, row) => sum + row.subtotalCents, 0), symbol), tone: "cyan", icon: "wallet" },
      ]}
      columns={[
        { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
        { key: "supplierName", header: "Supplier", render: (row) => row.supplierName },
        { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
        {
          key: "items",
          header: "Units",
          align: "right",
          render: (row) => `${row.items.reduce((sum, item) => sum + item.quantityReceived, 0)}/${row.items.reduce((sum, item) => sum + item.quantityOrdered, 0)}`,
        },
        { key: "subtotal", header: "Total", align: "right", render: (row) => money(row.subtotalCents, symbol) },
        { key: "expectedAt", header: "Expected", render: (row) => row.expectedAt ?? "—" },
        { key: "createdAt", header: "Created", render: (row) => formatShortDate(row.createdAt) },
      ]}
      search={(row, term) => `${row.number} ${row.supplierName} ${row.supplierInvoiceNo ?? ""}`.toLowerCase().includes(term)}
      emptyMessage="No purchase orders yet."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Customers and devices                                              */
/* ------------------------------------------------------------------ */
