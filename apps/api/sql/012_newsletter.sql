CREATE TABLE IF NOT EXISTS subscribers (
  email varchar(254) PRIMARY KEY,
  token char(64) NOT NULL UNIQUE,
  confirmed_at datetime,
  sent_at datetime NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
)
