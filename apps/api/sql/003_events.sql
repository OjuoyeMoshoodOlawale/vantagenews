CREATE TABLE IF NOT EXISTS article_events (
  id bigint AUTO_INCREMENT PRIMARY KEY,
  article_id int NOT NULL,
  kind enum('view','click','read') NOT NULL,
  seconds smallint unsigned,
  depth tinyint unsigned,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (article_id, kind),
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
) ENGINE=InnoDB;
