INSERT OR IGNORE INTO site_rule (site_id, rule_id, enabled)
SELECT id, 'google-search.hide-ai-overviews', 0 FROM site WHERE id = 'google-search';

CREATE TABLE profile_runtime_v10 (
    profile_id TEXT PRIMARY KEY REFERENCES profile(id), session_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL, ack_revision INTEGER, origins TEXT NOT NULL DEFAULT '[]',
    protocol INTEGER NOT NULL DEFAULT 1 CHECK (protocol BETWEEN 1 AND 10)
);
INSERT INTO profile_runtime_v10 SELECT profile_id, session_id, expires_at, ack_revision, origins, protocol FROM profile_runtime;
DROP TABLE profile_runtime;
ALTER TABLE profile_runtime_v10 RENAME TO profile_runtime;
