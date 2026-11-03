# Rollout plan

This page covers getting Apricot (the Behavior Tracker) from a test copy into everyday use across the schools. Detailed setup steps are in the [README](../README.md). Privacy requirements are in [FERPA.md](FERPA.md).

**Guides that go with this plan**
- [Teacher guide: setting up your classroom Sheet](TEACHER-GUIDE.md)
- [Staff guide: logging an event](STAFF-GUIDE.md) (one page, printable)
- [Pilot checklist and feedback form](PILOT-CHECKLIST.md)

## Who does what

| Role | Responsibilities |
|---|---|
| **Project lead** | Runs this plan, coordinates sign-off, the pilot and rollout |
| **District IT / data-privacy lead** | Reviews privacy and permissions; checks Google Workspace settings |
| **School tracker administrator** (one per school) | Owns the school's central Sheet. Adds classrooms, clicks "Allow access", runs Check classroom Sheets, handles corrections |
| **Classroom teachers** | Fill in and maintain their classroom Sheet (students, cohorts, staff, schedule) |
| **Classroom staff** | Log events with the app |

## Phase 1: Final testing (test copy, made-up data only)

Some parts can only be confirmed in a real Google account. Work through **Part A** of the [pilot checklist](PILOT-CHECKLIST.md) before going further.

- [ ] Everything in Pilot checklist Part A passes
- [ ] On the test account, the old, broader permission is removed at https://myaccount.google.com/permissions

## Phase 2: Sign-off (before any real student data)

- [ ] **IT / privacy review.** Share [FERPA.md](FERPA.md), [`src/appsscript.json`](../src/appsscript.json) (the permissions) and [`src/Code.gs`](../src/Code.gs) with the district IT or data-privacy lead.
- [ ] **Workspace agreement.** IT confirms the district accepted the Google Workspace for Education terms, including the Data Processing Amendment.
- [ ] **Workspace settings.** IT confirms Apps Script web apps are allowed, and that "Who has access: Anyone within [domain]" is available when deploying.
- [ ] **Retention period.** Agree the number of days behavior records are kept, based on the district's records-retention schedule. This goes on each central Sheet's `Settings` tab.
- [ ] **Owner account.** Decide which account owns each school's central Sheet. Use a role or admin account, ideally in a Shared Drive. The app runs as this account and stops working if the account is removed.
- [ ] **Notes guidance.** Agree what staff should and shouldn't write in Notes. The [staff guide](STAFF-GUIDE.md) has a starting point.
- [ ] **Shared lists.** Agree the behavior list, location names and family relations so all classrooms use the same wording.

## Phase 3: Pilot (1–2 classrooms, 1–2 weeks)

1. Set up **one school's** central Sheet for real, following README steps 1–5.
2. Pick 1–2 classrooms with willing teachers. Ideally include one with several cohorts and a busy schedule.
3. Teachers set up their classroom Sheets using the [teacher guide](TEACHER-GUIDE.md).
4. Set up the classroom devices and walk staff through the [staff guide](STAFF-GUIDE.md). This takes about 10 minutes.
5. Run the pilot using **Parts B–D** of the [pilot checklist](PILOT-CHECKLIST.md).
6. At the end, collect the feedback form (Part E) and make the go/no-go decision (Part F).

## Phase 4: Rollout

Once the pilot is approved and any fixes are in:

**For each school**
- [ ] Central Sheet created by the owner account. Code pasted in; **Set up tabs** run.
- [ ] `Lists`, `School Staff` and `Settings` filled in (school name and retention days).
- [ ] Classroom template created (README step 2). One copy per classroom, each shared with its teacher as **Editor**.
- [ ] Teachers fill in their classroom Sheets. Set a deadline about a week before go-live.
- [ ] **Add a classroom…** done for each classroom, with **Allow access** clicked on each `Import:` tab.
- [ ] **Check classroom Sheets** shows ✓ for every classroom, and any ⚠ warnings are fixed.
- [ ] **Deploy → New deployment** (Web app, Execute as *Me*, access *Anyone within [domain]*). Record the link.
- [ ] **Turn on automatic deletion.**
- [ ] Central Sheet sharing checked. Only reviewers have access, and General access is **Restricted**.

**For each classroom device**
- [ ] Signed in to the browser with a school account that's on the classroom's Staff tab, and **only** that account.
- [ ] App link bookmarked, or added to the home screen on iPhone/iPad (Share → Add to Home Screen).
- [ ] Screen lock turned on.
- [ ] A test event logged with a made-up name, and the administrator deletes that row from `Events`.

**Suggested order:** finish one school completely, then the next. Classrooms can join one at a time; a classroom without a classroom Sheet simply can't use the app yet.

## Phase 5: Ongoing upkeep

| How often | Who | Task |
|---|---|---|
| As needed | Teacher | Update the Staff tab when staff join or leave, and the schedule when it changes |
| As needed | Administrator | After an urgent staff removal, run **Check classroom Sheets** so it takes effect right away |
| As needed | Administrator | Correct or delete mistaken events directly on the `Events` tab (staff can't edit after saving) |
| Weekly (first month) | Administrator | Run **Check classroom Sheets** and fix any ⚠ warnings; skim `Events` for odd entries |
| Monthly | Administrator | Check the `Deletion Log` shows nightly runs; tidy duplicate behaviors on `Lists` |
| Each code update | Administrator | Paste the new code, run **Set up tabs**, then **Deploy → Manage deployments → Edit → New version** (the link stays the same) |
| Each school year | Administrator | Start a fresh central Sheet copy to clear version history (see "Limits on deletion" in [FERPA.md](FERPA.md)); clear or delete last year's classroom Sheets; review Staff tabs |
