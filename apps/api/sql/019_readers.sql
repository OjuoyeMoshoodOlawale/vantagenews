CREATE TABLE IF NOT EXISTS readers (
  id char(36) PRIMARY KEY,
  email varchar(254) NOT NULL UNIQUE,
  name varchar(100) NOT NULL,
  password_hash varchar(255) NOT NULL,
  verified_at datetime,
  failed_logins tinyint unsigned NOT NULL DEFAULT 0,
  locked_until datetime,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reader_sessions (
  token_hash char(64) PRIMARY KEY,
  reader_id char(36) NOT NULL,
  expires_at datetime NOT NULL,
  FOREIGN KEY (reader_id) REFERENCES readers(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS reader_tokens (
  token_hash char(64) PRIMARY KEY,
  reader_id char(36) NOT NULL,
  purpose enum('verify','reset') NOT NULL,
  expires_at datetime NOT NULL,
  FOREIGN KEY (reader_id) REFERENCES readers(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS saved_articles (
  reader_id char(36) NOT NULL,
  article_id int NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (reader_id, article_id),
  FOREIGN KEY (reader_id) REFERENCES readers(id) ON DELETE CASCADE,
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
)
