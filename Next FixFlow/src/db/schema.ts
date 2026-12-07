import { mysqlTable, int, text, timestamp, boolean, decimal, json, varchar } from "drizzle-orm/mysql-core";
const numeric = (name: string) => decimal(name, { precision: 14, scale: 2 });

export const users = mysqlTable("users", {
  id: int("id").primaryKey().autoincrement(),
  name: text("name").notNull(),
  email: varchar("email", { length: 254 }).notNull(),
  phone: text("phone"),
  role: varchar("role", { length: 100 }).notNull().default("technician"),
  avatar: text("avatar"),
  active: boolean("active").default(true),
  completedJobs: int("completed_jobs").default(0),
  activeJobs: int("active_jobs").default(0),
  revenue: numeric("revenue").default("0"),
  rating: numeric("rating").default("4.5"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const customers = mysqlTable("customers", {
  id: int("id").primaryKey().autoincrement(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  email: varchar("email", { length: 254 }),
  address: text("address"),
  totalSpent: numeric("total_spent").default("0"),
  outstanding: numeric("outstanding").default("0"),
  repairsCount: int("repairs_count").default(0),
  purchasesCount: int("purchases_count").default(0),
  lastVisit: timestamp("last_visit").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const devices = mysqlTable("devices", {
  id: int("id").primaryKey().autoincrement(),
  customerId: int("customer_id"),
  type: text("type"),
  brand: text("brand"),
  model: text("model"),
  serial: text("serial"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const repairs = mysqlTable("repairs", {
  id: int("id").primaryKey().autoincrement(),
  jobId: varchar("job_id", { length: 254 }).notNull(),
  customerId: int("customer_id"),
  customerName: text("customer_name"),
  customerPhone: text("customer_phone"),
  deviceType: text("device_type"),
  brand: text("brand"),
  model: text("model"),
  serial: text("serial"),
  issue: text("issue"),
  condition: text("condition"),
  accessories: text("accessories"),
  priority: varchar("priority", { length: 100 }).default("Medium"),
  status: varchar("status", { length: 100 }).default("Received"),
  technicianId: int("technician_id"),
  technicianName: text("technician_name"),
  labourCost: numeric("labour_cost").default("0"),
  partsCost: numeric("parts_cost").default("0"),
  discount: numeric("discount").default("0"),
  estimatedTotal: numeric("estimated_total").default("0"),
  diagnosis: text("diagnosis"),
  dueDate: timestamp("due_date"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const repairParts = mysqlTable("repair_parts", {
  id: int("id").primaryKey().autoincrement(),
  repairId: int("repair_id"),
  productId: int("product_id"),
  productName: text("product_name"),
  qty: int("qty").default(1),
  cost: numeric("cost").default("0"),
  price: numeric("price").default("0"),
  warranty: text("warranty"),
});

export const repairActivity = mysqlTable("repair_activity", {
  id: int("id").primaryKey().autoincrement(),
  repairId: int("repair_id"),
  action: text("action"),
  description: text("description"),
  user: text("user"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const quotations = mysqlTable("quotations", {
  id: int("id").primaryKey().autoincrement(),
  quoteId: varchar("quote_id", { length: 254 }),
  customerId: int("customer_id"),
  customerName: text("customer_name"),
  repairId: int("repair_id"),
  deviceInfo: text("device_info"),
  problem: text("problem"),
  items: json("items"),
  labour: numeric("labour").default("0"),
  charges: numeric("charges").default("0"),
  discount: numeric("discount").default("0"),
  total: numeric("total").default("0"),
  status: varchar("status", { length: 100 }).default("Draft"),
  validUntil: timestamp("valid_until"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const products = mysqlTable("products", {
  id: int("id").primaryKey().autoincrement(),
  name: text("name").notNull(),
  sku: varchar("sku", { length: 254 }),
  barcode: varchar("barcode", { length: 254 }),
  category: text("category"),
  brand: text("brand"),
  model: text("model"),
  supplierId: int("supplier_id"),
  supplierName: text("supplier_name"),
  costPrice: numeric("cost_price").default("0"),
  sellingPrice: numeric("selling_price").default("0"),
  stock: int("stock").default(0),
  minStock: int("min_stock").default(5),
  warrantyPeriod: text("warranty_period"),
  image: text("image"),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const stockMovements = mysqlTable("stock_movements", {
  id: int("id").primaryKey().autoincrement(),
  productId: int("product_id"),
  productName: text("product_name"),
  type: text("type"),
  qty: int("qty"),
  reference: text("reference"),
  user: text("user"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const suppliers = mysqlTable("suppliers", {
  id: int("id").primaryKey().autoincrement(),
  name: text("name").notNull(),
  contact: text("contact"),
  email: varchar("email", { length: 254 }),
  phone: text("phone"),
  address: text("address"),
  outstanding: numeric("outstanding").default("0"),
  totalPurchases: numeric("total_purchases").default("0"),
  lastPurchase: timestamp("last_purchase"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const purchases = mysqlTable("purchases", {
  id: int("id").primaryKey().autoincrement(),
  purchaseId: varchar("purchase_id", { length: 254 }),
  supplierId: int("supplier_id"),
  supplierName: text("supplier_name"),
  items: json("items"),
  total: numeric("total").default("0"),
  paymentStatus: varchar("payment_status", { length: 100 }).default("Pending"),
  status: varchar("status", { length: 100 }).default("Draft"),
  date: timestamp("date").defaultNow(),
});

export const invoices = mysqlTable("invoices", {
  id: int("id").primaryKey().autoincrement(),
  invoiceNo: varchar("invoice_no", { length: 254 }),
  customerId: int("customer_id"),
  customerName: text("customer_name"),
  repairId: int("repair_id"),
  type: varchar("type", { length: 100 }).default("Sale"),
  items: json("items"),
  subtotal: numeric("subtotal").default("0"),
  discount: numeric("discount").default("0"),
  tax: numeric("tax").default("0"),
  total: numeric("total").default("0"),
  paid: numeric("paid").default("0"),
  balance: numeric("balance").default("0"),
  paymentMethod: text("payment_method"),
  status: varchar("status", { length: 100 }).default("Pending"),
  date: timestamp("date").defaultNow(),
});

export const payments = mysqlTable("payments", {
  id: int("id").primaryKey().autoincrement(),
  paymentId: varchar("payment_id", { length: 254 }),
  invoiceId: int("invoice_id"),
  invoiceNo: varchar("invoice_no", { length: 254 }),
  customerId: int("customer_id"),
  customerName: text("customer_name"),
  amount: numeric("amount").default("0"),
  method: text("method"),
  status: varchar("status", { length: 100 }).default("Completed"),
  date: timestamp("date").defaultNow(),
});

export const expenses = mysqlTable("expenses", {
  id: int("id").primaryKey().autoincrement(),
  expenseId: varchar("expense_id", { length: 254 }),
  category: text("category"),
  description: text("description"),
  amount: numeric("amount").default("0"),
  date: timestamp("date").defaultNow(),
  method: text("method"),
  addedBy: text("added_by"),
});

export const warranties = mysqlTable("warranties", {
  id: int("id").primaryKey().autoincrement(),
  warrantyId: varchar("warranty_id", { length: 254 }),
  customerId: int("customer_id"),
  customerName: text("customer_name"),
  productName: text("product_name"),
  deviceInfo: text("device_info"),
  invoiceId: int("invoice_id"),
  invoiceNo: varchar("invoice_no", { length: 254 }),
  period: text("period"),
  startDate: timestamp("start_date").defaultNow(),
  expiryDate: timestamp("expiry_date"),
  status: varchar("status", { length: 100 }).default("Active"),
});

export const warrantyClaims = mysqlTable("warranty_claims", {
  id: int("id").primaryKey().autoincrement(),
  claimId: varchar("claim_id", { length: 254 }),
  warrantyId: int("warranty_id"),
  customerId: int("customer_id"),
  customerName: text("customer_name"),
  issue: text("issue"),
  diagnosis: text("diagnosis"),
  status: varchar("status", { length: 100 }).default("Submitted"),
  date: timestamp("date").defaultNow(),
});

export const returns = mysqlTable("returns_table", {
  id: int("id").primaryKey().autoincrement(),
  returnId: varchar("return_id", { length: 254 }),
  invoiceId: int("invoice_id"),
  invoiceNo: varchar("invoice_no", { length: 254 }),
  customerId: int("customer_id"),
  customerName: text("customer_name"),
  type: text("type"),
  items: json("items"),
  reason: text("reason"),
  condition: text("condition"),
  refundAmount: numeric("refund_amount").default("0"),
  method: text("method"),
  date: timestamp("date").defaultNow(),
});

export const messages = mysqlTable("messages", {
  id: int("id").primaryKey().autoincrement(),
  customerId: int("customer_id"),
  customerName: text("customer_name"),
  channel: text("channel"),
  template: text("template"),
  subject: text("subject"),
  body: text("body"),
  status: varchar("status", { length: 100 }).default("Sent"),
  date: timestamp("date").defaultNow(),
});

export const notifications = mysqlTable("notifications", {
  id: int("id").primaryKey().autoincrement(),
  title: text("title"),
  message: text("message"),
  type: text("type"),
  isRead: boolean("is_read").default(false),
  date: timestamp("date").defaultNow(),
});

export const auditLogs = mysqlTable("audit_logs", {
  id: int("id").primaryKey().autoincrement(),
  user: text("user"),
  action: text("action"),
  module: text("module"),
  description: text("description"),
  date: timestamp("date").defaultNow(),
});

export const aiDiagnostics = mysqlTable("ai_diagnostics", {
  id: int("id").primaryKey().autoincrement(),
  repairId: int("repair_id"),
  symptoms: text("symptoms").notNull(),
  result: json("result").notNull(),
  date: timestamp("date").defaultNow(),
});

export const aiConversations = mysqlTable("ai_conversations", {
  id: int("id").primaryKey().autoincrement(),
  title: text("title").notNull(),
  turns: json("turns").notNull(),
  date: timestamp("date").defaultNow(),
});

export const seedState = mysqlTable("demo_seed_state", {
  id: int("id").primaryKey(),
  version: int("version").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
