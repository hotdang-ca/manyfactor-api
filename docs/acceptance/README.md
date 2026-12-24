# Phase acceptance reports

Every Manyfactor roadmap phase ends with a written acceptance review, even when the recommendation is **No-go**. When the last implementation ticket closes, offer the review as the next step. If the user asks to accept or close a phase, check for a report covering the current revisions first.

## Review checklist

1. **Pin the baseline.** Record the review date, relevant repositories, commit IDs and CI links for those exact revisions. Read the phase epic, its stories in [the roadmap](https://github.com/hotdang-ca/manyfactor-api/issues/13), child tickets and applicable ADRs.
2. **Review before fixing.** Check each story and exit criterion against evidence. Distinguish tested behavior, documented assumptions, deferred scope and unverified items. Keep remediation separate from the assessment.
3. **Exercise the integration.** Run representative user journeys across the real browser, API and isolated test database with controlled external providers. Record the checkpoints, substitutions and limits. If a run is unavailable, identify the missing evidence. Separate permanent CI coverage from one-off checks.
4. **Recommend a decision.** Choose **Go**, **Go with conditions** or **No-go**. Separate engineering acceptance from production readiness. Give each finding an ID, severity, impact on the next phase or release, and a proposed resolution. Link existing follow-up issues where available.
5. **Deliver both formats.** Use [Phase 1](phase-1.html) as the layout reference. Save the self-contained, responsive, print-friendly report as `manyfactor-api/docs/acceptance/phase-N.html` and add it to the archive below. Export the same HTML to `Manyfactor-Phase-N-Acceptance.pdf` at the workspace root. Check narrow-screen layout, printed page breaks and links. Share both paths with the user.
6. **Record sign-off separately.** Present the recommendation and outstanding conditions for approval. Once authorized, link the published report, CI evidence, decision and agreed follow-ups on the phase epic. Close only after acceptance and acknowledgment of conditions. For a No-go, keep the epic open and recheck blockers against the revised baseline.

## Archive

The API repository holds the canonical HTML reports. PDFs are portable exports. A report records the recommendation at review time; the linked epic records the final decision.

| Phase | Review date | Recommendation | Epic |
| --- | --- | --- | --- |
| [1 · Foundation, authentication hardening and ephemeral storage](phase-1.html) | 2026-12-24 | Go with conditions | [#14](https://github.com/hotdang-ca/manyfactor-api/issues/14) |
