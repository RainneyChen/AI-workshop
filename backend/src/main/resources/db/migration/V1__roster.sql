CREATE TABLE staff (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  level TEXT NOT NULL,
  line  TEXT NOT NULL CHECK (line IN ('FIRST', 'SECOND'))
);

CREATE TABLE duty (
  id        TEXT PRIMARY KEY,
  duty_date TEXT NOT NULL,          -- ISO-8601 'YYYY-MM-DD'
  line      TEXT NOT NULL CHECK (line IN ('FIRST', 'SECOND')),
  staff_id  TEXT NOT NULL REFERENCES staff(id),
  UNIQUE (duty_date, line)
);
CREATE INDEX idx_duty_staff_date ON duty (staff_id, duty_date);

CREATE TABLE holiday (
  holiday_date TEXT PRIMARY KEY,
  name         TEXT NOT NULL
);

INSERT INTO holiday (holiday_date, name) VALUES ('2026-12-25', '行憲紀念日');
