# BehaviorTracker

A tap-to-record tool for classroom behavior events. Staff see it as **Apricot**; the Sheet menu and setup files keep the name Behavior Tracker. Each classroom keeps its own small setup Sheet with students, cohorts, staff and a weekly schedule. Every event from every classroom is saved to **one central Google Sheet per school**.

- Works on phones, iPads and laptops. There's nothing to install: it's just a web page, with one address per school.
- No typing needed for most events. Tap the student, the behavior(s), who was affected, and check the location. Then tap **Save event**.
- The app shows the cohort scheduled right now, and fills in the location from the classroom's schedule.
- Only staff listed on a classroom's Staff tab, signed in with a school Google account, can log events for that classroom.
- Event records live only in the central Sheet, which only administrators can see. Old records can be deleted automatically.

Read **[docs/FERPA.md](docs/FERPA.md)** before you put real student data in it.

## Guides

| Guide | For |
|---|---|
| [Rollout plan](docs/ROLLOUT.md) | Project lead: sign-off, pilot, rollout and upkeep |
| [Pilot checklist and feedback form](docs/PILOT-CHECKLIST.md) | Administrator running the pilot |
| [Teacher guide: setting up your classroom Sheet](docs/TEACHER-GUIDE.md) | Classroom teachers |
| [Staff guide: logging an event](docs/STAFF-GUIDE.md) | Classroom staff (one page, printable) |
| [FERPA and privacy notes](docs/FERPA.md) | IT / data-privacy review |

## How the pieces fit

```
Classroom Sheet (Room 5) ─┐  Students + cohorts, Staff, Monday–Friday schedule
Classroom Sheet (Room 6) ─┼─► app reads these ─►  Web app  ─► saves to ─►  Central Sheet: Events
Classroom Sheet (Room 7) ─┘                       (one link)                (admins only)
```

| Sheet | Who edits it | Tabs |
|---|---|---|
| **Central Sheet**, one per school. Holds the code. | School administrator | `Events`, `Classrooms`, `Lists`, `School Staff`, `Settings`, `Deletion Log`, plus a hidden `Import: <classroom>` tab per classroom |
| **Classroom Sheet**, one per classroom. A copy of your classroom template. | Classroom teacher | `Students`, `Staff`, `Monday` … `Friday` |

### Classroom Sheet tabs

**Students:** one row per student.

| Student Name | Cohort |
|---|---|
| Avery T. | A |
| Finley J. | B |

**Staff:** everyone who works in the classroom.

| Name | Email |
|---|---|
| Ms. Smith | smith@yourschool.org |
| Mr. Jones | jones@yourschool.org |

- Everyone listed can log events for this classroom.
- Their names appear first under **Adults present**.
- Changes reach the app when Google refreshes the import, which can take up to about 30 minutes. To apply them right away, an administrator runs **Behavior Tracker → Check classroom Sheets**.

**Monday – Friday:** one tab per day, one row per block of time.

| Start | End | Cohort | Location |
|---|---|---|---|
| 8:00 AM | 10:30 AM | A | Classroom |
| 10:30 AM | 11:15 AM | B | Gym |
| 11:15 AM | 11:45 AM | All | Cafeteria |

- **Start / End:** e.g. `8:00 AM`, `1:15 PM` or `13:15`. A block runs up to, but not including, its End time.
- **Cohort:** a cohort name from the Students tab. For several cohorts, separate them with commas (`A, B`). For everyone, type `All`. Leave it blank to show all students.
- **Location:** optional. It becomes the selected location in the app during that block. Use the same names as the `Locations` list on the central Sheet's `Lists` tab where you can.

### Central Sheet tabs

| Tab | Purpose |
|---|---|
| `Events` | Every submitted event from every classroom |
| `Classrooms` | Classroom name and classroom Sheet link. Filled in by **Add a classroom…** |
| `Import: <classroom>` | One per classroom, hidden once working. `IMPORTRANGE` formulas copy in that classroom Sheet's tabs. Don't edit these; edit the classroom Sheet. |
| `Lists` | Behavior buttons (column A), location choices (column B) and family relations for Adults present (column C), shared by all classrooms. Behaviors added in the app appear here automatically. |
| `School Staff` | Names of staff who aren't on any classroom's Staff tab, e.g. principal, counselor, nurse. They appear under "Other school staff". Staff from classroom Sheets are included automatically. |
| `Settings` | School name, and how many days to keep records |
| `Deletion Log` | When automatic deletion ran and how many records it removed. No student data. |

## Using the app

On a laptop or iPad in landscape, the four steps run left to right. An iPad in portrait shows them two by two, and a phone stacks them.

1. **Student.** Shows the cohort scheduled for this classroom right now, e.g. "Cohort A · 8:00–10:30 AM". Tap **Show all students** for everyone, or **+ Other student** to type a name.
2. **Behavior(s).** Tap every behavior that applies. **+ New behavior** adds one on the spot. It's also added to the shared `Lists` tab, so it becomes a button for everyone.
3. **Adults present** *(optional)*. Tap everyone who was there. The list comes in three groups:
   - **This classroom:** the classroom Sheet's Staff tab.
   - **Family:** Mom, Dad, Stepmom and so on, from the `Family` column of the central `Lists` tab, in that order.
   - **Other school staff:** everyone on other classrooms' Staff tabs, plus the central `School Staff` tab.

   **+ Add adult** covers anyone else, such as a bus driver or substitute.
4. **Location.** Selected automatically from the schedule. Tap a different location to change it, or tap the selected one to clear it. Location isn't required to save.
   - **Transitions:** if the behavior happened while the student was moving between places, tap **Transitioning from** and then the place they were leaving. Or tap **Transitioning to** and then where they were headed. You can use one or both. Each choice appears as a small box, e.g. "Transitioning from Gym ✕". Tap the box to remove it.
   - Example: a behavior in the hallway on the way from class to the bathroom is recorded as Location *Hallway*, Transitioning from *Classroom*, Transitioning to *Restroom*.

The top bar has:
- **🕒 Now.** The event time defaults to the moment you save. Tap it to pick another date and time, and the cohort and location switch to that time's schedule.
- **−5 min / −1 min.** Each tap moves the event time back from now, and you can tap them repeatedly (e.g. −5, −5, −1 = 11 minutes ago). The adjusted time is shown next to the buttons and is what gets recorded. **↺ Now** goes back to the current time.
- **A classroom picker**, shown only to staff listed in more than one classroom.

The bottom bar has **Notes**, which opens a box for typing details, and **Save event**. The save button says what's still missing (a student and at least one behavior). After saving, everything clears and goes back to "Now".

## What gets recorded (central `Events` tab)

| Column | Filled in by |
|---|---|
| Record ID | automatic |
| Entered At | automatic (date and time saved) |
| Entered By | automatic (the signed-in staff email) |
| Classroom | automatic |
| Event Time | "now" when saved, or the date and time chosen with 🕒 |
| Student Name | staff |
| Cohort | automatic, from the classroom's Students tab |
| Behaviors | staff (one or more, separated by `; `) |
| Adults Present | staff (optional, separated by `; `) |
| Location | from the schedule, or picked by staff (optional) |
| Transition From | staff (optional) |
| Transition To | staff (optional) |
| Notes | staff (optional, up to 2,000 characters) |

## Setup (once per school)

Use a **school** Google account. Ideally it's an administrator or a shared role account, not a teacher's account, which could be removed when they leave.

### 1. Create the central Sheet and add the code
1. In Google Drive, ideally in a Shared Drive only administrators can access, create a blank Google Sheet, e.g. `Behavior Tracker – Lincoln Elementary`.
2. In the Sheet, go to **Extensions → Apps Script**.
   - In `Code.gs`, select all of the starter code (Ctrl+A / ⌘+A) and delete it, **including the `function myFunction() { }` lines**. Then paste in [`src/Code.gs`](src/Code.gs). If the pasted code ends up inside `myFunction`, the Behavior Tracker menu won't appear.
   - Click **+ → HTML**, name it `Index` (exactly), and paste in [`src/Index.html`](src/Index.html).
   - Click **Project Settings** (⚙️), tick **Show "appsscript.json" manifest file in editor**, then replace that file's contents with [`src/appsscript.json`](src/appsscript.json). If your school isn't in US Eastern time, change `"timeZone"` (e.g. `America/Chicago`).
   - Click **Save**.
3. Reload the Sheet. Choose **Behavior Tracker → Set up tabs** and approve the permissions. The script asks only for access to **this one spreadsheet**, not your other Sheets or Drive. It also asks for your email address (to check who's allowed), the custom menu, and the nightly deletion schedule. See the FERPA notes for details.
4. Edit `Lists` and `Settings`, and add non-classroom staff to `School Staff`.

### 2. Make a classroom template (once)
Create a new blank Google Sheet called e.g. `Classroom template` with these seven tabs. The tab names and header rows must match exactly:

| Tab name | Row 1 (headers) |
|---|---|
| `Students` | `Student Name` · `Cohort` |
| `Staff` | `Name` · `Email` |
| `Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday` | `Start` · `End` · `Cohort` · `Location` (each tab) |

Tip: set up the Monday tab, then right-click its tab name and choose **Duplicate** four times and rename the copies.

### 3. Add each classroom
1. Open the template and choose **File → Make a copy**. Name it e.g. `Behavior Tracker – Room 5`, and **share it with the classroom teacher as an Editor**. You keep access as the owner, which the import needs.
2. In the central Sheet, choose **Behavior Tracker → Add a classroom…**. Enter the classroom name, then paste the classroom Sheet's link.
3. You'll be taken to the new `Import: Room 5` tab. **Click cell A2, which shows `#REF!`, and choose "Allow access".** This one-time step lets the central Sheet read that one classroom Sheet.
4. The teacher fills in Students, Staff and the Monday–Friday tabs.
5. Choose **Behavior Tracker → Check classroom Sheets**. It refreshes every classroom's import, hides the Import tabs that work, and reports anything it can't read, such as a time it doesn't understand, a cohort with no students, or a classroom still waiting for "Allow access".

### 4. Publish the web app
1. In Apps Script, choose **Deploy → New deployment → Web app**, then set:
   - **Execute as:** *Me*
   - **Who has access:** *Anyone within [your school domain]*
2. Click **Deploy** and copy the **Web app URL**. Every classroom in the school uses this one link.
3. While testing, **Deploy → Test deployments** gives a `/dev` link that always runs your latest saved code. Only people with edit access to the script can open it.

### 5. Turn on automatic deletion
First set `Delete records after (days)` on the `Settings` tab to match your district's records-retention rules (see the FERPA notes). Then choose **Behavior Tracker → Turn on automatic deletion**.

### 6. Set up classroom devices
1. Sign in to the browser with a school account that's listed on that classroom's Staff tab.
2. Open the web app URL and bookmark it, or use **Share → Add to Home Screen** on iPhone/iPad.
3. Make sure the device has a screen lock.

## Updating the code later

1. Paste in the new code.
2. Run **Behavior Tracker → Set up tabs**. It adds anything new and is safe to run again. If the `Events` tab holds records in an older column layout, it's renamed `Events (old format)` and a fresh one is started. Nothing is deleted.
3. Go to **Deploy → Manage deployments → ✏️ Edit**, set **Version: New version**, and click **Deploy**. The web address stays the same.

## Troubleshooting

| Problem | Fix |
|---|---|
| No **Behavior Tracker** menu after reloading the Sheet | Make sure no `function myFunction() {` wrapper is left around the code. You can also run any menu item from the Apps Script editor: choose `setup`, `enableAutoDelete`, etc. in the function dropdown and click **Run**. If you're signed in to several Google accounts, try a window with only your school account. |
| "Not authorized" | The signed-in email isn't on any classroom's Staff tab, or was added recently and the import hasn't refreshed yet. Run **Check classroom Sheets** to refresh straight away. |
| "Not connected yet" / `#REF!` on an Import tab | Open that `Import:` tab, click cell A2 and choose **Allow access**. If no Allow access button appears, the link on the `Classrooms` tab is wrong, or the classroom Sheet isn't shared with you. |
| "Could not read the Friday tab" (or another tab) | That tab is missing or misnamed in the classroom Sheet. Tab names must match exactly. |
| A classroom's Import tab is visible again | Check classroom Sheets found a problem with it. The report says what. |
| Wrong or missing students | Check the cohort names match between Students and that day's tab, and that the times are right. **Check classroom Sheets** lists problems. Sheet changes appear after reloading the app. |
| No cohort shown on weekends or outside school hours | That's expected. All students are shown when nothing is scheduled. |

## Development

The `src/` folder holds the three Apps Script files. To manage them from the command line, [clasp](https://github.com/google/clasp) works with this layout. Put `.clasp.json` (git-ignored) at the repo root with `"rootDir": "src"`.

**Never use real student data for testing.** Use made-up names.
