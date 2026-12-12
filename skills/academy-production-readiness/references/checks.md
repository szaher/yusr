# Required evidence by gate
Use a matrix of workflow, role, expected result, observed result and proof. Include failure and recovery states. A sampled result covers only that sample.

## build
Inventory apps, APIs, jobs, stores, deployment manifests and CI. Reproduce locked install, type checks, lint, production build and required test suites. Compare CI with local results. Investigate skips, flakes, placeholder successes, dead routes, mocks, swallowed errors and disabled checks. Trace critical paths through persistence and reload.
## dependencies
Check direct and transitive lockfiles, runtime support, container images, CI actions and deprecated SDK calls. Review approved dependency reports and published advisories. Record installed and compatible fixed versions, affected scope, dates, source links, upgrade risks and regression commands. Separate routine updates from unsupported or materially affected components.
## privacy
Map student data from collection through exports, analytics, notifications, logs, backups and deletion. Check documented purpose, retention, consent, correction, guardian and age policies where applicable. Flag legal questions for local review. Inspect evidence for encryption, secret handling, least privilege, session revocation and sanitized errors. Review existing security regression results. Require independent security review where material risks remain.
## access
Compare the approved permissions matrix with isolated policy tests using synthetic users. Include guest, learner A and B, assigned and unassigned teachers, administrators and guardians where applicable. Verify expected allow and deny outcomes for grades, rosters, files, course downloads, drafts, answer visibility, exports and revoked enrollments. Check backend and storage policy evidence as well as UI.
## records
Follow two invented learners through signup, enrollment, edits, concurrent saves, interrupted progress, retries, completion, export and deletion. Reconcile expected IDs, names including Unicode, time zones, progress, grades and recipients against UI, API and synthetic persisted state. Check uniqueness, transaction boundaries and duplicate events.
## curriculum
Inventory every released lesson, asset, translation and question including externally hosted content. Reconcile published versions against the approved manifest. Track item ID, version, objective, source edition and section, discrepancy, reviewer and approval date. Check claims, units, examples, calculations, citations, diagrams, captions, prerequisites and translation meaning. Require qualified subject expert sign-off tied to the exact snapshot. Missing coverage, stale approvals or unresolved consequential contradictions block release. Never use model consensus as proof.
## assessment (optional)
Independently derive expected results from approved rules and synthetic responses. Compare actual stored and displayed scores. Include below, at and above threshold, rounding, weighted items, zero totals, partial credit, randomized order, ambiguous questions, timeouts, interrupted submissions, duplicate retries, retakes and regrading. Verify versioned keys, appeal history and certificate issue/revocation. For simple inclusive unrounded percentage rules add scores rows [earned, possible, thresholdPercent, observedPassBoolean]. For other policies use dedicated tests and leave scores empty.
## journeys
Verify signup, recovery, login, enrollment, lesson playback, completion, support, logout and instructor publishing. Check keyboard navigation, focus, contrast, screen reader labels, captions, mobile layout, localization, slow connections and actionable errors. Confirm saved state after refresh.
## operations
Review production defaults, migrations, backup restoration, rollback rehearsal, health probes, alerts, monitoring, cost caps and incident ownership. Require evidence of recovery against agreed targets. Use bounded local measurements for representative usage. Check latency, memory, query counts, worker retries and graceful shutdown. Separate estimates from measurements.
## payments (optional)
Use synthetic provider fixtures for purchases, failed charges, duplicate events, refunds, cancellations and entitlement changes. Reconcile amounts, currency and receipts.
## ai (optional)
Review approved source grounding, uncertainty handling, human approval, privacy, permissions, evaluation results by subject and language, provider retention and spend limits. Require human review before consequential grading or publication.
