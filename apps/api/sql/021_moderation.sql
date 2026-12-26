ALTER TABLE articles ADD COLUMN revision int NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS article_log (
  id bigint AUTO_INCREMENT PRIMARY KEY,
  actor_id char(36) NOT NULL,
  headline varchar(255) NOT NULL,
  action varchar(20) NOT NULL,
  reason varchar(500) NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
)
