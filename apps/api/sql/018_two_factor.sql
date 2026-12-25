ALTER TABLE users
  ADD COLUMN totp_secret varchar(64),
  ADD COLUMN totp_enabled boolean NOT NULL DEFAULT 0,
  ADD COLUMN totp_last_step bigint
