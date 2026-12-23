ALTER TABLE articles
  ADD COLUMN body mediumtext,
  ADD COLUMN status enum('SUBMITTED','RETURNED','PUBLISHED') NOT NULL DEFAULT 'PUBLISHED',
  ADD COLUMN review_note varchar(500),
  ADD COLUMN reviewed_by char(36),
  ADD COLUMN reviewed_at datetime;
ALTER TABLE articles ALTER COLUMN status SET DEFAULT 'SUBMITTED';
