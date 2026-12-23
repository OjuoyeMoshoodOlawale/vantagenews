CREATE TABLE IF NOT EXISTS users (
  id char(36) PRIMARY KEY,
  email varchar(254) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,
  full_name varchar(150) NOT NULL,
  role enum('journalist','admin') NOT NULL DEFAULT 'journalist',
  approval_status enum('PENDING','APPROVED','REJECTED','SUSPENDED') NOT NULL DEFAULT 'PENDING',
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash char(64) PRIMARY KEY,
  user_id char(36) NOT NULL,
  expires_at datetime NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS audit_logs (
  id bigint AUTO_INCREMENT PRIMARY KEY,
  actor_id char(36) NOT NULL,
  target_id char(36) NOT NULL,
  action varchar(20) NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (actor_id) REFERENCES users(id),
  FOREIGN KEY (target_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS articles (
  id int AUTO_INCREMENT PRIMARY KEY,
  author_id char(36) NOT NULL,
  headline varchar(255) NOT NULL UNIQUE,
  desk varchar(50) NOT NULL,
  views int NOT NULL DEFAULT 0,
  clicks int NOT NULL DEFAULT 0,
  avg_read_seconds int NOT NULL DEFAULT 0,
  completion_pct tinyint NOT NULL DEFAULT 0,
  FOREIGN KEY (author_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
