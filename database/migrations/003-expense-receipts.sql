CREATE TABLE IF NOT EXISTS operation_expense_receipts (
  expense_id CHAR(36) PRIMARY KEY,
  object_key VARCHAR(160) NOT NULL UNIQUE,
  file_name VARCHAR(120) NOT NULL,
  content_type VARCHAR(40) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (expense_id) REFERENCES operation_expenses(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id)
) ENGINE=InnoDB;
