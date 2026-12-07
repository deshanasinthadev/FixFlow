CREATE TABLE IF NOT EXISTS product_details (
  part_id CHAR(36) PRIMARY KEY,
  category VARCHAR(80) NOT NULL,
  barcode VARCHAR(80) UNIQUE,
  cost_minor INT UNSIGNED NOT NULL,
  tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  warranty_months SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  is_service BOOLEAN NOT NULL DEFAULT FALSE,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (part_id) REFERENCES inventory_parts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_profiles (
  customer_id CHAR(36) PRIMARY KEY,
  phone VARCHAR(60) NOT NULL DEFAULT '',
  address VARCHAR(300) NOT NULL DEFAULT '',
  notes VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (customer_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_expenses (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NOT NULL,
  category VARCHAR(24) NOT NULL,
  amount_minor BIGINT NOT NULL,
  description VARCHAR(500) NOT NULL,
  method ENUM('cash','card','bank_transfer','other') NOT NULL,
  spent_at DATE NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  reversal_of CHAR(36) UNIQUE,
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  FOREIGN KEY (reversal_of) REFERENCES operation_expenses(id),
  INDEX (spent_at,category)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_suppliers (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  contact_person VARCHAR(100) NOT NULL DEFAULT '',
  phone VARCHAR(60) NOT NULL DEFAULT '',
  email VARCHAR(254) NOT NULL DEFAULT '',
  address VARCHAR(300) NOT NULL DEFAULT '',
  notes VARCHAR(500) NOT NULL DEFAULT '',
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_purchases (
  id CHAR(36) PRIMARY KEY,
  supplier_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  supplier_reference VARCHAR(100) NOT NULL DEFAULT '',
  status ENUM('draft','sent','partially_received','received','cancelled') NOT NULL DEFAULT 'draft',
  cancellation_reason VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (supplier_id) REFERENCES operation_suppliers(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_purchase_lines (
  purchase_id CHAR(36) NOT NULL,
  part_id CHAR(36) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  received INT UNSIGNED NOT NULL DEFAULT 0,
  unit_cost_minor INT UNSIGNED NOT NULL,
  PRIMARY KEY (purchase_id,part_id),
  FOREIGN KEY (purchase_id) REFERENCES operation_purchases(id),
  FOREIGN KEY (part_id) REFERENCES inventory_parts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_purchase_payments (
  id CHAR(36) PRIMARY KEY,
  purchase_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  amount_minor BIGINT UNSIGNED NOT NULL,
  method ENUM('cash','card','bank_transfer','other') NOT NULL,
  reference VARCHAR(100) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (purchase_id,reference),
  FOREIGN KEY (purchase_id) REFERENCES operation_purchases(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_purchase_receipts (
  purchase_id CHAR(36) NOT NULL,
  request_key CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (purchase_id,request_key),
  FOREIGN KEY (purchase_id) REFERENCES operation_purchases(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_sales (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NOT NULL,
  customer_id CHAR(36),
  request_key CHAR(36) NOT NULL,
  subtotal_minor BIGINT UNSIGNED NOT NULL,
  discount_minor BIGINT UNSIGNED NOT NULL,
  total_minor BIGINT UNSIGNED NOT NULL,
  received_minor BIGINT UNSIGNED NOT NULL,
  method ENUM('cash','card','bank_transfer','other') NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (actor_id,request_key),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  FOREIGN KEY (customer_id) REFERENCES accounts(id),
  INDEX (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_sale_lines (
  sale_id CHAR(36) NOT NULL,
  part_id CHAR(36) NOT NULL,
  name VARCHAR(100) NOT NULL,
  sku VARCHAR(48) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price_minor INT UNSIGNED NOT NULL,
  unit_cost_minor INT UNSIGNED NOT NULL,
  is_service BOOLEAN NOT NULL,
  PRIMARY KEY (sale_id,part_id),
  FOREIGN KEY (sale_id) REFERENCES operation_sales(id),
  FOREIGN KEY (part_id) REFERENCES inventory_parts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_sale_invoices (
  id CHAR(36) PRIMARY KEY,
  sale_id CHAR(36) NOT NULL UNIQUE,
  issued_at TIMESTAMP(3) NOT NULL,
  FOREIGN KEY (sale_id) REFERENCES operation_sales(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_sale_payments (
  id CHAR(36) PRIMARY KEY,
  invoice_id CHAR(36) NOT NULL UNIQUE,
  amount_minor BIGINT UNSIGNED NOT NULL,
  method ENUM('cash','card','bank_transfer','other') NOT NULL,
  paid_at TIMESTAMP(3) NOT NULL,
  FOREIGN KEY (invoice_id) REFERENCES operation_sale_invoices(id),
  INDEX (paid_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_refunds (
  id CHAR(36) PRIMARY KEY,
  sale_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  amount_minor BIGINT UNSIGNED NOT NULL,
  reason VARCHAR(500) NOT NULL,
  restocked BOOLEAN NOT NULL,
  request_key CHAR(36) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (sale_id,request_key),
  FOREIGN KEY (sale_id) REFERENCES operation_sales(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  INDEX (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_stock_sources (
  movement_id BIGINT PRIMARY KEY,
  source_type ENUM('opening','adjustment','purchase','sale','refund','repair','import') NOT NULL,
  source_id CHAR(36),
  unit_cost_minor INT UNSIGNED,
  reason VARCHAR(500) NOT NULL DEFAULT '',
  FOREIGN KEY (movement_id) REFERENCES inventory_movements(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_quotes (
  id CHAR(36) PRIMARY KEY,
  repair_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  previous_id CHAR(36),
  status ENUM('draft','sent','approved','rejected','superseded','invoiced') NOT NULL DEFAULT 'draft',
  labour_minor BIGINT UNSIGNED NOT NULL,
  discount_minor BIGINT UNSIGNED NOT NULL,
  total_minor BIGINT UNSIGNED NOT NULL,
  decision_note VARCHAR(500) NOT NULL DEFAULT '',
  decided_by CHAR(36),
  invoice_id BIGINT UNIQUE,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  FOREIGN KEY (previous_id) REFERENCES operation_quotes(id),
  FOREIGN KEY (decided_by) REFERENCES accounts(id),
  FOREIGN KEY (invoice_id) REFERENCES repair_invoices(id),
  INDEX (repair_id,status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_quote_lines (
  quote_id CHAR(36) NOT NULL,
  seq SMALLINT UNSIGNED NOT NULL,
  description VARCHAR(150) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price_minor INT UNSIGNED NOT NULL,
  PRIMARY KEY (quote_id,seq),
  FOREIGN KEY (quote_id) REFERENCES operation_quotes(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_warranties (
  id CHAR(36) PRIMARY KEY,
  invoice_id BIGINT UNIQUE,
  sale_id CHAR(36),
  part_id CHAR(36),
  actor_id CHAR(36) NOT NULL,
  starts_at DATE NOT NULL,
  expires_at DATE NOT NULL,
  terms VARCHAR(500) NOT NULL,
  voided_at TIMESTAMP(3),
  void_reason VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (sale_id,part_id),
  CHECK ((invoice_id IS NOT NULL AND sale_id IS NULL AND part_id IS NULL)
    OR (invoice_id IS NULL AND sale_id IS NOT NULL AND part_id IS NOT NULL)),
  FOREIGN KEY (invoice_id) REFERENCES repair_invoices(id),
  FOREIGN KEY (sale_id,part_id) REFERENCES operation_sale_lines(sale_id,part_id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_warranty_claims (
  id CHAR(36) PRIMARY KEY,
  warranty_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  issue VARCHAR(500) NOT NULL,
  findings VARCHAR(500) NOT NULL DEFAULT '',
  status ENUM('submitted','approved','rejected','resolved') NOT NULL DEFAULT 'submitted',
  decided_by CHAR(36),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (warranty_id) REFERENCES operation_warranties(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  FOREIGN KEY (decided_by) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_audit (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  actor_id CHAR(36) NOT NULL,
  action VARCHAR(30) NOT NULL,
  target_kind VARCHAR(24) NOT NULL,
  target_id CHAR(36) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  INDEX (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_imports (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NOT NULL,
  filename VARCHAR(150) NOT NULL,
  records JSON NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  undone_at TIMESTAMP(3),
  FOREIGN KEY (actor_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_held_sales (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NOT NULL,
  customer_id CHAR(36),
  discount_minor INT UNSIGNED NOT NULL,
  items JSON NOT NULL,
  note VARCHAR(300) NOT NULL DEFAULT '',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  FOREIGN KEY (customer_id) REFERENCES accounts(id),
  INDEX (actor_id,created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operation_cash_sessions (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NOT NULL,
  opening_minor BIGINT UNSIGNED NOT NULL,
  closing_minor BIGINT UNSIGNED,
  expected_minor BIGINT,
  note VARCHAR(300) NOT NULL DEFAULT '',
  opened_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  closed_at TIMESTAMP(3),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  INDEX (actor_id,opened_at)
) ENGINE=InnoDB;
