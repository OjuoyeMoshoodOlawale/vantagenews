CREATE TABLE IF NOT EXISTS sections (
  name varchar(40) PRIMARY KEY,
  position int NOT NULL DEFAULT 0,
  visible boolean NOT NULL DEFAULT 1
);
INSERT IGNORE INTO sections (name, position) VALUES ('Politics',1),('Business',2),('Metro',3),('Sports',4),('Entertainment',5),('Technology',6),('Education',7),('Opinion',8),('Investigations',9)
