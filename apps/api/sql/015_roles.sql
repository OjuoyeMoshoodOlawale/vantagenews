ALTER TABLE users MODIFY role enum('journalist','admin','editor') NOT NULL DEFAULT 'journalist'
