CREATE TABLE IF NOT EXISTS article_tags (
  article_id int NOT NULL,
  tag varchar(40) NOT NULL,
  PRIMARY KEY (article_id, tag),
  INDEX (tag),
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
)
