/** Inventory page — current stock levels per product/branch (inventory_balances table). */
import { useDatabase } from "../app/store";
import { RecordsView, useDataScope } from "../components/RecordsView";
import { Badge } from "../components/ui";
import { lowStockProducts, onHandFor, stockValueCents } from "../domain/calculations";
import { money } from "../components/RecordsView";

export function InventoryPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const branchId = scope.branchId;
  const products = db.products.filter((product) => product.isActive);
  const low = lowStockProducts(db, branchId === "all" ? "all" : branchId);

  return (
    <RecordsView
      title="Inventory"
      rows={products}
      subtitle="Products and current stock levels for the active branch filter, with minimum stock thresholds."
      stats={[
        { label: "Products", value: products.length, tone: "blue", icon: "box" },
        { label: "Stock value", value: money(stockValueCents(db, branchId === "all" ? "all" : branchId), symbol), tone: "purple", icon: "wallet" },
        { label: "Low stock lines", value: low.length, tone: "amber", icon: "alert" },
        {
          label: "Out of stock",
          value: products.filter((product) => onHandFor(db, product.id, "br-colombo") + onHandFor(db, product.id, "br-kandy") === 0).length,
          tone: "pink",
          icon: "alert",
        },
      ]}
      columns={[
        { key: "sku", header: "SKU", render: (row) => row.sku },
        { key: "name", header: "Product", render: (row) => <strong>{row.name}</strong> },
        {
          key: "categoryId",
          header: "Category",
          render: (row) => db.categories.find((item) => item.id === row.categoryId)?.name ?? "—",
        },
        { key: "cost", header: "Cost", align: "right", render: (row) => money(row.costPriceCents, symbol) },
        { key: "price", header: "Price", align: "right", render: (row) => money(row.sellingPriceCents, symbol) },
        { key: "colombo", header: "Colombo 03", align: "right", render: (row) => onHandFor(db, row.id, "br-colombo") },
        { key: "kandy", header: "Kandy", align: "right", render: (row) => onHandFor(db, row.id, "br-kandy") },
        {
          key: "stock",
          header: "Status",
          render: (row) => {
            const total = onHandFor(db, row.id, "br-colombo") + onHandFor(db, row.id, "br-kandy");
            if (total === 0) return <Badge tone="low-stock">Out of stock</Badge>;
            if (total <= row.minStock) return <Badge tone="low-stock">Low stock</Badge>;
            return <Badge tone="in-stock">In stock</Badge>;
          },
        },
      ]}
      search={(row, term) =>
        `${row.sku} ${row.name} ${db.categories.find((item) => item.id === row.categoryId)?.name ?? ""}`
          .toLowerCase()
          .includes(term)
      }
      emptyMessage="No products match the current filters."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Stock movements                                                      */
/* ------------------------------------------------------------------ */
