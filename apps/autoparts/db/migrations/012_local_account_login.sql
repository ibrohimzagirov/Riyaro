-- Only new local accounts that explicitly choose a password receive a credential.
-- Historical unverified contacts never become an account-recovery mechanism.
CREATE TABLE local_account_credentials (
  user_id text PRIMARY KEY REFERENCES demo_users(id) ON DELETE CASCADE,
  password_hash text NOT NULL CHECK (password_hash ~ '^scrypt\$32768\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE local_auth_attempts (
  bucket_key text NOT NULL CHECK(bucket_key='global' OR bucket_key ~ '^[a-f0-9]{64}$'),
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 121),
  PRIMARY KEY(bucket_key,window_start)
);
CREATE INDEX local_auth_attempts_expiry ON local_auth_attempts(window_start);
