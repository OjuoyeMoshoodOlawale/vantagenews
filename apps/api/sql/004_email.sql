ALTER TABLE users ADD COLUMN email_verified_at datetime;
CREATE TABLE IF NOT EXISTS email_tokens (
  token_hash char(64) PRIMARY KEY,
  user_id char(36) NOT NULL,
  purpose enum('verify','reset') NOT NULL,
  expires_at datetime NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
