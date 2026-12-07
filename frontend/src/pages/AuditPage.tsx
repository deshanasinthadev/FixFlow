/** Audit Logs page — who did what, when (audit_logs table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { Badge } from "../components/ui";
import { formatDateTime, titleCase } from "../lib/format";

export function AuditPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const rows = useMemo(
    () =>
      inScope(db.auditLogs, scope)
        .slice()
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.auditLogs, scope],
  );

  return (
    <RecordsView
      title="Audit Logs"
      rows={rows}
      subtitle="Who changed what and when — every business action is recorded."
      stats={[
        { label: "Entries", value: rows.length, tone: "blue", icon: "history" },
        { label: "Repair actions", value: rows.filter((row) => row.entityType === "repair").length, tone: "purple", icon: "tool" },
        { label: "Money actions", value: rows.filter((row) => ["invoice", "payment", "sale", "refund"].includes(row.entityType)).length, tone: "cyan", icon: "wallet" },
        { label: "Stock actions", value: rows.filter((row) => ["stockMovement", "purchaseOrder"].includes(row.entityType)).length, tone: "amber", icon: "package" },
      ]}
      columns={[
        { key: "createdAt", header: "When", render: (row) => formatDateTime(row.createdAt) },
        { key: "actorName", header: "Actor", render: (row) => <strong>{row.actorName}</strong> },
        { key: "actorRole", header: "Role", render: (row) => <Badge tone="slate">{titleCase(row.actorRole)}</Badge> },
        { key: "action", header: "Action", render: (row) => row.action },
        { key: "entityType", header: "Entity", render: (row) => `${row.entityType} ${row.entityId}` },
        { key: "summary", header: "Summary", render: (row) => row.summary },
      ]}
      search={(row, term) => `${row.actorName} ${row.action} ${row.entityType} ${row.summary}`.toLowerCase().includes(term)}
      emptyMessage="No audit entries yet."
      rowKey={(row) => row.id}
    />
  );
}
