# Full E2E suite

Disposable database `yusr_test` (guard: name must end in _test), synthetic seed (SEED_DEMO_DATA=basic), Chromium, 1 worker.

## Run 1 (after a55071e, retries=2): 54 passed, 9 failed, 6 skipped (dependents)

All 9 failures were in spec files this branch had not modified; each is a test-side defect:

| Spec | Cause | Fix |
|---|---|---|
| student/{sessions,assignments,leave-requests,tickets} view | `h1.or(empty).or(main)` matched several elements (Playwright strict mode) | `.first()`: same meaning |
| student/tickets create | subject shown as link and paragraph (strict mode) | `.first()` |
| admin/organization create level | test level name equals a seeded demo level; cleanup deleted by that name | unique test names |
| admin/users deactivate (+ ban, skipped) | test never confirmed the ConfirmDialog, already on main | click the dialog's confirm button |
| moderator/students search | URL read before SearchInput's debounce | `expect(page).toHaveURL(/search=/)` |
| admin/dashboard stat cards | stale labels; the page shows analytics KPI cards | assert the five rendered KPI labels |

The run also showed MISSING_MESSAGE for admin.organization.* (real UI bug, fixed as N-01 in 086b8f2).

## Run 2 (after the test fixes, retries=0)

```
[1/69] [chromium] › e2e/admin/dashboard.spec.ts:4:7 › Admin dashboard › loads with the correct title
[2/69] [chromium] › e2e/admin/dashboard.spec.ts:12:7 › Admin dashboard › displays the KPI stat cards
[3/69] [chromium] › e2e/admin/dashboard.spec.ts:26:7 › Admin dashboard › sidebar navigation links are visible
[4/69] [chromium] › e2e/admin/enrollment.spec.ts:32:7 › Admin Enrollment Management › enrollment page loads with correct title
[5/69] [chromium] › e2e/admin/enrollment.spec.ts:40:7 › Admin Enrollment Management › pending student appears in the enrollment table
[6/69] [chromium] › e2e/admin/enrollment.spec.ts:56:7 › Admin Enrollment Management › approve button changes enrollment status
[7/69] [chromium] › e2e/admin/enrollment.spec.ts:95:7 › Admin Enrollment Management › reject button changes enrollment status
[8/69] [chromium] › e2e/admin/enrollment.spec.ts:127:7 › Admin Enrollment Management › approve and reject buttons have type=submit (regression)
[9/69] [chromium] › e2e/admin/feature-flags.spec.ts:4:7 › Feature flags management › feature flags page loads with title
[10/69] [chromium] › e2e/admin/feature-flags.spec.ts:11:7 › Feature flags management › toggle a feature flag changes its status
[11/69] [chromium] › e2e/admin/feature-flags.spec.ts:36:7 › Feature flags management › toggle button has type=submit (regression)
[12/69] [chromium] › e2e/admin/organization.spec.ts:6:7 › Admin organization management (levels, classes, groups) › create level
[13/69] [chromium] › e2e/admin/organization.spec.ts:34:7 › Admin organization management (levels, classes, groups) › create class under level
[14/69] [chromium] › e2e/admin/organization.spec.ts:64:7 › Admin organization management (levels, classes, groups) › create group under class without moderator
[15/69] [chromium] › e2e/admin/organization.spec.ts:99:7 › Admin organization management (levels, classes, groups) › create group with moderator
[16/69] [chromium] › e2e/admin/organization.spec.ts:148:7 › Admin organization management (levels, classes, groups) › cleanup test data
[17/69] [chromium] › e2e/admin/users.spec.ts:4:7 › Admin users management › users list renders with title and admin user visible
[18/69] [chromium] › e2e/admin/users.spec.ts:19:7 › Admin users management › create moderator via form
[19/69] [chromium] › e2e/admin/users.spec.ts:58:7 › Admin users management › duplicate email shows error
[20/69] [chromium] › e2e/admin/users.spec.ts:85:7 › Admin user actions › promote user to moderator
[21/69] [chromium] › e2e/admin/users.spec.ts:123:7 › Admin user actions › deactivate user
[22/69] [chromium] › e2e/admin/users.spec.ts:150:7 › Admin user actions › reactivate user
[23/69] [chromium] › e2e/admin/users.spec.ts:177:7 › Admin user actions › ban user
[24/69] [chromium] › e2e/auth/login.spec.ts:7:7 › Login flow › valid admin login redirects to admin dashboard
[25/69] [chromium] › e2e/auth/login.spec.ts:20:7 › Login flow › invalid credentials shows Arabic error message
[26/69] [chromium] › e2e/auth/login.spec.ts:34:7 › Login flow › login page renders with Arabic labels and RTL direction
[27/69] [chromium] › e2e/auth/register.spec.ts:7:7 › Registration flow › successful registration shows pending review message
[28/69] [chromium] › e2e/auth/register.spec.ts:38:7 › Registration flow › password too short shows validation error
[29/69] [chromium] › e2e/auth/register.spec.ts:59:7 › Registration flow › passwords mismatch shows validation error
[30/69] [chromium] › e2e/auth/register.spec.ts:78:7 › Registration flow › duplicate email shows error
[31/69] [chromium] › e2e/auth/register.spec.ts:97:7 › Registration flow › registration when enrollment closed redirects to enrollment-closed page
[32/69] [chromium] › e2e/auth/reset-password.spec.ts:7:7 › Reset password flow › forgot password form renders with Arabic labels
[33/69] [chromium] › e2e/auth/reset-password.spec.ts:22:7 › Reset password flow › submit email shows success message
[34/69] [chromium] › e2e/auth/reset-password.spec.ts:36:7 › Reset password flow › invalid reset token shows error message
[35/69] [chromium] › e2e/guards.spec.ts:7:7 › Route protection › unauthenticated user visiting admin dashboard is redirected to login
[36/69] [chromium] › e2e/guards.spec.ts:16:7 › Route protection › unauthenticated user visiting student dashboard is redirected to login
[37/69] [chromium] › e2e/i18n.spec.ts:7:7 › i18n and RTL/LTR › Arabic page has dir=rtl and lang=ar
[38/69] [chromium] › e2e/i18n.spec.ts:15:7 › i18n and RTL/LTR › English page has dir=ltr and lang=en
[39/69] [chromium] › e2e/i18n.spec.ts:23:7 › i18n and RTL/LTR › Arabic content renders on Arabic route
[40/69] [chromium] › e2e/landing.spec.ts:7:7 › Landing page › renders hero title
[41/69] [chromium] › e2e/landing.spec.ts:17:7 › Landing page › hero CTA links to register when enrollment is open
[42/69] [chromium] › e2e/landing.spec.ts:37:7 › Landing page › features section is visible
[43/69] [chromium] › e2e/landing.spec.ts:45:7 › Landing page › Quran verse is displayed
[44/69] [chromium] › e2e/moderator/attendance.spec.ts:6:7 › Moderator attendance › moderator can view attendance page
[45/69] [chromium] › e2e/moderator/dashboard.spec.ts:6:7 › Moderator dashboard › moderator dashboard loads
[46/69] [chromium] › e2e/moderator/sessions.spec.ts:6:7 › Moderator sessions › moderator can view sessions page
[47/69] [chromium] › e2e/moderator/students.spec.ts:6:7 › Moderator students › moderator can view students page
[48/69] [chromium] › e2e/moderator/students.spec.ts:15:7 › Moderator students › moderator can search students
[49/69] [chromium] › e2e/security/access-control.spec.ts:6:7 › Role-based access control › student cannot access admin dashboard
[50/69] [chromium] › e2e/security/access-control.spec.ts:17:7 › Role-based access control › student cannot access moderator dashboard
[51/69] [chromium] › e2e/security/access-control.spec.ts:31:7 › Role-based access control › moderator cannot access admin dashboard
[52/69] [chromium] › e2e/security/staff-pages.spec.ts:21:9 › F-03 staff pages deny learners › student is redirected away from /ar/admin/users
[53/69] [chromium] › e2e/security/staff-pages.spec.ts:21:9 › F-03 staff pages deny learners › student is redirected away from /ar/admin/enrollment
[54/69] [chromium] › e2e/security/staff-pages.spec.ts:21:9 › F-03 staff pages deny learners › student is redirected away from /ar/admin/audit-logs
[55/69] [chromium] › e2e/security/staff-pages.spec.ts:21:9 › F-03 staff pages deny learners › student is redirected away from /ar/admin/settings
[56/69] [chromium] › e2e/security/staff-pages.spec.ts:21:9 › F-03 staff pages deny learners › student is redirected away from /ar/admin/feature-flags
[57/69] [chromium] › e2e/security/staff-pages.spec.ts:21:9 › F-03 staff pages deny learners › student is redirected away from /ar/admin/dashboard
[58/69] [chromium] › e2e/security/staff-pages.spec.ts:21:9 › F-03 staff pages deny learners › student is redirected away from /ar/moderator/students
[59/69] [chromium] › e2e/security/staff-pages.spec.ts:21:9 › F-03 staff pages deny learners › student is redirected away from /ar/support/dashboard
[60/69] [chromium] › e2e/security/staff-pages.spec.ts:45:7 › F-03 moderator object-level isolation › moderator cannot open attendance of a student outside their groups
[61/69] [chromium] › e2e/security/staff-pages.spec.ts:57:7 › F-03 moderator object-level isolation › moderator cannot open memorization of a student outside their groups
[62/69] [chromium] › e2e/security/staff-pages.spec.ts:66:7 › F-03 moderator object-level isolation › moderator can open attendance of their own student
[63/69] [chromium] › e2e/student/assignments.spec.ts:7:7 › Student assignments › student can view assignments page
[64/69] [chromium] › e2e/student/dashboard.spec.ts:7:7 › Student dashboard › approved student sees dashboard
[65/69] [chromium] › e2e/student/dashboard.spec.ts:41:7 › Student dashboard › student sidebar shows only student nav items
[66/69] [chromium] › e2e/student/leave-requests.spec.ts:7:7 › Student leave requests › student can view leave requests page
[67/69] [chromium] › e2e/student/sessions.spec.ts:7:7 › Student sessions › student can view sessions page
[68/69] [chromium] › e2e/student/tickets.spec.ts:7:7 › Student tickets › student can view tickets page
[69/69] [chromium] › e2e/student/tickets.spec.ts:50:7 › Student tickets › student can create a support ticket
  69 passed (1.7m)
```
