/** Staff & Permissions page — staff accounts and roles (users table). */
import { useDatabase } from "../app/store";
import { RecordsView } from "../components/RecordsView";
import { Badge } from "../components/ui";
import { titleCase } from "../lib/format";

export function StaffPage() {
  const db = useDatabase();
  const rows = db.users.filter((user) => user.role !== "customer");
  return (
    <RecordsView
      title="Staff & Permissions"
      rows={rows}
      subtitle="Team accounts and the role that decides what each person can see and do."
      stats={[
        { label: "Staff accounts", value: rows.length, tone: "blue", icon: "team" },
        { label: "Technicians", value: rows.filter((row) => row.role === "technician").length, tone: "purple", icon: "tool" },
        { label: "Managers", value: rows.filter((row) => row.role === "manager").length, tone: "cyan", icon: "users" },
        { label: "Active", value: rows.filter((row) => row.isActive).length, tone: "amber", icon: "check" },
      ]}
      columns={[
        { key: "name", header: "Name", render: (row) => <strong>{row.name}</strong> },
        { key: "email", header: "Email", render: (row) => row.email },
        { key: "role", header: "Role", render: (row) => <Badge tone="slate">{titleCase(row.role)}</Badge> },
        {
          key: "branchId",
          header: "Branch",
          render: (row) => (row.branchId === "all" ? "All branches" : db.branches.find((branch) => branch.id === row.branchId)?.name ?? row.branchId),
        },
        { key: "phone", header: "Phone", render: (row) => row.phone ?? "—" },
        { key: "isActive", header: "Status", render: (row) => (row.isActive ? <Badge tone="in-stock">Active</Badge> : <Badge tone="slate">Disabled</Badge>) },
      ]}
      search={(row, term) => `${row.name} ${row.email} ${row.role}`.toLowerCase().includes(term)}
      rowKey={(row) => row.id}
    />
  );
}
