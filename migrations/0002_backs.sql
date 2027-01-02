-- Which back a player has chosen for their cards; 0 is the classic one.
ALTER TABLE users ADD COLUMN back INTEGER NOT NULL DEFAULT 0;
