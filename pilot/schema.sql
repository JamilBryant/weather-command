CREATE TABLE IF NOT EXISTS shift_forecasts (
  station TEXT NOT NULL, shift_day TEXT NOT NULL, issued_at INTEGER NOT NULL,
  payload TEXT NOT NULL, PRIMARY KEY(station, shift_day)
);
CREATE TABLE IF NOT EXISTS surface_checks (
  id TEXT PRIMARY KEY, station TEXT NOT NULL, shift_day TEXT NOT NULL,
  observed_at INTEGER NOT NULL, received_at INTEGER NOT NULL, surface TEXT NOT NULL,
  result TEXT NOT NULL CHECK(result IN ('frost-observed','checked-none-seen')),
  UNIQUE(station,shift_day,observed_at,surface,result)
);
CREATE INDEX IF NOT EXISTS surface_checks_shift ON surface_checks(station,shift_day,observed_at);
