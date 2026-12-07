/** Stock Movements page — every stock in/out/adjustment (stock_movements table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { Badge } from "../components/ui";
import { formatDateTime, titleCase } from "../lib/format";

export function MovementsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const productName = (id: string) => db.products.find((product) => product.id === id)?.name ?? id;
  const userName = (id: string) => db.users.find((user) => user.id === id)?.name ?? id;
  const rows = useMemo(
    () =>
      inScope(db.stockMovements, scope)
        .slice()
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.stockMovements, scope],
  );
  const net = rows.reduce((sum, row) => sum + row.quantity, 0);

  return (
    <RecordsView
      title="Stock Movements"
      rows={rows}
      subtitle="Every stock change with its source document, newest first."
      stats={[
        { label: "Movements", value: rows.length, tone: "blue", icon: "package" },
        { label: "Net unit change", value: `${net > 0 ? "+" : ""}${net}`, tone: "purple", icon: "chart" },
        { label: "Purchases in", value: rows.filter((row) => row.quantity > 0).length, tone: "cyan", icon: "truck" },
        { label: "Issues out", value: rows.filter((row) => row.quantity < 0).length, tone: "amber", icon: "sale" },
      ]}
      columns={[
        { key: "createdAt", header: "When", render: (row) => formatDateTime(row.createdAt) },
        { key: "product", header: "Product", render: (row) => <strong>{productName(row.productId)}</strong> },
        { key: "type", header: "Type", render: (row) => <Badge tone="slate">{titleCase(row.type.replace(/_/g, " "))}</Badge> },
        { key: "quantity", header: "Qty", align: "right", render: (row) => `${row.quantity > 0 ? "+" : ""}${row.quantity}` },
        { key: "balanceAfter", header: "Balance after", align: "right", render: (row) => row.balanceAfter },
        { key: "reference", header: "Reference", render: (row) => `${titleCase(row.reference.type.replace(/_/g, " "))} ${row.reference.id}` },
        { key: "userId", header: "By", render: (row) => userName(row.userId) },
      ]}
      search={(row, term) => `${productName(row.productId)} ${row.type} ${row.reference.id} ${userName(row.userId)}`.toLowerCase().includes(term)}
      emptyMessage="No stock movements recorded yet."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Suppliers and purchasing                                           */
/* ------------------------------------------------------------------ */
