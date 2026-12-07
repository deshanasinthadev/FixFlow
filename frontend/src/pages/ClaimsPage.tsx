/** Warranty Claims page — claims workflow (warranty_claims table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { formatShortDate } from "../lib/format";
import { statusBadge } from "../components/RecordsView";

export function ClaimsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const rows = useMemo(
    () => inScope(db.warrantyClaims, scope).slice().sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [db.warrantyClaims, scope],
  );

  return (
    <RecordsView
      title="Warranty Claims"
      rows={rows}
      subtitle="Claims raised against warranties, with inspection findings and resolution."
      stats={[
        { label: "Claims", value: rows.length, tone: "blue", icon: "alert" },
        { label: "Under inspection", value: rows.filter((row) => row.status === "under_inspection" || row.status === "submitted").length, tone: "purple", icon: "search" },
        { label: "Approved", value: rows.filter((row) => row.status === "approved" || row.status === "in_progress").length, tone: "cyan", icon: "check" },
        { label: "Resolved / closed", value: rows.filter((row) => row.status === "resolved" || row.status === "closed").length, tone: "amber", icon: "shield" },
      ]}
      columns={[
        { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
        { key: "warrantyId", header: "Warranty", render: (row) => db.warranties.find((warranty) => warranty.id === row.warrantyId)?.number ?? row.warrantyId },
        { key: "customerName", header: "Customer", render: (row) => row.customerName },
        { key: "reportedIssue", header: "Reported issue", render: (row) => row.reportedIssue },
        { key: "submittedAt", header: "Submitted", render: (row) => formatShortDate(row.submittedAt) },
        { key: "updatedAt", header: "Updated", render: (row) => formatShortDate(row.updatedAt) },
        { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
      ]}
      search={(row, term) => `${row.number} ${row.customerName} ${row.reportedIssue}`.toLowerCase().includes(term)}
      emptyMessage="No warranty claims yet."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Reports, notifications                                             */
/* ------------------------------------------------------------------ */
