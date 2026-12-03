BEGIN IMMEDIATE;

CREATE TABLE IF NOT EXISTS cases (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    outcome TEXT CHECK (outcome IN ('confirmed_fraud', 'no_fraud', 'inconclusive')),
    resolution TEXT,
    created_at TEXT NOT NULL,
    closed_at TEXT,
    CHECK (
        (status = 'open' AND outcome IS NULL AND resolution IS NULL AND closed_at IS NULL)
        OR (status = 'closed' AND outcome IS NOT NULL AND resolution IS NOT NULL AND closed_at IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    lookup_code TEXT NOT NULL UNIQUE,
    source TEXT NOT NULL CHECK (source IN ('in_app', 'email', 'cs', 'partner')),
    source_ref TEXT,
    origin_ref TEXT,
    dedup_key TEXT,
    request_digest TEXT NOT NULL,
    duplicate_digest TEXT NOT NULL,
    description TEXT NOT NULL,
    transaction_ref TEXT COLLATE BINARY,
    amount_vnd INTEGER CHECK (amount_vnd >= 0),
    urgent INTEGER NOT NULL DEFAULT 0 CHECK (urgent IN (0, 1)),
    status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'in_review', 'resolved')),
    attachments TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(attachments)),
    evidence_request TEXT,
    evidence_request_id TEXT,
    case_id TEXT REFERENCES cases(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (source, source_ref),
    UNIQUE (source, dedup_key),
    CHECK ((evidence_request IS NULL) = (evidence_request_id IS NULL))
);

CREATE TABLE IF NOT EXISTS entities (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id),
    kind TEXT NOT NULL CHECK (kind IN ('phone', 'bank_account', 'url')),
    role TEXT NOT NULL CHECK (role IN ('suspect', 'victim', 'hotline', 'unknown')),
    raw_value TEXT NOT NULL,
    normalized_value TEXT NOT NULL,
    issuer TEXT NOT NULL DEFAULT '',
    attachment_id TEXT,
    start_offset INTEGER,
    end_offset INTEGER,
    quote TEXT NOT NULL,
    verified INTEGER NOT NULL CHECK (verified IN (0, 1)),
    CHECK (
        (attachment_id IS NULL AND start_offset IS NOT NULL AND end_offset IS NOT NULL
         AND start_offset >= 0 AND end_offset > start_offset)
        OR (attachment_id IS NOT NULL AND start_offset IS NULL AND end_offset IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS report_links (
    id TEXT PRIMARY KEY,
    left_report_id TEXT NOT NULL REFERENCES reports(id),
    right_report_id TEXT NOT NULL REFERENCES reports(id),
    left_entity_id TEXT REFERENCES entities(id) ON DELETE CASCADE,
    right_entity_id TEXT REFERENCES entities(id) ON DELETE CASCADE,
    link_type TEXT NOT NULL CHECK (link_type IN ('evidence_backed', 'unconfirmed_similarity')),
    reason TEXT NOT NULL,
    similarity REAL CHECK (similarity BETWEEN 0.0 AND 1.0),
    created_at TEXT NOT NULL,
    CHECK (left_report_id < right_report_id),
    CHECK (
        (link_type = 'evidence_backed' AND left_entity_id IS NOT NULL AND right_entity_id IS NOT NULL
         AND similarity IS NULL)
        OR (link_type = 'unconfirmed_similarity' AND left_entity_id IS NULL AND right_entity_id IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS blacklist (
    kind TEXT NOT NULL CHECK (kind IN ('phone', 'bank_account', 'url')),
    normalized_value TEXT NOT NULL,
    issuer TEXT NOT NULL DEFAULT '',
    case_id TEXT NOT NULL REFERENCES cases(id),
    entity_id TEXT NOT NULL REFERENCES entities(id),
    created_at TEXT NOT NULL,
    PRIMARY KEY (kind, normalized_value, issuer)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY,
    report_id TEXT REFERENCES reports(id),
    case_id TEXT REFERENCES cases(id),
    action TEXT NOT NULL,
    actor TEXT NOT NULL,
    details TEXT NOT NULL CHECK (json_valid(details)),
    created_at TEXT NOT NULL,
    CHECK (report_id IS NOT NULL OR case_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS reports_inbox_idx ON reports(status, source, created_at);
CREATE INDEX IF NOT EXISTS reports_case_idx ON reports(case_id);
CREATE INDEX IF NOT EXISTS reports_duplicates_idx ON reports(duplicate_digest);
CREATE INDEX IF NOT EXISTS reports_origin_idx ON reports(origin_ref);
CREATE INDEX IF NOT EXISTS reports_transaction_idx ON reports(transaction_ref);
CREATE INDEX IF NOT EXISTS entities_match_idx ON entities(kind, normalized_value, issuer, role, verified);
CREATE INDEX IF NOT EXISTS entities_report_idx ON entities(report_id);
CREATE UNIQUE INDEX IF NOT EXISTS report_links_exact_idx
    ON report_links(left_entity_id, right_entity_id) WHERE link_type = 'evidence_backed';
CREATE UNIQUE INDEX IF NOT EXISTS report_links_pattern_idx
    ON report_links(left_report_id, right_report_id) WHERE link_type = 'unconfirmed_similarity';
CREATE INDEX IF NOT EXISTS report_links_left_idx ON report_links(left_report_id);
CREATE INDEX IF NOT EXISTS report_links_right_idx ON report_links(right_report_id);
CREATE INDEX IF NOT EXISTS audit_case_idx ON audit_logs(case_id);
CREATE INDEX IF NOT EXISTS audit_report_idx ON audit_logs(report_id);

CREATE VIEW IF NOT EXISTS report_duplicate_pairs AS
SELECT r.id AS left_report_id, d.id AS right_report_id
FROM reports r JOIN reports d ON r.id < d.id AND (
    r.origin_ref = d.origin_ref
    OR r.transaction_ref = d.transaction_ref
    OR r.duplicate_digest = d.duplicate_digest
    OR EXISTS (
        SELECT 1 FROM json_each(r.attachments) a
        JOIN json_each(d.attachments) b
            ON json_extract(a.value, '$.sha256') = json_extract(b.value, '$.sha256')
    )
);

CREATE VIEW IF NOT EXISTS visible_report_links AS
SELECT l.* FROM report_links l
WHERE NOT EXISTS (
    SELECT 1 FROM report_duplicate_pairs p
    WHERE p.left_report_id = l.left_report_id AND p.right_report_id = l.right_report_id
);

PRAGMA user_version = 2;
COMMIT;
