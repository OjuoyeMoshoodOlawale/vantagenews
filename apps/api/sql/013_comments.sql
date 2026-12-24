CREATE TABLE IF NOT EXISTS comments (
  id int AUTO_INCREMENT PRIMARY KEY,
  article_id int NOT NULL,
  name varchar(60) NOT NULL,
  body varchar(1000) NOT NULL,
  status enum('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (article_id, status),
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
)
