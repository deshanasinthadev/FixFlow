CREATE TABLE IF NOT EXISTS auth_revocations (
  token_digest BINARY(32) PRIMARY KEY,
  expires_at DATETIME NOT NULL,
  INDEX (expires_at)
) ENGINE=InnoDB;
