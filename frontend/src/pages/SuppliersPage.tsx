/** Suppliers page — supplier directory (suppliers table). */
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { Badge } from "../components/ui";

export function SuppliersPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const rows = inScope(db.suppliers, scope);
  return (
    <RecordsView
      title="Suppliers"
      rows={rows}
      subtitle="Approved vendors for parts and services."
      stats={[
        { label: "Suppliers", value: rows.length, tone: "blue", icon: "truck" },
        { label: "Active", value: rows.filter((row) => row.isActive).length, tone: "purple", icon: "check" },
        {
          label: "Open orders",
          value: db.purchaseOrders.filter((order) => order.status === "sent" || order.status === "partial" || order.status === "draft").length,
          tone: "amber",
          icon: "file",
        },
        {
          label: "Units on order",
          value: db.purchaseOrders.reduce(
            (sum, order) => sum + order.items.reduce((inner, item) => inner + (item.quantityOrdered - item.quantityReceived), 0),
            0,
          ),
          tone: "cyan",
          icon: "box",
        },
      ]}
      columns={[
        { key: "name", header: "Supplier", render: (row) => <strong>{row.name}</strong> },
        { key: "contactPerson", header: "Contact", render: (row) => row.contactPerson ?? "—" },
        { key: "phone", header: "Phone", render: (row) => row.phone ?? "—" },
        { key: "email", header: "Email", render: (row) => row.email ?? "—" },
        { key: "paymentTerms", header: "Terms", render: (row) => row.paymentTerms ?? "—" },
        { key: "isActive", header: "Status", render: (row) => (row.isActive ? <Badge tone="in-stock">Active</Badge> : <Badge tone="slate">Inactive</Badge>) },
      ]}
      search={(row, term) => `${row.name} ${row.contactPerson ?? ""} ${row.email ?? ""} ${row.phone ?? ""}`.toLowerCase().includes(term)}
      emptyMessage="No suppliers recorded yet."
      rowKey={(row) => row.id}
    />
  );
}
