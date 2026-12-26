ALTER TABLE readers ADD COLUMN history_on boolean NOT NULL DEFAULT 0;
ALTER TABLE subscribers ADD COLUMN topics varchar(500) NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS reading_history (
  reader_id char(36) NOT NULL,
  article_id int NOT NULL,
  read_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (reader_id, article_id),
  FOREIGN KEY (reader_id) REFERENCES readers(id) ON DELETE CASCADE,
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
)
