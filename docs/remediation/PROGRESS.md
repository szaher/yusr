# Remediation progress

Branch: `remediation/production-readiness` (local only; nothing pushed or deployed). Final commit at time of writing: `c652212` plus the documentation commit that adds this file.

**Status vocabulary.** My own fixes are **PENDING_VERIFICATION**, never VERIFIED. Verification must be done by someone other than the author (see `VERIFICATION-HANDOVER.md`).

| ID | Priority | Title | Status | Commit(s) | Human decision |
|---|---|---|---|---|---|
| F-01 | P0 | Destructive schema sync on every start | PENDING_VERIFICATION | 239d7b1 | B-09 |
| F-15 | P0 | Published default admin and demo credentials | PENDING_VERIFICATION | 239d7b1, aa96fb8 | B-08 |
| F-03 | P0 | Missing role and object authorization on dashboard pages | PENDING_VERIFICATION | a52784e | B-03 |
| F-02 | P0 | Exams with recitation or unanswered questions cannot be graded | PENDING_VERIFICATION | 242ab2f | — |
| F-04 | P1 | Public, cacheable recitation audio; unrestricted upload | PENDING_VERIFICATION | da1a534 | B-03 |
| F-05 | P1 | maxAttempts bypass; answers revealed while retakes remain | PENDING_VERIFICATION | 242ab2f | B-01 |
| F-06 | P1 | Pooled-exam percentage uses the wrong denominator | PENDING_VERIFICATION | 242ab2f | B-01, B-02 |
| F-09 | P1 | Broken test/lint/CI gates | PENDING_VERIFICATION | 5040a60, a55071e, c652212 | — |
| F-10 | P1 | Critical dependency advisories | PENDING_VERIFICATION | ed27a39 | B-11 |
| F-12 | P1 | Password reset unusable in production; plaintext tokens | **BLOCKED** (mail); technical part done | 0b3e1bf | B-04 |
| F-13 | P1 | Uploads lost on re-create; incomplete backups; floating image tag | PENDING_VERIFICATION | 8a75977 | B-06 |
| F-14 | P1 | No privacy/consent framework; private data cached offline | **BLOCKED** (legal); technical part done | 51302d6 | B-05 |
| F-07 | P2 | Timer start and expiry not enforced server-side | PENDING_VERIFICATION | 242ab2f | B-01 |
| F-08 | P2 | Unbounded manual scores | PENDING_VERIFICATION | 242ab2f | B-01 |
| F-11 | P2 | Exports unusable / CSV injection / truncation | PENDING_VERIFICATION | 647514e | — |
| F-16 | P2 | Revoked sessions stay half-valid | PENDING_VERIFICATION | 6cd557e | — |
| F-17 | P2 | Login throttling bypassable | PENDING_VERIFICATION | bbcd0a3 | B-10 |
| F-18 | P3 | BOM in ayah 1:1, notification ownership, headers, deprecated middleware | PENDING_VERIFICATION | 9d4227d | B-07 (ack) |
| N-01 | P3 | Missing admin organization labels (new, found by E2E) | PENDING_VERIFICATION | 086b8f2 | — |
| CUR-01 | P1 | Curriculum gate: no qualified reviewer sign-off | **BLOCKED** | — | B-07 |

No finding turned out to be a false positive: every audit finding was reproduced before it was fixed (`PLAN.md` § validation).

## Completion criteria

| Criterion | State |
|---|---|
| All actionable P0/P1 findings addressed | Yes. All 4 P0 fixed. P1: 6 fixed; F-12 and F-14 have their technical parts fixed and are blocked on mail provider and legal input; CUR-01 needs a human reviewer. |
| Remaining findings documented | `REMAINING-RISKS.md`, `BLOCKERS.md` |
| Production build passes | Yes (`evidence/final/build.log`) |
| Regression tests pass | Unit 38/38, integration 14/14, E2E 69/69 (`REGRESSION-TESTS.md`) |
| No known regressions | None known. Full E2E suite green with retries disabled. |
| Human decisions identified | `BLOCKERS.md` B-01 … B-12 |
| Independent verification handover | `VERIFICATION-HANDOVER.md` |

## Release recommendation

**Not yet GO.** The code-level blockers from the audit are fixed, pending independent verification. Release still requires:
- the human decisions B-01 (grading rules), B-03 (role matrix), B-05 (privacy and consent for minors) and B-07 (curriculum sign-off)
- an independent verification pass
- a green CI run
- release approval (B-12)
