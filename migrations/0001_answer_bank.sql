CREATE TABLE answer_bank (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision TEXT NOT NULL,
  questions TEXT NOT NULL
);
