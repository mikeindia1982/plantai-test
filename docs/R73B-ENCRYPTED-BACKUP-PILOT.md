# R73b / RP-02.f – encrypted backup pilot

## Scope and gate

R73a #101: 354 passing regressions. Real standalone iPhone diagnosis: 1,412
localStorage plants, 0 IDB plants, 3 recovery-prefix settings keys, 3 unknown
localStorage keys and 1 unknown database (diagnostic registry). The latter are
not proof that the RP-02 export registry omits the same keys.

Personal workspace only; the user explicitly creates a local file from the
existing RP-02 allowlisted, double-read snapshot. All recognized stores,
including the exact tagged recovery records and original binary hashes, are
preserved. Unknown database/key values and explicit secret exclusions are not
exported, and unknown/excluded inventories are reported by count. Inactive
allowlisted snapshots and nested sensitive contents can be included in the
encrypted file. A missing legacy DB is reported; an absent main DB, missing
primary, unknown keys/DBs, or unexpected stores remain gaps. No raw identifiers
or contents in the UI summary. No upload, plaintext export through this new
path, browser storage write, activation, schema upgrade or restore. Existing
legacy partial-backup code and fixed test-only restore guard remain separate.

## Envelope v1

The binary file uses a fixed ASCII magic/version (`PLANTAI-BACKUP-1\n`),
16 random salt bytes, 12 random IV bytes, and AES-256-GCM ciphertext including
a 128-bit tag. Header is authenticated as additional data. PBKDF2-HMAC-SHA-256
with 600,000 iterations derives a nonextractable key from an independently
chosen password (minimum 12 characters). The plaintext is the unchanged RP-02
canonical JSON snapshot with SHA-256 payload hash and per-binary hashes.
Maximum plaintext 32 MiB; existing cumulative limits remain. A wrong password,
changed header/ciphertext, incorrect hash, or unsupported version is rejected.
No password or file contents are stored by this UI. Password loss is final;
keep a strong password separately. No independent cryptographic audit yet.

File preparation is not proof of durable external storage. The user must save
to Files or a protected chosen destination, and reselect that actual file for
local authenticated decryption, checksum and validator review. Validator
findings cannot be promoted to restore readiness; a structurally intact but
domain-invalid encrypted copy is retained as emergency evidence. Recovery
counts distinguish prefix records, formal R72c shape, absent source parent,
same draft ID in primary and base-update conflicts. Counts are not proof that
all drafts are unique or fully semantically valid.

## Regression / manual acceptance

- Mocked export reports omissions, exact allowlisted plant values, missing DBs,
  password validation, randomness, wrong-password and tamper rejection, size
  gate, invalid-domain copy and separate workspace gate.
- Real-schema isolated Chromium offline fixture: 1,412 synthetic plants,
  three valid recovery drafts, PDF bytes, unknown database and keys; source
  hash/raw localStorage unchanged and encrypted file reread.
- Existing strictly fixed synthetic restore fixture crosses the encrypted file
  envelope before the already guarded target restore. No real-data restore
  entrypoint in the PWA.
- Actual installed iPhone: save and reselect the file with the same password;
  compare plant count and recovery counts with R73a; resolve inventory and
  domain gaps before authorizing a migration. Obtain independently protected
  copy. No destructive changes or disabling legacy backups in R73b.

Regression and deployment are manually triggered by the user. The reported
device snapshot is research evidence and not a migrated data source.
