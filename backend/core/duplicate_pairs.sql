CREATE VIEW report_duplicate_pairs AS
WITH images AS MATERIALIZED (
    SELECT r.id, json_extract(a.value, '$.sha256') AS hash
    FROM reports r, json_each(r.attachments) a
    WHERE r.attachments <> '[]'
)
SELECT r.id AS left_report_id, d.id AS right_report_id
FROM reports r JOIN reports d ON r.origin_ref = d.origin_ref AND r.id < d.id
UNION
SELECT r.id, d.id
FROM reports r JOIN reports d ON r.transaction_ref = d.transaction_ref AND r.id < d.id
UNION
SELECT r.id, d.id
FROM reports r JOIN reports d ON r.duplicate_digest = d.duplicate_digest AND r.id < d.id
UNION
SELECT a.id, b.id
FROM images a JOIN images b ON a.hash = b.hash AND a.id < b.id;
