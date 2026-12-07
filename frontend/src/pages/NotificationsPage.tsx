/** Notifications page — system/user notifications (notifications table). */
import { useMemo } from "react";
import { useDatabase } from "../app/store";
import { RecordsView, useDataScope } from "../components/RecordsView";
import { Badge } from "../components/ui";
import { formatDateTime, formatShortDate, titleCase } from "../lib/format";

export function NotificationsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const rows = useMemo(
    () =>
      db.notifications
        .filter((notification) => {
          if (scope.branchId !== "all" && notification.audience.branchId && notification.audience.branchId !== scope.branchId) return false;
          return true;
        })
        .slice()
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.notifications, scope],
  );

  return (
    <RecordsView
      title="Notifications"
      rows={rows}
      subtitle="Operational alerts for stock, repairs, warranties and payments."
      stats={[
        { label: "Notifications", value: rows.length, tone: "blue", icon: "bell" },
        { label: "Stock alerts", value: rows.filter((row) => row.type === "low_stock" || row.type === "parts_available").length, tone: "purple", icon: "box" },
        { label: "Repair updates", value: rows.filter((row) => row.type.startsWith("repair")).length, tone: "cyan", icon: "tool" },
        { label: "Unread", value: rows.filter((row) => !row.readAt).length, tone: "amber", icon: "alert" },
      ]}
      columns={[
        { key: "createdAt", header: "When", render: (row) => formatDateTime(row.createdAt) },
        { key: "type", header: "Type", render: (row) => <Badge tone="slate">{titleCase(row.type.replace(/_/g, " "))}</Badge> },
        { key: "title", header: "Title", render: (row) => <strong>{row.title}</strong> },
        { key: "body", header: "Detail", render: (row) => row.body },
        {
          key: "audience",
          header: "Audience",
          render: (row) => (row.audience.role ? titleCase(row.audience.role) : row.audience.userId ?? row.audience.branchId ?? "all"),
        },
        { key: "readAt", header: "Read", render: (row) => (row.readAt ? formatShortDate(row.readAt) : <Badge tone="low-stock">Unread</Badge>) },
      ]}
      search={(row, term) => `${row.title} ${row.body} ${row.type}`.toLowerCase().includes(term)}
      emptyMessage="No notifications yet."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Organisation and admin                                             */
/* ------------------------------------------------------------------ */
