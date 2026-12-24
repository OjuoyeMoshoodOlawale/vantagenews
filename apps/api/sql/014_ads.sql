CREATE TABLE IF NOT EXISTS ads (
  id int AUTO_INCREMENT PRIMARY KEY,
  title varchar(100) NOT NULL,
  advertiser varchar(100) NOT NULL,
  url varchar(500) NOT NULL,
  image varchar(100),
  placement enum('home','article') NOT NULL,
  starts date NOT NULL,
  ends date NOT NULL,
  active boolean NOT NULL DEFAULT 1,
  views int NOT NULL DEFAULT 0,
  clicks int NOT NULL DEFAULT 0
)
