/** Finance page — profit & loss summary from sales, repairs and expenses. */
import { useDatabase } from "../app/store";
import { RecordsView, useDataScope } from "../components/RecordsView";
import { costOfGoodsCents, expenseTotalCents, expensesInRange, grossProfitCents, rangeFor, repairRevenueCents, salesInRange, salesRevenueCents } from "../domain/calculations";
import { money } from "../components/RecordsView";

export function FinancePage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const branchId = scope.branchId === "all" ? "all" : scope.branchId;
  const range = rangeFor("30d");
  const sales = salesInRange(db.sales, range, branchId);
  const expenses = expensesInRange(db.expenses, range, branchId);
  const revenue = salesRevenueCents(sales) + repairRevenueCents(db, range, branchId);
  const cogs = costOfGoodsCents(sales);
  const gross = grossProfitCents(sales) + repairRevenueCents(db, range, branchId) - cogs;
  const expenseTotal = expenseTotalCents(expenses);
  const net = revenue - cogs - expenseTotal;

  return (
    <RecordsView
      title="Finance"
      subtitle="Profit and loss for the last 30 days, computed live from sales, repairs and expenses."
      stats={[
        { label: "Revenue (30d)", value: money(revenue, symbol), tone: "blue", icon: "wallet" },
        { label: "Gross profit", value: money(gross, symbol), tone: "purple", icon: "chart" },
        { label: "Expenses (30d)", value: money(expenseTotal, symbol), tone: "amber", icon: "receipt" },
        { label: "Net (30d)", value: money(net, symbol), tone: net >= 0 ? "cyan" : "pink", icon: "cash" },
      ]}
      columns={[
        { key: "line", header: "Profit & loss line", render: (row) => <strong>{row.line}</strong> },
        { key: "basis", header: "Basis", render: (row) => row.basis },
        { key: "amount", header: "Amount (30d)", align: "right", render: (row) => money(row.amount, symbol) },
      ]}
      rows={[
        { line: "Counter sales", basis: `${sales.length} completed sales`, amount: salesRevenueCents(sales) },
        { line: "Repair revenue", basis: "Labour + parts billed on repairs", amount: repairRevenueCents(db, range, branchId) },
        { line: "Cost of goods sold", basis: "Unit costs captured at sale time", amount: -cogs },
        { line: "Operating expenses", basis: `${expenses.length} approved expenses`, amount: -expenseTotal },
        { line: "Net profit", basis: "Revenue − COGS − expenses", amount: net },
      ]}
      rowKey={(row) => row.line}
    />
  );
}
