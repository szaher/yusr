# F-10 dependency audit (`pnpm audit --prod --json`)

| Stage | critical | high | moderate | low |
|---|---|---|---|---|
| Audit baseline (all deps, `pnpm audit`, from audit report) | 10 | 55 | 80 | 10 |
| After next 16.5.1 / next-auth beta.32 (prod) | 2 | 36 | 54 | 7 |
| + Prisma 7.10.1, zod 4.6.7, shadcn → devDependencies | 1 | 19 | 9 | 3 |
| + in-range transitive refresh (final) | 0 | 4 | 6 | 1 |

## Remaining high advisories (final)

| Package | Advisory | Path | Why not fixed |
|---|---|---|---|
| browserslist | GHSA-c83g-rgw3-j3cx | `.>@serwist/next>browserslist` | Exact pin `4.28.2` in `@serwist/next@9.5.11` (build-time service-worker bundling only) |
| browserslist | GHSA-73wf-gq98-2v4g | `.>@serwist/next>browserslist` | Exact pin `4.28.2` in `@serwist/next@9.5.11` (build-time service-worker bundling only) |
| zod | GHSA-mrhx-c7xc-m3w5 | `.>@serwist/next>zod` | Exact pin `4.4.1` in `@serwist/next`/`@serwist/build` (build-time); the app itself now uses zod 4.6.7 |
| effect | GHSA-7589-6fvf-x4pw | `.>prisma>@prisma/config>effect` | Exact pin `3.20.0` in `@prisma/config@7.10.1` (Prisma CLI config loader, used by `migrate deploy`/`db seed` at container start, not by request handling) |

Direct runtime advisories cleared: next (GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr, GHSA-pc58-hwjq-p385, GHSA-m99w-x7hq-7vfj) and next-auth (GHSA-8fpg-xm3f-6cx3) no longer appear.
