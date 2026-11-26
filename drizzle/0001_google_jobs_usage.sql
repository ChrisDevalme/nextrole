CREATE TABLE google_jobs_usage (
  month TEXT PRIMARY KEY,
  requests INTEGER NOT NULL CHECK (requests > 0)
) STRICT;
