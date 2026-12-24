CREATE TABLE IF NOT EXISTS settings (
  id tinyint PRIMARY KEY,
  tagline varchar(120) NOT NULL,
  motto varchar(80) NOT NULL,
  description varchar(300) NOT NULL,
  indexable boolean NOT NULL DEFAULT 1
);
INSERT IGNORE INTO settings VALUES (1, 'INDEPENDENT JOURNALISM. CLEAR PERSPECTIVES.', 'NIGERIA. AFRICA. THE WORLD.', 'News, analysis and investigations from Nigeria, Africa and the world.', 1)
