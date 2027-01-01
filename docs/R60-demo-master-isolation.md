# R60 – Shared plant master: presentation isolation

Scope: RP-03/RP-09; PC-A03/PC-A09; based on R59
`91b2c0b304c42ce172829a480384767cbaa2a594`.

The shared local IndexedDB master contains data from both workspaces and direct
spreadsheet imports without workspace provenance. The existing "open own record"
check does not restrict displayed master data. Do not expose this shared store in
the demo, even if an entry has a demo reference. The demo continues to use its
separate existing synthetic plant portfolio and existing isolated catalog paths.

- No shared master launcher, embedded listing, search, preview, export or direct
  shared-master import in presentation mode. Unknown/unreadable workspace mode
  fails closed at the shared UI.
- Shared-view callbacks check the workspace before rendering or acting; async
  reads recheck before display, and mounted views revoke their access on a
  workspace storage event. Pending UI writes recheck before the IndexedDB
  transaction writes. These are local presentation safeguards, not server-side
  authorization or guarantees about every historic tab or in-flight operation.
- Personal-mode shared master behavior and legacy plant data/schema remain
  unchanged. No migration, deletion, cloud access or new catalog records.
- App and shared module cache identity: `0.12.1-r60-demo-isolation`.

Automated coverage: shared-mode gate, fail-closed storage, no read or write from
blocked mounts, late-read suppression, and guarded transaction; browser fixture
contains synthetic personal, demo and unscoped canaries and checks stale callbacks,
normal demo portfolio/search and blocked direct import. Existing personal-mode
master and bulk-import tests remain unchanged.

Build/test evidence is tracked per commit. Local Node-only regression is not a
substitute for the complete GitHub browser regression. Real-device visual
acceptance, full workspace isolation/old-tab coordination and productive
backup/restore are separate outstanding gates. No deployment from this package.
