/** Branches page — branch directory (branches table). */
import { useDatabase } from "../app/store";
import { RecordsView } from "../components/RecordsView";
import { Badge } from "../components/ui";

export function BranchesPage() {
  const db = useDatabase();
  const userName = (id?: string) => (id ? db.users.find((user) => user.id === id)?.name ?? id : "—");
  return (
    <RecordsView
      title="Branches"
      rows={db.branches}
      subtitle="Business locations and their managers."
      stats={[
        { label: "Branches", value: db.branches.length, tone: "blue", icon: "branch" },
        { label: "Active", value: db.branches.filter((branch) => branch.isActive).length, tone: "purple", icon: "check" },
        { label: "Staff", value: db.users.filter((user) => user.role !== "customer").length, tone: "cyan", icon: "team" },
        { label: "Customers", value: db.customers.length, tone: "amber", icon: "users" },
      ]}
      columns={[
        { key: "code", header: "Code", render: (row) => <strong>{row.code}</strong> },
        { key: "name", header: "Branch", render: (row) => row.name },
        { key: "address", header: "Address", render: (row) => row.address },
        { key: "phone", header: "Phone", render: (row) => row.phone },
        { key: "managerId", header: "Manager", render: (row) => userName(row.managerId) },
        { key: "isActive", header: "Status", render: (row) => (row.isActive ? <Badge tone="in-stock">Active</Badge> : <Badge tone="slate">Inactive</Badge>) },
      ]}
      search={(row, term) => `${row.name} ${row.code} ${row.address}`.toLowerCase().includes(term)}
      rowKey={(row) => row.id}
    />
  );
}
