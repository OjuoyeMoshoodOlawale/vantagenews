ALTER TABLE users
  ADD COLUMN failed_logins tinyint unsigned NOT NULL DEFAULT 0,
  ADD COLUMN locked_until datetime;
