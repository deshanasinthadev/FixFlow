/** Reports page — business analytics (revenue, repairs, inventory value). */
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { expenseTotalCents, expensesInRange, grossProfitCents, lowStockProducts, rangeFor, receivablesCents, repairRevenueCents, salesInRange, salesRevenueCents, stockValueCents } from "../domain/calculations";
import { money } from "../components/RecordsView";

export function ReportsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const branchId = scope.branchId === "all" ? "all" : scope.branchId;
  const range = rangeFor("30d");
  const sales = salesInRange(db.sales, range, branchId);
  const repairs = inScope(db.repairs, scope);
  const expenses = expensesInRange(db.expenses, range, branchId);

  return (
    <RecordsView
      title="Reports"
      subtitle="Live business summaries computed from the database — no manual numbers."
      stats={[
        { label: "Revenue (30d)", value: money(salesRevenueCents(sales) + repairRevenueCents(db, range, branchId), symbol), tone: "blue", icon: "chart" },
        { label: "Active repairs", value: repairs.filter((repair) => repair.status !== "delivered" && repair.status !== "cancelled").length, tone: "purple", icon: "tool" },
        { label: "Sales (30d)", value: sales.length, tone: "cyan", icon: "sale" },
        { label: "Expenses (30d)", value: money(expenseTotalCents(expenses), symbol), tone: "amber", icon: "receipt" },
      ]}
      columns={[
        { key: "metric", header: "Metric", render: (row) => <strong>{row.metric}</strong> },
        { key: "detail", header: "Detail", render: (row) => row.detail },
        { key: "value", header: "Value", align: "right", render: (row) => row.value },
      ]}
      rows={[
        { metric: "Completed sales (30d)", detail: "All branches in scope", value: String(sales.length) },
        { metric: "Sales revenue (30d)", detail: "Sum of completed sale totals", value: money(salesRevenueCents(sales), symbol) },
        { metric: "Repair revenue (30d)", detail: "Labour + parts billed", value: money(repairRevenueCents(db, range, branchId), symbol) },
        { metric: "Gross profit (sales)", detail: "Sales revenue − cost of goods", value: money(grossProfitCents(sales), symbol) },
        { metric: "Operating expenses (30d)", detail: "Approved expenses", value: money(expenseTotalCents(expenses), symbol) },
        { metric: "Receivables", detail: "Unpaid invoice balances", value: money(receivablesCents(db, branchId), symbol) },
        { metric: "Inventory value", detail: "At cost price", value: money(stockValueCents(db, branchId), symbol) },
        { metric: "Low stock lines", detail: "At or below minimum level", value: String(lowStockProducts(db, branchId).length) },
        { metric: "Delivered repairs", detail: "All time", value: String(repairs.filter((repair) => repair.status === "delivered").length) },
      ]}
      rowKey={(row) => row.metric}
    />
  );
}
