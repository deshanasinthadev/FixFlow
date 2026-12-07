CREATE TABLE IF NOT EXISTS accounts (
  id CHAR(36) PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  password_hash VARCHAR(160) NOT NULL,
  role ENUM('customer', 'technician', 'admin') NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS repair_devices (
  id CHAR(36) PRIMARY KEY,
  customer_id CHAR(36) NOT NULL,
  category ENUM('laptop','desktop','mobile','tablet','other') NOT NULL,
  brand VARCHAR(80) NOT NULL,
  model VARCHAR(100) NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS repair_jobs (
  id CHAR(36) PRIMARY KEY,
  device_id CHAR(36) NOT NULL,
  technician_id CHAR(36),
  complaint VARCHAR(2000) NOT NULL,
  status ENUM('received','diagnosing','repairing','testing','completed') NOT NULL DEFAULT 'received',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (device_id) REFERENCES repair_devices(id),
  FOREIGN KEY (technician_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS repair_events (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  repair_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  status ENUM('received','diagnosing','repairing','testing','completed') NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  INDEX (repair_id, id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS diagnostic_suggestions (
  id CHAR(36) PRIMARY KEY,
  repair_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  result JSON NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS technician_capacity (
  technician_id CHAR(36) PRIMARY KEY,
  available BOOLEAN NOT NULL,
  specializations JSON NOT NULL,
  skills JSON NOT NULL,
  capacity_minutes SMALLINT UNSIGNED NOT NULL,
  FOREIGN KEY (technician_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS repair_assignments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  repair_id CHAR(36) NOT NULL,
  technician_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  duration_minutes SMALLINT UNSIGNED NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  FOREIGN KEY (technician_id) REFERENCES accounts(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_notifications (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  recipient_id CHAR(36) NOT NULL,
  repair_id CHAR(36) NOT NULL,
  message VARCHAR(255) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  read_at TIMESTAMP(3) NULL,
  FOREIGN KEY (recipient_id) REFERENCES accounts(id),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  INDEX (recipient_id,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS support_messages (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  repair_id CHAR(36) NOT NULL,
  sender_id CHAR(36) NOT NULL,
  message VARCHAR(2000) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  FOREIGN KEY (sender_id) REFERENCES accounts(id),
  INDEX (repair_id,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS support_message_reads (
  user_id CHAR(36) NOT NULL,
  message_id BIGINT NOT NULL,
  PRIMARY KEY (user_id,message_id),
  FOREIGN KEY (user_id) REFERENCES accounts(id),
  FOREIGN KEY (message_id) REFERENCES support_messages(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory_parts (
  id CHAR(36) PRIMARY KEY,
  sku VARCHAR(48) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  unit_price_minor INT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 0,
  reorder_level INT UNSIGNED NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory_movements (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  part_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  repair_id CHAR(36),
  quantity_delta INT NOT NULL,
  unit_price_minor INT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (part_id) REFERENCES inventory_parts(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  INDEX (repair_id,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS repair_invoices (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  repair_id CHAR(36) NOT NULL UNIQUE,
  actor_id CHAR(36) NOT NULL,
  labour_minor BIGINT UNSIGNED NOT NULL,
  parts_minor BIGINT UNSIGNED NOT NULL,
  discount_minor BIGINT UNSIGNED NOT NULL,
  total_minor BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoice_payments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  invoice_id BIGINT NOT NULL,
  actor_id CHAR(36) NOT NULL,
  amount_minor BIGINT UNSIGNED NOT NULL,
  method ENUM('cash','card','bank_transfer','other') NOT NULL,
  reference VARCHAR(100) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (invoice_id) REFERENCES repair_invoices(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  UNIQUE (invoice_id, reference),
  INDEX (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS repair_checks (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  repair_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  passed BOOLEAN NOT NULL,
  notes VARCHAR(1000) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  INDEX (repair_id,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS diagnosis_reviews (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  repair_id CHAR(36) NOT NULL,
  reviewer_id CHAR(36) NOT NULL,
  fault VARCHAR(100) NOT NULL,
  notes VARCHAR(1500) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  FOREIGN KEY (reviewer_id) REFERENCES accounts(id),
  INDEX (repair_id,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS copilot_conversations (
  id CHAR(36) PRIMARY KEY,
  owner_id CHAR(36) NOT NULL,
  title VARCHAR(100) NOT NULL,
  context JSON NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (owner_id) REFERENCES accounts(id),
  INDEX (owner_id,updated_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS copilot_messages (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  conversation_id CHAR(36) NOT NULL,
  speaker ENUM('user','assistant') NOT NULL,
  content JSON NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (conversation_id) REFERENCES copilot_conversations(id) ON DELETE CASCADE,
  INDEX (conversation_id,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS copilot_actions (
  id CHAR(36) PRIMARY KEY,
  conversation_id CHAR(36) NOT NULL,
  kind ENUM('intake','review','status') NOT NULL,
  payload JSON NOT NULL,
  outcome ENUM('pending','confirmed','cancelled') NOT NULL DEFAULT 'pending',
  expires_at TIMESTAMP(3) NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES copilot_conversations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS copilot_knowledge (
  id CHAR(36) PRIMARY KEY,
  source_title VARCHAR(150) NOT NULL,
  category VARCHAR(30) NOT NULL,
  excerpt VARCHAR(1500) NOT NULL,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  FULLTEXT INDEX (source_title,excerpt)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS repair_deadlines (
  repair_id CHAR(36) PRIMARY KEY,
  expected_at DATETIME(3) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (repair_id) REFERENCES repair_jobs(id),
  FOREIGN KEY (actor_id) REFERENCES accounts(id),
  INDEX (expected_at)
) ENGINE=InnoDB;
