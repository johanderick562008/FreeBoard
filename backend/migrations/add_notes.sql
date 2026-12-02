-- FreeBoard Notes (Dec 2026): a short note above your avatar, gone at midnight (IST),
-- shared with everyone who can see your timetable, your secret Close friends list, or people you pick.
-- Friends can react with one emoji. Run once in TiDB (the backend also creates these if missing).

CREATE TABLE IF NOT EXISTS notes (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT      NOT NULL,
  body        VARCHAR(60) NOT NULL,
  audience    VARCHAR(8)  NOT NULL DEFAULT 'board',   -- board | close | pick
  created_at  DATETIME    NOT NULL,                   -- UTC
  expires_at  DATETIME    NOT NULL,                   -- UTC (= next midnight in India)
  UNIQUE KEY uq_notes_user (user_id),                 -- one note per person
  KEY ix_notes_expires (expires_at)
) DEFAULT CHARSET = utf8mb4;

-- Who a Close friends / Pick people note was shared with (empty for 'board' notes)
CREATE TABLE IF NOT EXISTS note_audience (
  note_id    BIGINT NOT NULL,
  viewer_id  BIGINT NOT NULL,
  PRIMARY KEY (note_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS note_views (
  note_id    BIGINT   NOT NULL,
  viewer_id  BIGINT   NOT NULL,
  seen_at    DATETIME NOT NULL,
  PRIMARY KEY (note_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS note_reactions (
  note_id     BIGINT      NOT NULL,
  user_id     BIGINT      NOT NULL,
  emoji       VARCHAR(16) NOT NULL,
  created_at  DATETIME    NOT NULL,
  PRIMARY KEY (note_id, user_id)
) DEFAULT CHARSET = utf8mb4;

-- Each person's secret Close friends list. Only the owner ever reads it.
CREATE TABLE IF NOT EXISTS close_friends (
  owner_id    BIGINT NOT NULL,
  friend_id   BIGINT NOT NULL,
  PRIMARY KEY (owner_id, friend_id)
);
