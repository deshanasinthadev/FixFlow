/** Customers page — customer directory + create-customer form (customers table). */
import { useMemo, useState } from "react";
import { useDatabase, useStore } from "../app/store";
import { RecordsView, inScope, useDataScope } from "../components/RecordsView";
import { Button, Field, Modal, Select, TextInput } from "../components/ui";
import { formatShortDate } from "../lib/format";
import { createCustomer } from "../services/salesService";
import { statusBadge } from "../components/RecordsView";

export function CustomersPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const { run, pushToast, can } = useStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "", branchId: "br-colombo" });
  const [error, setError] = useState("");

  const rows = useMemo(
    () =>
      inScope(db.customers, scope, { customerField: "id" }).slice().sort((a, b) => a.name.localeCompare(b.name)),
    [db.customers, scope],
  );

  const submit = async () => {
    const result = await run((draft, actor) => createCustomer(draft, form, actor));
    if (result.ok) {
      pushToast("success", `Customer ${result.value.name} registered.`);
      setOpen(false);
      setForm({ name: "", phone: "", email: "", address: "", branchId: "br-colombo" });
      setError("");
    } else {
      setError(result.error);
    }
  };

  return (
    <>
      <RecordsView
        title="Customers"
        rows={rows}
        subtitle="Everyone registered with the business, with contact details and device history."
        stats={[
          { label: "Customers", value: rows.length, tone: "blue", icon: "users" },
          { label: "With portal access", value: rows.filter((row) => row.portalUserId).length, tone: "purple", icon: "team" },
          { label: "Registered devices", value: db.devices.length, tone: "cyan", icon: "laptop" },
          { label: "Active", value: rows.filter((row) => row.status === "active").length, tone: "amber", icon: "check" },
        ]}
        actions={
          can("customers.edit") ? (
            <Button icon="plus" onClick={() => setOpen(true)}>
              New Customer
            </Button>
          ) : undefined
        }
        columns={[
          { key: "name", header: "Name", render: (row) => <strong>{row.name}</strong> },
          { key: "phone", header: "Phone", render: (row) => row.phone },
          { key: "email", header: "Email", render: (row) => row.email ?? "—" },
          { key: "address", header: "Address", render: (row) => row.address ?? "—" },
          {
            key: "homeBranchId",
            header: "Home branch",
            render: (row) => db.branches.find((branch) => branch.id === row.homeBranchId)?.name ?? row.homeBranchId,
          },
          { key: "registeredAt", header: "Registered", render: (row) => formatShortDate(row.registeredAt) },
          { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
        ]}
        search={(row, term) => `${row.name} ${row.phone} ${row.email ?? ""} ${row.address ?? ""}`.toLowerCase().includes(term)}
        emptyMessage="No customers match the current filters."
        rowKey={(row) => row.id}
      />
      <Modal
        open={open}
        title="Register customer"
        subtitle="Name and phone number are required; the customer can sign in to the portal later."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button kind="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button icon="check" onClick={submit}>
              Save customer
            </Button>
          </>
        }
      >
        <Field label="Full name" required>
          <TextInput value={form.name} onChange={(value) => setForm({ ...form, name: value })} placeholder="e.g. Nimal Perera" />
        </Field>
        <Field label="Phone" required>
          <TextInput type="tel" value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} placeholder="+94 77 123 4567" />
        </Field>
        <Field label="Email">
          <TextInput type="email" value={form.email} onChange={(value) => setForm({ ...form, email: value })} placeholder="name@example.com" />
        </Field>
        <Field label="Address">
          <TextInput value={form.address} onChange={(value) => setForm({ ...form, address: value })} placeholder="Street, city" />
        </Field>
        <Field label="Home branch" required>
          <Select
            value={form.branchId}
            onChange={(value) => setForm({ ...form, branchId: value })}
            options={db.branches.map((branch) => ({ value: branch.id, label: branch.name }))}
          />
        </Field>
        {error && <Field label=" " error={error}><span /></Field>}
      </Modal>
    </>
  );
}
