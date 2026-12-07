/** Devices page — devices registered against customers (devices table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { Badge } from "../components/ui";
import { formatShortDate, titleCase } from "../lib/format";

export function DevicesPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const customerName = (id: string) => db.customers.find((customer) => customer.id === id)?.name ?? id;
  const rows = useMemo(() => {
    const visibleCustomers = new Set(
      inScope(db.customers, scope, { customerField: "id" }).map((customer) => customer.id),
    );
    return db.devices
      .filter((device) => visibleCustomers.has(device.customerId))
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [db.devices, db.customers, scope]);

  return (
    <RecordsView
      title="Devices"
      rows={rows}
      subtitle="Customer devices registered at intake — the basis of every repair history."
      stats={[
        { label: "Devices", value: rows.length, tone: "blue", icon: "laptop" },
        { label: "Laptops", value: rows.filter((row) => row.category === "laptop").length, tone: "purple", icon: "laptop" },
        { label: "Mobiles", value: rows.filter((row) => row.category === "mobile").length, tone: "cyan", icon: "phone" },
        { label: "Other", value: rows.filter((row) => !["laptop", "mobile"].includes(row.category)).length, tone: "amber", icon: "box" },
      ]}
      columns={[
        { key: "category", header: "Category", render: (row) => <Badge tone="slate">{titleCase(row.category)}</Badge> },
        { key: "brand", header: "Brand", render: (row) => row.brand },
        { key: "model", header: "Model", render: (row) => <strong>{row.model}</strong> },
        { key: "serial", header: "Serial", render: (row) => row.serial ?? "—" },
        { key: "customerId", header: "Owner", render: (row) => customerName(row.customerId) },
        { key: "createdAt", header: "Registered", render: (row) => formatShortDate(row.createdAt) },
      ]}
      search={(row, term) => `${row.brand} ${row.model} ${row.serial ?? ""} ${customerName(row.customerId)}`.toLowerCase().includes(term)}
      emptyMessage="No devices recorded yet."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Finance                                                             */
/* ------------------------------------------------------------------ */
