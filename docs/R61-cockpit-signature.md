# R61 — Cockpit Signature Experience
Basis: R60, ebb2a8cc9fad9f5334242186dcd9210b08861738 (see Git history for authoritative SHA).
Release revision: 0.12.1-r61-cockpit-signature; package version unchanged.

## Scope
- Responsive topbar: explicit flex sizing, wrapping where necessary, bounded plant selector and profile; mobile plant-record navigation retained.
- Compact demo banner; all existing demo actions and explicit demo identification retained.
- Compact daily cockpit, existing regional filter integrated into hero.
- Five preview rows each for prioritized tasks and chronological appointments; complete counts and full-view links retained.
- Explicit simulated order descriptor in demo; no change to order handling, storage, permissions, routing, integration, or synthetic data.
- App and stylesheet revisions plus service-worker cache revision synchronized.

## Acceptance
- No overlap between plant selection and profile at 320, 390, 768, 1024, 1180 and 1363 CSS px and no clipping of banner buttons or hero.
- Five quick actions, complete task KPI and navigation, unchanged filter and task priority ordering; full appointment view reachable.
- Test only with synthetic fixtures in a separate browser context. Existing workflow runs with deploy=false.
- Actual iPhone/iPad and visual acceptance remain separate from automated layout checks. No deployment until explicit release approval.
