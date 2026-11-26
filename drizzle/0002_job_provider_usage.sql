CREATE TABLE job_provider_usage (
  provider TEXT NOT NULL,
  month TEXT NOT NULL,
  requests INTEGER NOT NULL CHECK (requests > 0),
  PRIMARY KEY(provider,month)
) STRICT;
