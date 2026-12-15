CREATE TABLE scores (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  class_name  TEXT    NOT NULL DEFAULT '',
  class_key   TEXT    NOT NULL DEFAULT '',
  correct     INTEGER NOT NULL,
  points      INTEGER NOT NULL,
  total_time  REAL    NOT NULL,
  best_streak INTEGER NOT NULL DEFAULT 0,
  leaves      INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX scores_rank_idx ON scores (correct DESC, total_time ASC);
CREATE INDEX scores_class_idx ON scores (class_key);
