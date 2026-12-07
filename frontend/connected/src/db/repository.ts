import type {
  Branch,
  CashSession,
  Customer,
  HeldSale,
  CustomerApproval,
  Device,
  Estimate,
  EstimateStatus,
  Expense,
  ExpenseCategory,
  Invoice,
  InvoiceStatus,
  Payment,
  PaymentStatus,
  PaymentMethodId,
  RepairJob,
  AuditLogEntry,
  PurchaseOrder,
  PurchaseOrderStatus,
  RepairPartUsage,
  Supplier,
  Warranty,
  WarrantyClaim,
  WarrantyClaimStatus,
  WarrantyPolicy,
  RepairStatus,
  RepairStatusHistoryEntry,
  Refund,
  StockReservation,
  Sale,
  User,
} from '../domain/types'
import type { ImportBatch, Product, StockMovement, StockMovementType } from './schema'

export type ProductInput = Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'reserved'>

export type StockAdjust = {
  productId: string
  branchId: string
  type: StockMovementType
  /** Signed delta. */
  qty: number
  reason?: string
  refId?: string
  actorId?: string
}

export type ImportResult = {
  batchId: string
  created: number
  updated: number
  skipped: number
}

export type DuplicateStrategy = 'skip' | 'update'

/**
 * The only surface the UI is allowed to touch.
 *
 * Every method is async and every value crosses this boundary, so swapping the
 * Dexie implementation for Supabase (or a REST client) later is a matter of
 * writing one more file — no component changes. That is the whole point of
 * Phase A in DATA-PLAN.md.
 */
export interface Db {
  ready(): Promise<void>

  products: {
    list(): Promise<Product[]>
    get(id: string): Promise<Product | undefined>
    findBySku(sku: string, branchId: string): Promise<Product | undefined>
    create(input: ProductInput): Promise<Product>
    update(id: string, patch: Partial<ProductInput>): Promise<Product>
    remove(id: string): Promise<void>
    adjustStock(a: StockAdjust): Promise<StockMovement>
    /**
     * §11 / §28.3 — hold stock for a repair so it cannot be sold twice.
     * `reserved` is not writable through `update`; this is the only way in.
     */
    reserve(productId: string, quantity: number, repairId: string): Promise<StockReservation>
    releaseReservation(repairId: string): Promise<void>
    reservations(productId?: string): Promise<StockReservation[]>
  }

  movements: {
    forProduct(productId: string): Promise<StockMovement[]>
    recent(limit?: number): Promise<StockMovement[]>
  }

  imports: {
    /** All-or-nothing: a throw leaves the database untouched. */
    products(values: Array<Record<string, unknown>>, opts: {
      branchId: string
      strategy: DuplicateStrategy
      filename: string
      actorId?: string
    }): Promise<ImportResult>
    list(): Promise<ImportBatch[]>
    undo(batchId: string): Promise<void>
  }

  // --- business entities (§7, §13, §14, §22) -------------------------------

  branches: {
    list(): Promise<Branch[]>
    get(id: string): Promise<Branch | undefined>
  }

  users: {
    list(): Promise<User[]>
    get(id: string): Promise<User | undefined>
    byRole(role: User['role']): Promise<User[]>
    /** Technicians who may be assigned work. */
    technicians(branchId?: string): Promise<User[]>
    saveAllocationProfile(id: string, profile: NonNullable<User['allocation']>): Promise<void>
  }

  customers: {
    list(): Promise<Customer[]>
    get(id: string): Promise<Customer | undefined>
    create(input: CustomerInput): Promise<Customer>
    update(id: string, patch: Partial<CustomerInput>): Promise<Customer>
    /** §13 — search by name, phone or customer code. */
    search(term: string): Promise<Customer[]>
    /** §20 — resolve an unguessable portal token to its customer. */
    byPortalToken(token: string): Promise<Customer | undefined>
  }

  devices: {
    list(): Promise<Device[]>
    forCustomer(customerId: string): Promise<Device[]>
    get(id: string): Promise<Device | undefined>
    create(input: DeviceInput): Promise<Device>
  }

  repairs: {
    list(filter?: RepairFilter): Promise<RepairJob[]>
    get(id: string): Promise<RepairJob | undefined>
    create(input: RepairInput): Promise<RepairJob>
    /**
     * Validates the transition against domain/workflows before writing, and
     * appends the history entry in the same transaction (§28.10).
     */
    changeStatus(id: string, to: RepairStatus, actorId: string, note?: string): Promise<RepairJob>
    assignTechnician(id: string, technicianId: string, actorId: string): Promise<RepairJob>
    autoAssign(id: string, actorId: string, minutes: number, skills: string[]): Promise<RepairJob>
    update(id: string, patch: Partial<RepairInput>): Promise<RepairJob>
    history(id: string): Promise<RepairStatusHistoryEntry[]>
    /** The next job number for a branch, e.g. FX-2026-004822. */
    nextJobNumber(branchId: string, year?: number): Promise<string>
    /**
     * §28.3 — consume a part on a repair.
     *
     * Decrements stock and writes a `repair_use` movement in one transaction,
     * and releases the matching reservation so the same unit is not counted as
     * both held for this job and gone from the shelf.
     */
    addPart(input: RepairPartInput): Promise<RepairPartUsage>
    parts(repairId: string): Promise<RepairPartUsage[]>
    /** Returns the part to stock, writing the reverse movement. */
    removePart(partUsageId: string, actorId: string): Promise<void>
  }

  /** §10 — point of sale. */
  sales: {
    list(filter?: SaleFilter): Promise<Sale[]>
    get(id: string): Promise<Sale | undefined>
    /**
     * Validates stock, decrements it, writes the sale and writes one stock
     * movement per line — all in a single transaction. A failure at any point
     * leaves the database exactly as it was (§28.15).
     */
    checkout(input: CheckoutInput): Promise<Sale>
    /**
     * §28.6 — a refund references the original sale and restores stock.
     * Never edits or deletes the original transaction (§28.18).
     */
    refund(saleId: string, input: RefundInput): Promise<Refund>
    nextReceiptNumber(branchId: string, year?: number): Promise<string>
  }

  refunds: {
    list(): Promise<Refund[]>
    forSale(saleId: string): Promise<Refund[]>
  }

  /** §9 — estimates and customer approvals. */
  estimates: {
    list(filter?: { repairId?: string; customerId?: string; branchId?: string; status?: EstimateStatus }): Promise<Estimate[]>
    get(id: string): Promise<Estimate | undefined>
    create(input: EstimateInput): Promise<Estimate>
    /** Moves draft -> sent. Nothing can be approved before it is sent. */
    send(id: string, actorId: string): Promise<Estimate>
    /**
     * §28.13 — records the approval itself, not just the resulting status, and
     * moves the repair to `approved` in the same transaction.
     */
    decide(id: string, input: ApprovalInput): Promise<{ estimate: Estimate; approval: CustomerApproval }>
    /**
     * §9 — a revision supersedes the previous estimate and links to it. The
     * old one is never edited or deleted, so the negotiation stays auditable.
     */
    revise(id: string, input: EstimateInput): Promise<Estimate>
    nextEstimateNumber(branchId: string, year?: number): Promise<string>
  }

  /**
   * §10 — invoices and the payments recorded against them.
   *
   * `balanceDue` is derived on every read, never stored, so it cannot drift
   * out of agreement with the invoice and its payments.
   */
  invoices: {
    list(filter?: { branchId?: string; customerId?: string; status?: InvoiceStatus }): Promise<InvoiceWithBalance[]>
    get(id: string): Promise<InvoiceWithBalance | undefined>
    create(input: InvoiceInput): Promise<InvoiceWithBalance>
    /** Marks the invoice issued. Nothing can be paid against a draft. */
    issue(id: string, actorId: string): Promise<InvoiceWithBalance>
    /** §28.18 — voiding preserves the row and its payments; nothing is deleted. */
    cancel(id: string, actorId: string, reason: string): Promise<InvoiceWithBalance>
    nextInvoiceNumber(branchId: string, year?: number): Promise<string>
  }

  /**
   * §18 — operating expenses.
   *
   * Kept apart from cost of goods on purpose: COGS is what a sale cost to make
   * and moves with revenue, while these are what the business costs to run
   * whether it sells anything or not. Conflating the two is how a P&L stops
   * meaning anything.
   */
  expenses: {
    list(filter?: { branchId?: string; category?: ExpenseCategory; from?: string; to?: string }): Promise<Expense[]>
    create(input: ExpenseInput): Promise<Expense>
    /**
     * §28.18 — a correction adds a reversing entry rather than editing or
     * deleting the original, so the books still show what was recorded.
     */
    reverse(id: string, actorId: string, reason: string): Promise<Expense>
    total(filter?: { branchId?: string; from?: string; to?: string }): Promise<number>
  }

  payments: {
    forInvoice(invoiceId: string): Promise<Payment[]>
    list(filter?: { branchId?: string; customerId?: string; status?: PaymentStatus }): Promise<Payment[]>
    /**
     * §28.11 — a payment must reference an invoice. §28.8 — it is appended,
     * never merged into the invoice, so the payment history stays intact.
     */
    record(input: PaymentInput): Promise<Payment>
    /** §28.18 — reverses a payment by adding a row, not by editing the old one. */
    refund(invoiceId: string, paymentId: string, actorId: string): Promise<Payment>
  }

  /** §10 — carts set aside mid-sale. Holding reserves no stock. */
  heldSales: {
    list(branchId?: string): Promise<HeldSale[]>
    get(id: string): Promise<HeldSale | undefined>
    hold(input: HoldSaleInput): Promise<HeldSale>
    /** Removes a held cart, e.g. after it is resumed or abandoned. */
    discard(id: string): Promise<void>
  }

  /** §10 — cash register sessions: open with a float, close against a count. */
  cashSessions: {
    list(filter?: { branchId?: string; status?: 'open' | 'closed' }): Promise<CashSession[]>
    get(id: string): Promise<CashSession | undefined>
    /** The open session for a branch, if there is one. */
    current(branchId: string): Promise<CashSession | undefined>
    open(input: OpenCashSessionInput): Promise<CashSession>
    /**
     * Records the counted drawer, stores the expected figure alongside it, and
     * closes. The variance is not stored — it is derived, so it can never
     * disagree with the two numbers it comes from.
     */
    close(id: string, input: CloseCashSessionInput): Promise<CashSession>
    /** Opening float + cash sales − cash refunds since the session opened. */
    expectedCash(id: string): Promise<number>
  }

  approvals: {
    forEstimate(estimateId: string): Promise<CustomerApproval[]>
    forRepair(repairId: string): Promise<CustomerApproval[]>
    /** True when the repair has an approval that has not been rejected. */
    hasApprovalFor(repairId: string): Promise<boolean>
  }

  /**
   * Warranty (§17).
   *
   * Product cover and repair-service cover are separate promises — one covers
   * goods sold, the other work performed — so a claim against one is not a
   * claim against the other. Both are stored the same way.
   */
  warranty: {
    /** The cover terms on offer. */
    policies(): Promise<WarrantyPolicy[]>
    /**
     * Add cover terms.
     *
     * §17 — product and repair-service cover are separate policies, because
     * they are different promises with different durations.
     */
    addPolicy(input: WarrantyPolicyInput): Promise<WarrantyPolicy>
    /**
     * Change cover terms for future issues only.
     *
     * §17 — warranties already issued keep the dates stored on their own rows.
     * A product's policy changing from 12 months to 6 must not silently halve
     * cover somebody has already paid for.
     */
    updatePolicy(id: string, input: WarrantyPolicyInput): Promise<WarrantyPolicy>

    /** Issue cover, computing and storing its expiry at the moment of issue. */
    issue(input: WarrantyInput): Promise<Warranty>

    list(): Promise<Warranty[]>
    get(id: string): Promise<Warranty | undefined>

    /**
     * §17 — find cover by any reference a customer can quote: invoice number,
     * repair job number, phone or device serial.
     */
    search(term: string): Promise<Warranty[]>

    /** Cover ending within the given number of days, still live. */
    expiringSoon(withinDays?: number): Promise<Warranty[]>

    /** Withdraw cover. Requires a reason and an actor; never a silent delete. */
    void(warrantyId: string, reason: string, actorId: string): Promise<void>

    claims(): Promise<WarrantyClaim[]>
    claim(id: string): Promise<WarrantyClaim | undefined>
    claimsFor(warrantyId: string): Promise<WarrantyClaim[]>
    /** Raise a claim. Refuses cover that has already expired. */
    submitClaim(input: WarrantyClaimInput): Promise<WarrantyClaim>
    /** Record what inspection found, moving the claim to `under_inspection`. */
    inspect(claimId: string, findings: string): Promise<WarrantyClaim>
    /** Approve or reject. Findings must already be recorded, per §17. */
    decideClaim(claimId: string, outcome: 'approved' | 'rejected', input: WarrantyClaimDecisionInput, actorId: string): Promise<WarrantyClaim>
    /** Move an approved claim on to `in_progress`. */
    startClaimWork(claimId: string): Promise<WarrantyClaim>
    /** Record how the claim was put right. */
    resolveClaim(claimId: string, resolution: string): Promise<WarrantyClaim>
    /** Close it out. */
    closeClaim(claimId: string): Promise<WarrantyClaim>
    nextWarrantyNumber(prefix: string): Promise<string>
  }

  /**
   * Audit trail (§10, §23).
   *
   * Every write that changes money, stock, cover or a repair's state leaves a
   * row here naming who did it. The trail is append-only; there is no method to
   * edit or delete an entry, because a log you can rewrite is not evidence.
   */
  audit: {
    /** Record what happened. */
    record(input: AuditEntryInput): Promise<AuditLogEntry>
    /** Newest first. */
    list(filter?: AuditFilter): Promise<AuditLogEntry[]>
  }

  /**
   * Purchasing (§12).
   *
   * The rule that makes this honest: raising a purchase order does not put
   * stock on the shelf. Ordering ten chargers and having ten arrive are two
   * different events, and only the second one moves a number a customer can
   * buy against. Partial deliveries are ordinary, so receiving is per line and
   * can happen more than once.
   */
  suppliers: {
    list(): Promise<Supplier[]>
    get(id: string): Promise<Supplier | undefined>
    create(input: SupplierInput): Promise<Supplier>
    update(id: string, input: SupplierInput): Promise<Supplier>
  }

  purchaseOrders: {
    list(filter?: { branchId?: string; supplierId?: string; status?: PurchaseOrderStatus }): Promise<PurchaseOrder[]>
    get(id: string): Promise<PurchaseOrder | undefined>
    /** Places the order. Stock does not move. */
    create(input: PurchaseOrderInput): Promise<PurchaseOrder>
    /** Marks it as sent to the supplier. Stock still does not move. */
    send(id: string, actorId: string): Promise<PurchaseOrder>
    /**
     * Records goods arriving and increases stock by exactly what arrived.
     *
     * Refuses more than was ordered, and refuses an order that is not in a
     * receivable state. The stock movement names the order, so a shelf count
     * can always be traced back to the delivery that caused it.
     */
    receiveGoods(id: string, input: GoodsReceivedInput): Promise<PurchaseOrder>
    /** Withdraws an order that will not be filled. Refuses once goods have arrived. */
    cancel(id: string, actorId: string, reason: string): Promise<PurchaseOrder>
    nextPoNumber(branchId: string): Promise<string>
  }
}

/**
 * An invoice as the screens need it: the stored row plus the balance derived
 * from its payments. The balance is never written to the database, so it can
 * never disagree with the payments it comes from.
 */
export interface InvoiceWithBalance extends Invoice {
  balanceDue: number
  paidTotal: number
}

export interface EstimateInput {
  repairId: string
  items: { productId?: string; description: string; quantity: number; unitPrice: number }[]
  /** Minor units. */
  labourCost?: number
  discount?: number
  taxRate?: number
  taxEnabled?: boolean
  notes?: string
  expiresAt?: string
  actorId: string
}

/** §12 — a supplier the branch buys from. */
export interface SupplierInput {
  name: string
  contactPerson?: string
  phone?: string
  email?: string
  address?: string
  notes?: string
}

export interface PurchaseOrderLine {
  productId: string
  quantity: number
  /** Minor units. */
  unitCost: number
}

export interface PurchaseOrderInput {
  supplierId: string
  branchId: string
  lines: PurchaseOrderLine[]
  supplierInvoiceNumber?: string
}

/**
 * §12, §28.4-5 — goods arriving against an order.
 *
 * Quantities are what actually turned up, which may be less than what was
 * ordered. Stock moves by these numbers and no others.
 */
export interface GoodsReceivedInput {
  lines: { productId: string; quantity: number }[]
  supplierInvoiceNumber?: string
  actorId: string
  requestKey?: string
}

/**
 * §23 — an audit entry.
 *
 * Append-only. Nothing edits or deletes a row, so the trail cannot be made to
 * agree with a later story. `detail` carries a summary of the change, never
 * anything sensitive such as a password or a full card number.
 */
export interface AuditEntryInput {
  actorId: string
  action: string
  targetType: string
  targetId: string
  detail?: string
  branchId?: string
}

export interface AuditFilter {
  branchId?: string
  actorId?: string
  action?: string
  targetType?: string
}

/** §17 — the cover terms new warranties are sold under. */
export interface WarrantyPolicyInput {
  name: string
  durationMonths: number
  terms: string
  exclusions: string
  appliesTo: 'product' | 'repair_service' | 'component'
}

/**
 * §17 — cover to issue.
 *
 * The expiry is computed from the policy at the moment of issue and stored on
 * the row. Later edits to the policy must not reach back and change cover
 * somebody already has: the row is the contract.
 */
export interface WarrantyInput {
  policyId: string
  customerId: string
  productId?: string
  repairId?: string
  startsAt?: string
}

export interface WarrantyClaimInput {
  warrantyId: string
  reportedIssue: string
  repairId?: string
}

export interface WarrantyClaimDecisionInput {
  /** What inspection found. Required before a decision, per §17. */
  findings: string
  resolution?: string
}

export interface RepairPartInput {
  repairId: string
  productId: string
  quantity: number
  actorId: string
}

export interface ExpenseInput {
  branchId: string
  category: ExpenseCategory
  /** Minor units. */
  amount: number
  description: string
  method: PaymentMethodId
  /** ISO date the money was actually spent, not the day it was typed in. */
  spentAt: string
  recordedBy: string
}

export interface InvoiceInput {
  /** The repair being billed. The invoice takes its customer and branch from it. */
  repairId: string
  /** Optional POS sale this invoice documents, when billing a counter sale. */
  saleId?: string
  items: { productId?: string; description: string; quantity: number; unitPrice: number }[]
  /** Minor units. */
  labourCost?: number
  discount?: number
  taxRate?: number
  taxEnabled?: boolean
  actorId: string
}

export interface PaymentInput {
  invoiceId: string
  /** Minor units. */
  amount: number
  method: PaymentMethodId
  reference?: string
  receivedBy: string
}

export interface HoldSaleInput {
  branchId: string
  cashierId: string
  customerId?: string
  customerName?: string
  items: { productId: string; quantity: number }[]
  discount?: number
  note?: string
}

export interface OpenCashSessionInput {
  branchId: string
  cashierId: string
  /** Minor units placed in the drawer at open. */
  openingBalance: number
  note?: string
}

export interface CloseCashSessionInput {
  /** Minor units physically counted in the drawer. */
  countedCash: number
  cashierId: string
  note?: string
}

export interface ApprovalInput {
  decision: 'approved' | 'rejected'
  method: CustomerApproval['method']
  recordedBy: string
  note?: string
}

export interface SaleFilter {
  branchId?: string
  cashierId?: string
  customerId?: string
  limit?: number
}

export interface CheckoutLine {
  productId: string
  quantity: number
}

export interface CheckoutInput {
  branchId: string
  /** '' is a walk-in sale. */
  customerId?: string
  lines: CheckoutLine[]
  /** Minor units. */
  discount?: number
  /** Overrides the product tax rate; defaults to the business setting. */
  taxRate?: number
  taxEnabled?: boolean
  paymentMethod: PaymentMethodId
  /** Minor units actually received. */
  amountPaid?: number
  cashierId: string
  /** §28.16 — resubmitting with the same key returns the original sale. */
  idempotencyKey?: string
}

export interface RefundInput {
  /** Minor units. Omit to refund the whole sale. */
  amount?: number
  reason: string
  approvedBy: string
  /** True returns the goods to stock. False for a money-only refund. */
  restoreStock?: boolean
  returnItems?: Array<{ productId: string; quantity: number }>
  requestKey?: string
}

export type CustomerInput = Omit<Customer, 'id' | 'code' | 'portalToken' | 'createdAt'>
export type DeviceInput = Omit<Device, 'id' | 'createdAt'>
export type RepairInput = Omit<RepairJob, 'id' | 'jobNumber' | 'createdAt' | 'updatedAt'>

export interface RepairFilter {
  branchId?: string
  status?: RepairStatus
  customerId?: string
  technicianId?: string
  search?: string
  limit?: number
}
