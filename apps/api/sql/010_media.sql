CREATE TABLE IF NOT EXISTS media (
  name varchar(100) PRIMARY KEY,
  uploader_id char(36) NOT NULL,
  alt varchar(200) NOT NULL DEFAULT '',
  credit varchar(100) NOT NULL DEFAULT '',
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (uploader_id) REFERENCES users(id)
);
INSERT IGNORE INTO media (name, uploader_id) SELECT image, MIN(author_id) FROM articles WHERE image IS NOT NULL GROUP BY image
