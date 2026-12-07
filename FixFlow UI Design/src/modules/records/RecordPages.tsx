/**
 * Data modules — every sidebar screen backed by the MySQL database.
 *
 * Each page reads its rows from the store (loaded from /api/state, which is
 * assembled from the MySQL tables) and applies role/branch/customer scoping.
 * The layout reuses the existing design system (cards, tables, badges).
 */
import { useMemo, useState, type ReactNode } from "react";
import { formatDateTime, formatMoney, formatShortDate, titleCase } from "../../utils/format";
import {
  Badge,
  Button,
  Field,
  Modal,
  Select,
  TextArea,
  TextInput,
} from "../../components/ui";
import { useDatabase, useStore } from "../../app/store";
import {
  costOfGoodsCents,
  expenseTotalCents,
  expensesInRange,
  grossProfitCents,
  invoiceBalance,
  lowStockProducts,
  onHandFor,
  rangeFor,
  receivablesCents,
  repairRevenueCents,
  salesInRange,
  salesRevenueCents,
  stockValueCents,
} from "../../domain/calculations";
import { createCustomer, requestRefund } from "../../services/salesService";
import { RecordsView, inScope, useDataScope } from "./shared";

function money(centsValue: number, symbol: string): string {
  return formatMoney(centsValue, symbol);
}

const STATUS_TONE: Record<string, string> = {
  active: "in-stock",
  expired: "low-stock",
  void: "slate",
  received: "in-stock",
  partial: "low-stock",
  sent: "in-stock",
  draft: "slate",
  cancelled: "slate",
  approved: "in-stock",
  rejected: "low-stock",
  pending: "low-stock",
  processed: "in-stock",
  requested: "low-stock",
  submitted: "low-stock",
  under_inspection: "low-stock",
  in_progress: "in-stock",
  resolved: "in-stock",
  closed: "slate",
  paid: "in-stock",
  issued: "in-stock",
  partially_paid: "low-stock",
  overdue: "low-stock",
  open: "in-stock",
};

function statusBadge(status: string): ReactNode {
  return <Badge tone={STATUS_TONE[status] ?? "slate"}>{titleCase(status.replace(/_/g, " "))}</Badge>;
}

/* ------------------------------------------------------------------ */
/* Inventory                                                            */
/* ------------------------------------------------------------------ */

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

export function MovementsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const productName = (id: string) => db.products.find((product) => product.id === id)?.name ?? id;
  const userName = (id: string) => db.users.find((user) => user.id === id)?.name ?? id;
  const rows = useMemo(
    () =>
      inScope(db.stockMovements, scope)
        .slice()
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.stockMovements, scope],
  );
  const net = rows.reduce((sum, row) => sum + row.quantity, 0);

  return (
    <RecordsView
      title="Stock Movements"
      rows={rows}
      subtitle="Every stock change with its source document, newest first."
      stats={[
        { label: "Movements", value: rows.length, tone: "blue", icon: "package" },
        { label: "Net unit change", value: `${net > 0 ? "+" : ""}${net}`, tone: "purple", icon: "chart" },
        { label: "Purchases in", value: rows.filter((row) => row.quantity > 0).length, tone: "cyan", icon: "truck" },
        { label: "Issues out", value: rows.filter((row) => row.quantity < 0).length, tone: "amber", icon: "sale" },
      ]}
      columns={[
        { key: "createdAt", header: "When", render: (row) => formatDateTime(row.createdAt) },
        { key: "product", header: "Product", render: (row) => <strong>{productName(row.productId)}</strong> },
        { key: "type", header: "Type", render: (row) => <Badge tone="slate">{titleCase(row.type.replace(/_/g, " "))}</Badge> },
        { key: "quantity", header: "Qty", align: "right", render: (row) => `${row.quantity > 0 ? "+" : ""}${row.quantity}` },
        { key: "balanceAfter", header: "Balance after", align: "right", render: (row) => row.balanceAfter },
        { key: "reference", header: "Reference", render: (row) => `${titleCase(row.reference.type.replace(/_/g, " "))} ${row.reference.id}` },
        { key: "userId", header: "By", render: (row) => userName(row.userId) },
      ]}
      search={(row, term) => `${productName(row.productId)} ${row.type} ${row.reference.id} ${userName(row.userId)}`.toLowerCase().includes(term)}
      emptyMessage="No stock movements recorded yet."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Suppliers and purchasing                                           */
/* ------------------------------------------------------------------ */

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

export function PurchaseOrdersPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const rows = useMemo(
    () => inScope(db.purchaseOrders, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.purchaseOrders, scope],
  );

  return (
    <RecordsView
      title="Purchase Orders"
      rows={rows}
      subtitle="Orders placed with suppliers, newest first."
      stats={[
        { label: "Orders", value: rows.length, tone: "blue", icon: "file" },
        { label: "Received", value: rows.filter((row) => row.status === "received").length, tone: "purple", icon: "check" },
        { label: "In transit / partial", value: rows.filter((row) => row.status === "sent" || row.status === "partial").length, tone: "amber", icon: "package" },
        { label: "Committed spend", value: money(rows.reduce((sum, row) => sum + row.subtotalCents, 0), symbol), tone: "cyan", icon: "wallet" },
      ]}
      columns={[
        { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
        { key: "supplierName", header: "Supplier", render: (row) => row.supplierName },
        { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
        {
          key: "items",
          header: "Units",
          align: "right",
          render: (row) => `${row.items.reduce((sum, item) => sum + item.quantityReceived, 0)}/${row.items.reduce((sum, item) => sum + item.quantityOrdered, 0)}`,
        },
        { key: "subtotal", header: "Total", align: "right", render: (row) => money(row.subtotalCents, symbol) },
        { key: "expectedAt", header: "Expected", render: (row) => row.expectedAt ?? "—" },
        { key: "createdAt", header: "Created", render: (row) => formatShortDate(row.createdAt) },
      ]}
      search={(row, term) => `${row.number} ${row.supplierName} ${row.supplierInvoiceNo ?? ""}`.toLowerCase().includes(term)}
      emptyMessage="No purchase orders yet."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Customers and devices                                              */
/* ------------------------------------------------------------------ */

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

export function FinancePage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const branchId = scope.branchId === "all" ? "all" : scope.branchId;
  const range = rangeFor("30d");
  const sales = salesInRange(db.sales, range, branchId);
  const expenses = expensesInRange(db.expenses, range, branchId);
  const revenue = salesRevenueCents(sales) + repairRevenueCents(db, range, branchId);
  const cogs = costOfGoodsCents(sales);
  const gross = grossProfitCents(sales) + repairRevenueCents(db, range, branchId) - cogs;
  const expenseTotal = expenseTotalCents(expenses);
  const net = revenue - cogs - expenseTotal;

  return (
    <RecordsView
      title="Finance"
      subtitle="Profit and loss for the last 30 days, computed live from sales, repairs and expenses."
      stats={[
        { label: "Revenue (30d)", value: money(revenue, symbol), tone: "blue", icon: "wallet" },
        { label: "Gross profit", value: money(gross, symbol), tone: "purple", icon: "chart" },
        { label: "Expenses (30d)", value: money(expenseTotal, symbol), tone: "amber", icon: "receipt" },
        { label: "Net (30d)", value: money(net, symbol), tone: net >= 0 ? "cyan" : "pink", icon: "cash" },
      ]}
      columns={[
        { key: "line", header: "Profit & loss line", render: (row) => <strong>{row.line}</strong> },
        { key: "basis", header: "Basis", render: (row) => row.basis },
        { key: "amount", header: "Amount (30d)", align: "right", render: (row) => money(row.amount, symbol) },
      ]}
      rows={[
        { line: "Counter sales", basis: `${sales.length} completed sales`, amount: salesRevenueCents(sales) },
        { line: "Repair revenue", basis: "Labour + parts billed on repairs", amount: repairRevenueCents(db, range, branchId) },
        { line: "Cost of goods sold", basis: "Unit costs captured at sale time", amount: -cogs },
        { line: "Operating expenses", basis: `${expenses.length} approved expenses`, amount: -expenseTotal },
        { line: "Net profit", basis: "Revenue − COGS − expenses", amount: net },
      ]}
      rowKey={(row) => row.line}
    />
  );
}

export function ExpensesPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const userName = (id: string) => db.users.find((user) => user.id === id)?.name ?? id;
  const rows = useMemo(
    () => inScope(db.expenses, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.expenses, scope],
  );

  return (
    <RecordsView
      title="Expenses"
      rows={rows}
      subtitle="Operating costs with category, vendor and approval status."
      stats={[
        { label: "Expenses", value: rows.length, tone: "blue", icon: "receipt" },
        { label: "Total value", value: money(expenseTotalCents(rows), symbol), tone: "purple", icon: "wallet" },
        { label: "Approved", value: rows.filter((row) => row.status === "approved").length, tone: "cyan", icon: "check" },
        { label: "Pending", value: rows.filter((row) => row.status === "pending").length, tone: "amber", icon: "clock" },
      ]}
      columns={[
        { key: "incurredAt", header: "Date", render: (row) => formatShortDate(row.incurredAt) },
        { key: "category", header: "Category", render: (row) => <Badge tone="slate">{titleCase(row.category)}</Badge> },
        { key: "description", header: "Description", render: (row) => <strong>{row.description}</strong> },
        { key: "vendor", header: "Vendor", render: (row) => row.vendor ?? "—" },
        { key: "amount", header: "Amount", align: "right", render: (row) => money(row.amountCents, symbol) },
        { key: "method", header: "Method", render: (row) => titleCase(row.method) },
        { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
        { key: "createdByUserId", header: "Recorded by", render: (row) => userName(row.createdByUserId) },
      ]}
      search={(row, term) => `${row.description} ${row.category} ${row.vendor ?? ""}`.toLowerCase().includes(term)}
      emptyMessage="No expenses recorded yet."
      rowKey={(row) => row.id}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Invoices, payments, returns                                        */
/* ------------------------------------------------------------------ */

export function InvoicesPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const rows = useMemo(
    () => inScope(db.invoices, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.invoices, scope],
  );
  const outstanding = rows.reduce((sum, row) => sum + invoiceBalance(row, db.payments).balance, 0);

  return (
    <RecordsView
      title="Invoices"
      rows={rows}
      subtitle="Issued invoices with live payment status."
      stats={[
        { label: "Invoices", value: rows.length, tone: "blue", icon: "file" },
        { label: "Invoiced total", value: money(rows.reduce((sum, row) => sum + row.totalCents, 0), symbol), tone: "purple", icon: "wallet" },
        { label: "Outstanding", value: money(outstanding, symbol), tone: "amber", icon: "clock" },
        { label: "Paid", value: rows.filter((row) => row.status === "paid").length, tone: "cyan", icon: "check" },
      ]}
      columns={[
        { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
        { key: "customerName", header: "Customer", render: (row) => row.customerName },
        { key: "createdAt", header: "Issued", render: (row) => formatShortDate(row.createdAt) },
        { key: "dueAt", header: "Due", render: (row) => row.dueAt ?? "—" },
        { key: "total", header: "Total", align: "right", render: (row) => money(row.totalCents, symbol) },
        { key: "paid", header: "Paid", align: "right", render: (row) => money(invoiceBalance(row, db.payments).paid, symbol) },
        { key: "balance", header: "Balance", align: "right", render: (row) => money(invoiceBalance(row, db.payments).balance, symbol) },
        { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
      ]}
      search={(row, term) => `${row.number} ${row.customerName}`.toLowerCase().includes(term)}
      emptyMessage="No invoices yet."
      rowKey={(row) => row.id}
    />
  );
}

export function PaymentsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const userName = (id: string) => db.users.find((user) => user.id === id)?.name ?? id;
  const rows = useMemo(
    () => inScope(db.payments, scope).slice().sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()),
    [db.payments, scope],
  );

  return (
    <RecordsView
      title="Payments"
      rows={rows}
      subtitle="Money received against invoices, with method and the staff member who recorded it."
      stats={[
        { label: "Payments", value: rows.length, tone: "blue", icon: "card" },
        { label: "Total received", value: money(rows.reduce((sum, row) => sum + row.amountCents, 0), symbol), tone: "purple", icon: "wallet" },
        { label: "Cash", value: money(rows.filter((row) => row.method === "cash").reduce((sum, row) => sum + row.amountCents, 0), symbol), tone: "cyan", icon: "cash" },
        { label: "Card / bank", value: money(rows.filter((row) => row.method !== "cash").reduce((sum, row) => sum + row.amountCents, 0), symbol), tone: "amber", icon: "card" },
      ]}
      columns={[
        { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
        { key: "receivedAt", header: "Received", render: (row) => formatDateTime(row.receivedAt) },
        { key: "invoiceId", header: "Invoice", render: (row) => db.invoices.find((invoice) => invoice.id === row.invoiceId)?.number ?? row.invoiceId },
        {
          key: "customerId",
          header: "Customer",
          render: (row) => db.customers.find((customer) => customer.id === row.customerId)?.name ?? row.customerId,
        },
        { key: "method", header: "Method", render: (row) => titleCase(row.method) },
        { key: "amount", header: "Amount", align: "right", render: (row) => money(row.amountCents, symbol) },
        { key: "receivedByUserId", header: "Recorded by", render: (row) => userName(row.receivedByUserId) },
      ]}
      search={(row, term) => `${row.number} ${row.method}`.toLowerCase().includes(term)}
      emptyMessage="No payments recorded yet."
      rowKey={(row) => row.id}
    />
  );
}

export function ReturnsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const { run, pushToast, can } = useStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ saleId: "", amount: "", reason: "", method: "cash" as "cash" | "card" | "bank" | "other" });
  const [error, setError] = useState("");

  const rows = useMemo(
    () => inScope(db.refunds, scope).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.refunds, scope],
  );

  const submit = async () => {
    const sale = db.sales.find((item) => item.id === form.saleId);
    if (!sale) {
      setError("Select the sale being returned.");
      return;
    }
    const amountCents = Math.round(Number(form.amount) * 100);
    const result = await run((draft, actor) =>
      requestRefund(
        draft,
        {
          saleId: sale.id,
          amountCents: Number.isFinite(amountCents) ? amountCents : 0,
          reason: form.reason,
          method: form.method,
          items: sale.items.map((item) => ({ productId: item.productId, quantity: item.quantity, restock: true })),
        },
        actor,
      ),
    );
    if (result.ok) {
      pushToast("success", `Return ${result.value.number} requested.`);
      setOpen(false);
      setForm({ saleId: "", amount: "", reason: "", method: "cash" });
      setError("");
    } else {
      setError(result.error);
    }
  };

  return (
    <>
      <RecordsView
        title="Returns & Refunds"
        rows={rows}
        subtitle="Customer returns, refund approvals and restocking decisions."
        stats={[
          { label: "Requests", value: rows.length, tone: "blue", icon: "transfer" },
          { label: "Processed", value: rows.filter((row) => row.status === "processed").length, tone: "purple", icon: "check" },
          {
            label: "Refunded value",
            value: money(rows.filter((row) => row.status === "processed" || row.status === "approved").reduce((sum, row) => sum + row.amountCents, 0), symbol),
            tone: "cyan",
            icon: "wallet",
          },
          { label: "Awaiting approval", value: rows.filter((row) => row.status === "requested").length, tone: "amber", icon: "clock" },
        ]}
        actions={
          can("pos.refund") ? (
            <Button icon="plus" onClick={() => setOpen(true)}>
              Request return
            </Button>
          ) : undefined
        }
        columns={[
          { key: "number", header: "Number", render: (row) => <strong>{row.number}</strong> },
          { key: "createdAt", header: "Requested", render: (row) => formatShortDate(row.createdAt) },
          {
            key: "saleId",
            header: "Against",
            render: (row) => db.sales.find((sale) => sale.id === row.saleId)?.number ?? row.invoiceId ?? "—",
          },
          {
            key: "customerId",
            header: "Customer",
            render: (row) => db.customers.find((customer) => customer.id === row.customerId)?.name ?? "Walk-in",
          },
          { key: "amount", header: "Amount", align: "right", render: (row) => money(row.amountCents, symbol) },
          { key: "reason", header: "Reason", render: (row) => row.reason },
          { key: "method", header: "Method", render: (row) => titleCase(row.method) },
          { key: "status", header: "Status", render: (row) => statusBadge(row.status) },
        ]}
        search={(row, term) => `${row.number} ${row.reason}`.toLowerCase().includes(term)}
        emptyMessage="No returns or refunds yet."
        rowKey={(row) => row.id}
      />
      <Modal
        open={open}
        title="Request a return"
        subtitle="Returns are approved by a manager before money moves."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button kind="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button icon="check" onClick={submit}>
              Submit request
            </Button>
          </>
        }
      >
        <Field label="Sale" required>
          <Select
            value={form.saleId}
            onChange={(value) => {
              const sale = db.sales.find((item) => item.id === value);
              setForm({ ...form, saleId: value, amount: sale ? (sale.totalCents / 100).toFixed(2) : form.amount });
            }}
            options={[
              { value: "", label: "Select a completed sale…" },
              ...db.sales
                .slice()
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .slice(0, 40)
                .map((sale) => ({ value: sale.id, label: `${sale.number} — ${sale.customerName ?? "Walk-in"} (${money(sale.totalCents, symbol)})` })),
            ]}
          />
        </Field>
        <Field label="Refund amount (LKR)" required>
          <TextInput type="number" value={form.amount} onChange={(value) => setForm({ ...form, amount: value })} placeholder="0.00" />
        </Field>
        <Field label="Refund method" required>
          <Select
            value={form.method}
            onChange={(value) => setForm({ ...form, method: value as typeof form.method })}
            options={[
              { value: "cash", label: "Cash" },
              { value: "card", label: "Card" },
              { value: "bank", label: "Bank transfer" },
              { value: "other", label: "Other" },
            ]}
          />
        </Field>
        <Field label="Reason" required>
          <TextArea value={form.reason} onChange={(value) => setForm({ ...form, reason: value })} rows={3} placeholder="Why is the customer returning this?" />
        </Field>
        {error && <Field label=" " error={error}><span /></Field>}
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Warranties and claims                                              */
/* ------------------------------------------------------------------ */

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

export function ReportsPage() {
  const db = useDatabase();
  const scope = useDataScope();
  const symbol = db.business.currencySymbol;
  const branchId = scope.branchId === "all" ? "all" : scope.branchId;
  const range = rangeFor("30d");
  const sales = salesInRange(db.sales, range, branchId);
  const repairs = inScope(db.repairs, scope);
  const expenses = expensesInRange(db.expenses, range, branchId);

  return (
    <RecordsView
      title="Reports"
      subtitle="Live business summaries computed from the database — no manual numbers."
      stats={[
        { label: "Revenue (30d)", value: money(salesRevenueCents(sales) + repairRevenueCents(db, range, branchId), symbol), tone: "blue", icon: "chart" },
        { label: "Active repairs", value: repairs.filter((repair) => repair.status !== "delivered" && repair.status !== "cancelled").length, tone: "purple", icon: "tool" },
        { label: "Sales (30d)", value: sales.length, tone: "cyan", icon: "sale" },
        { label: "Expenses (30d)", value: money(expenseTotalCents(expenses), symbol), tone: "amber", icon: "receipt" },
      ]}
      columns={[
        { key: "metric", header: "Metric", render: (row) => <strong>{row.metric}</strong> },
        { key: "detail", header: "Detail", render: (row) => row.detail },
        { key: "value", header: "Value", align: "right", render: (row) => row.value },
      ]}
      rows={[
        { metric: "Completed sales (30d)", detail: "All branches in scope", value: String(sales.length) },
        { metric: "Sales revenue (30d)", detail: "Sum of completed sale totals", value: money(salesRevenueCents(sales), symbol) },
        { metric: "Repair revenue (30d)", detail: "Labour + parts billed", value: money(repairRevenueCents(db, range, branchId), symbol) },
        { metric: "Gross profit (sales)", detail: "Sales revenue − cost of goods", value: money(grossProfitCents(sales), symbol) },
        { metric: "Operating expenses (30d)", detail: "Approved expenses", value: money(expenseTotalCents(expenses), symbol) },
        { metric: "Receivables", detail: "Unpaid invoice balances", value: money(receivablesCents(db, branchId), symbol) },
        { metric: "Inventory value", detail: "At cost price", value: money(stockValueCents(db, branchId), symbol) },
        { metric: "Low stock lines", detail: "At or below minimum level", value: String(lowStockProducts(db, branchId).length) },
        { metric: "Delivered repairs", detail: "All time", value: String(repairs.filter((repair) => repair.status === "delivered").length) },
      ]}
      rowKey={(row) => row.metric}
    />
  );
}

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

export function SettingsPage() {
  const db = useDatabase();
  return (
    <RecordsView
      title="Settings"
      subtitle="Business profile, numbering and warranty defaults used across every document."
      columns={[
        { key: "setting", header: "Setting", render: (row) => <strong>{row.setting}</strong> },
        { key: "value", header: "Value", render: (row) => row.value },
      ]}
      rows={[
        { setting: "Business name", value: db.business.name },
        { setting: "Tagline", value: db.business.tagline },
        { setting: "Address", value: db.business.address },
        { setting: "Phone", value: db.business.phone },
        { setting: "Email", value: db.business.email },
        { setting: "Registration no", value: db.business.registrationNo },
        { setting: "Currency", value: `${db.business.currency} (${db.business.currencySymbol})` },
        { setting: "Locale / timezone", value: `${db.business.locale} · ${db.business.timezone}` },
        { setting: "Tax", value: db.business.taxEnabled ? `${db.business.taxLabel} ${db.business.taxRatePercent}%` : "Disabled" },
        {
          setting: "Default warranty",
          value: `Repairs ${db.business.defaultWarranty.repairMonths} months · products ${db.business.defaultWarranty.productMonths} months · parts ${db.business.defaultWarranty.partMonths} months`,
        },
        {
          setting: "Document numbering",
          value: Object.entries(db.business.numbering)
            .map(([key, prefix]) => `${key}: ${prefix}-YYYY-######`)
            .join(" · "),
        },
        {
          setting: "Payment methods",
          value: db.business.paymentMethods
            .filter((method) => method.enabled)
            .map((method) => method.label)
            .join(", "),
        },
        { setting: "Receipt footer", value: db.business.receiptFooter },
      ]}
      rowKey={(row) => row.setting}
    />
  );
}
