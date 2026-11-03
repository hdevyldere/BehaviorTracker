# FERPA and privacy notes

Student names together with behavior records are **education records** under FERPA. Software alone can't make a school FERPA-compliant: compliance also depends on how the school stores, shares and deletes the data. This page lists what the app handles for you and what the school must still do.

*This isn't legal advice. Have your district's technology or data-privacy lead review this before you go live. Most districts have one, even without a formal "privacy office."*

## What the app does

| Concern | How the app handles it |
|---|---|
| **Where data is stored** | Behavior records are stored only in the school's **central** Google Sheet. Classroom Sheets hold student names, cohorts, staff and schedules, but **no behavior records**. The central Sheet also holds imported copies of that classroom information on hidden `Import:` tabs, visible only to people the central Sheet is shared with. All of these Sheets are inside the school's Google Workspace for Education account. No other servers, databases, analytics or third-party services are involved. |
| **Data on classroom devices** | Nothing is saved on the device. The page uses no cookies or local storage, and text boxes have browser autofill turned off so names aren't remembered. The form clears after each save. If a save fails, the typed text stays on screen only until the page is closed. |
| **Who can submit** | Only signed-in accounts in the school's Google domain **and** listed on a classroom Sheet's `Staff` tab, and only for that classroom. Students have school accounts too, so the Staff lists matter. Changes to a Staff tab take effect when the central Sheet's import refreshes (up to about 30 minutes), or immediately when an administrator runs **Check classroom Sheets**. Removing someone is therefore not instant. For urgent removals, run Check classroom Sheets right after editing the Staff tab. |
| **Who can read records** | Only people the central Sheet is shared with. The app runs as the central Sheet's owner, so staff can add records without being able to see any. The app never displays existing records, and teachers editing a classroom Sheet see no behavior records there. |
| **Accountability** | Every record stores who entered it and when. |
| **Script permissions** | The narrowest Google offers for this kind of app: **only the central spreadsheet the script is attached to** (`spreadsheets.currentonly`). It has no access to any other Sheet or Drive file. It also uses the signed-in user's email address (`userinfo.email`) to check who's allowed, the Sheet's custom menu (`script.container.ui`), and the nightly deletion schedule (`script.scriptapp`). Classroom data reaches the central Sheet through Google's `IMPORTRANGE` formula, which an administrator approves **one classroom Sheet at a time** by clicking "Allow access". Your IT lead can review the code in `src/Code.gs` and the permissions in `src/appsscript.json`. |
| **Logs** | The code never writes student data to Apps Script logs. |
| **Deletion** | Automatic nightly deletion of records older than the number of days set on the `Settings` tab. Each run is logged with counts only. |
| **Input safety** | Entries are length-limited, and anything that looks like a spreadsheet formula is stored as plain text. |

## What the school must do

### Before go-live
- [ ] **Confirm the Google Workspace for Education agreement covers FERPA.** Google's Workspace for Education terms treat Google as a "school official" under FERPA, but your district's admin should confirm the district accepted them (including the Data Processing Amendment) in the Google Admin console.
- [ ] **Choose who owns the Sheet.** Use an administrator or role account, ideally in a **Shared Drive**, so records aren't tied to one teacher's account and aren't lost or orphaned when someone leaves.
- [ ] **Limit sharing.** Share the central Sheet only with staff who have a *legitimate educational interest*, such as administrators, counselors or the behavior team. Share each classroom Sheet only with that classroom's teacher(s). Set General access on every Sheet to **Restricted**, never "Anyone with the link."
- [ ] **Decide who manages Staff lists.** Teachers who can edit a classroom Sheet control who can log events for that classroom. Make sure teachers know to list only school accounts of staff who work in their room, and to remove people who leave.
- [ ] **Set retention to match your rules.** Many states and districts have records-retention schedules for discipline and behavior records, and some *require* keeping them for a minimum time. Set `Delete records after (days)` to fit your district's schedule, not a guess.
- [ ] **Agree on what goes in Notes.** Ask staff to write brief, objective descriptions of behavior. Avoid medical or diagnosis details, and avoid naming other students. Use Adults present only for adults.

### Ongoing
- [ ] Keep each classroom's `Staff` tab current. Remove staff who leave or change roles.
- [ ] Remove a classroom's row from the `Classrooms` tab when it closes, run **Check classroom Sheets** (which deletes that classroom's `Import:` tab), then delete its classroom Sheet.
- [ ] Delete classroom Sheets, or clear their Students tabs, at the end of each school year, since they contain student names.
- [ ] Classroom devices need a screen lock and should be signed in with school accounts only, never personal Google accounts.
- [ ] Avoid downloading the Sheet (Excel, CSV or PDF) to personal devices or emailing copies. Each copy is another place FERPA data lives, outside the deletion schedule.
- [ ] Don't paste real student records into AI tools, chat apps or support tickets.
- [ ] **Parent requests:** under FERPA, parents (and eligible students) may inspect their child's records. Filter the `Events` tab by student name to answer a request.

## Limits on deletion

When the script deletes rows, they disappear from the Sheet, but some copies can remain:

1. **Google Sheets version history.** Earlier versions of the central Sheet, which still contain the deleted rows, stay in **File → Version history** and can't be selectively removed. To remove them, an administrator can periodically, e.g. each school year:
   1. Make a fresh copy of the Sheet. Copies don't carry over version history.
   2. Re-deploy the web app from the copy and turn automatic deletion back on.
   3. Delete the old Sheet and empty it from Trash. In a Shared Drive, a manager must empty that drive's Trash.
2. **Google Vault or district retention policies** may keep copies according to district settings. That's normal and under the district's control, but you should know about it.
3. **Copies people downloaded** aren't affected. See "Ongoing" above.

## Data flow

```
Classroom device (browser, school account)
        │  HTTPS, Google sign-in, domain-only
        ▼
Apps Script web app (runs in the school's Google Workspace as the central Sheet's owner)
        │  checks the classroom's Staff tab ◄── reads ── Classroom Sheets (Students, Staff, schedules)
        │  validates the entry
        ▼
Central Google Sheet → Events tab  (shared only with authorized reviewers)
```

Nothing leaves Google Workspace at any step.
