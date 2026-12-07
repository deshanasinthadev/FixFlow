/**
 * Sales history — completed counter sales with payment details.
 */
import { useMemo } from "react";
import { formatDateTime, formatMoney, titleCase } from "../../utils/format";
import { Badge } from "../../components/ui";
import { useDatabase } from "../../app/store";
import { costOfGoodsCents, grossProfitCents, salesRevenueCents } from "../../domain/calculations";
import { RecordsView, inScope, useDataScope } from "../records/shared";

export function SalesPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;

  const rows = useMemo(
    () => inScope(db.sales, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.sales, scope],
  );

  return (
    <RecordsView
      title="Sales History"
      rows={rows}
      subtitle="Every counter sale with its items, totals and payment method."
      stats={[
        { label: "Sales", value: rows.length, tone: "blue", icon: "sale" },
        { label: "Revenue", value: formatMoney(salesRevenueCents(rows), symbol), tone: "purple", icon: "wallet" },
        { label: "Gross profit", value: formatMoney(grossProfitCents(rows), symbol), tone: "cyan", icon: "chart" },
        { label: "Cost of goods", value: formatMoney(costOfGoodsCents(rows), symbol), tone: "amber", icon: "box" },
      ]}
      columns={[
        { key: "number", header: "Sale", render: (row) => <strong>{row.number}</strong> },
        { key: "createdAt", header: "Date", render: (row) => formatDateTime(row.createdAt) },
        {
          key: "customer",
          header: "Customer",
          render: (row) => row.customerName ?? "Walk-in customer",
        },
        {
          key: "items",
          header: "Items",
          align: "right",
          render: (row) => row.items.reduce((sum, item) => sum + item.quantity, 0),
        },
        {
          key: "products",
          header: "Products",
          render: (row) => row.items.map((item) => `${item.name} ×${item.quantity}`).join(", "),
        },
        { key: "total", header: "Total", align: "right", render: (row) => formatMoney(row.totalCents, symbol) },
        {
          key: "method",
          header: "Method",
          render: (row) => row.payments.map((payment) => titleCase(payment.method)).join(", "),
        },
        {
          key: "status",
          header: "Status",
          render: (row) => (
            <Badge tone={row.status === "completed" ? "in-stock" : row.status === "refunded" ? "low-stock" : "slate"}>
              {titleCase(row.status)}
            </Badge>
          ),
        },
      ]}
      search={(row, term) =>
        `${row.number} ${row.customerName ?? ""} ${row.items.map((item) => item.name).join(" ")}`.toLowerCase().includes(term)
      }
      emptyMessage="No sales yet — complete one from the POS screen."
      rowKey={(row) => row.id}
    />
  );
}
