/** Warranties page — warranty register (warranties table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { Badge } from "../components/ui";
import { titleCase } from "../lib/format";
import { statusBadge } from "../components/RecordsView";

export function WarrantiesPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const rows = useMemo(
    () => inScope(db.warranties, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.warranties, scope],
  );

  return (
    <RecordsView
      title="Warranties"
      rows={rows}
      subtitle="Service, product and part warranties with their coverage windows."
      stats={[
        { label: "Warranties", value: rows.length, tone: "blue", icon: "shield" },
        { label: "Active", value: rows.filter((row) => row.status === "active").length, tone: "purple", icon: "check" },
        { label: "Expired", value: rows.filter((row) => row.status === "expired").length, tone: "amber", icon: "clock" },
        { label: "Open claims", value: db.warrantyClaims.filter((claim) => claim.status !== "closed" && claim.status !== "resolved").length, tone: "pink", icon: "alert" },
      ]}
      columns={[
        { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
        { key: "kind", header: "Kind", render: (row) => <Badge tone="slate">{titleCase(row.kind)}</Badge> },
        { key: "customerName", header: "Customer", render: (row) => row.customerName },
        { key: "productName", header: "Covers", render: (row) => row.productName ?? row.repairId ?? "—" },
        { key: "startDate", header: "Start", render: (row) => row.startDate },
        { key: "expiryDate", header: "Expiry", render: (row) => row.expiryDate },
        { key: "durationMonths", header: "Months", align: "right", render: (row) => row.durationMonths },
        { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
      ]}
      search={(row, term) => `${row.number} ${row.customerName} ${row.productName ?? ""}`.toLowerCase().includes(term)}
      emptyMessage="No warranties yet."
      rowKey={(row) => row.id}
    />
  );
}
