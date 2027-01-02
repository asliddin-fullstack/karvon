-- For the owner's /stats command. since: when somebody first opened the game; empty for people from before this was counted.
ALTER TABLE users ADD COLUMN since INTEGER;
-- One line for each day on which somebody opened the game (days of Tashkent, counted from 1970).
CREATE TABLE visits (day INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (day, user_id));
-- Who pressed Start in the bot.
CREATE TABLE starts (user_id INTEGER PRIMARY KEY, at INTEGER NOT NULL);
-- owner: the Telegram number of the owner; claim: the hash of a one-time code that makes somebody the owner.
CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
