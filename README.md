# BehaviorTracker

A tap-to-record tool for classroom behavior events. Each entry goes straight into your school's own Google Sheet.

- Works on phones, iPads and laptops. There's nothing to install: it's just a web page.
- No typing needed for most events. Tap the student, tap one or more behaviors, tap who was affected, then **Save event**.
- The student list fills in automatically from the class schedule for the current day and time.
- Only staff signed in with a school Google account **and** listed on the Sheet's `Users` tab can use it.
- Staff can only *add* events. The form never shows past records, and staff don't need access to the Sheet.
- Records stay in your school's Google Workspace. Nothing is stored on the classroom device or sent anywhere else.
- Old records can be deleted automatically after a number of days you choose.

Read **[docs/FERPA.md](docs/FERPA.md)** before you put real student data in it.

## Using it

On an iPad or laptop the three steps run left to right. On a phone they stack top to bottom.

1. **Student.** Shows the students scheduled for this classroom right now. Tap **Show all students** for the full roster, or **+ Other student** to type a name.
2. **Behavior(s).** Tap every behavior that applies. **+ New behavior** adds one on the spot. It's also added to the `Lists` tab, so it appears as a button from then on.
3. **Effectee(s)** *(optional).** Tap anyone who was affected, or **+ Add person** for someone not listed, such as a staff member.

The top bar has:
- **🕒 Now.** The event time defaults to the moment you save. Tap it to choose a different date and time, and the student list and location switch to whatever was scheduled then.
- **📍 Location.** Filled in from the schedule when it lists one. Tap to change it.

The bottom bar has **Notes**, which opens a box for typing details, and **Save event**. The save button tells you what's still missing until the event is ready to save. After saving, everything clears and the time goes back to "Now."

## What gets recorded

The `Events` tab has these columns:

| Column | Filled in by |
|---|---|
| Record ID | automatic |
| Entered At | automatic (date and time saved) |
| Entered By | automatic (the signed-in staff email) |
| Classroom | automatic, from the `Users` tab |
| Event Time | "now" when saved, or the date and time chosen with the 🕒 button |
| Student Name | staff (required) |
| Behaviors | staff (one or more, separated by `; `) |
| Effectees | staff (optional, separated by `; `) |
| Location | from the schedule, or picked by staff |
| Notes | staff (optional, up to 2,000 characters) |

## Tabs in each school's Sheet

| Tab | Purpose |
|---|---|
| `Events` | All submitted records |
| `Users` | Who may use the form. Column A is the email; column B is the classroom. Leave the classroom blank for staff who work in several rooms; they'll type it in. |
| `Roster` | Every student in each classroom: column A is the classroom, column B is the name. Used for **Show all students** and when nothing is scheduled. |
| `Schedule` | Optional. Which students are in a classroom at which times. See below. |
| `Lists` | Behavior buttons (column A) and location choices (column B). Behaviors added from the app show up here automatically. |
| `Settings` | School name, and how many days to keep records |
| `Deletion Log` | When automatic deletion ran and how many records it removed. No student data. |

### The Schedule tab

Each row is one block of time. Put all the students for that block in one cell, separated by commas.

| Classroom | Days | Start | End | Location | Students |
|---|---|---|---|---|---|
| Room 5 | Mon-Fri | 8:00 AM | 10:30 AM | Classroom | Avery T., Blake R., Casey M. |
| Room 5 | MWF | 10:30 AM | 11:15 AM | Gym | Avery T., Dana L. |
| Room 5 | Tu/Th | 10:30 AM | 11:15 AM | Library | Blake R., Casey M. |

- **Days:** `Mon-Fri`, `Weekdays`, `MWF`, `Tu/Th`, `Mon, Wed`, `Daily`, or blank for every day.
- **Start / End:** `8:00 AM`, `1:15 PM` or `13:15`. A block runs from Start up to, but not including, End.
- **Location** is optional. If filled in, it becomes the default location during that block.
- If no block matches the current time, the app shows every student in the classroom from the `Roster` and `Schedule` tabs.

## Setup (once per school, about 15 minutes)

Use a **school** Google account. Ideally it's an administrator or a shared role account, not a teacher's personal school account that could be removed when the teacher leaves.

1. **Create the Sheet.** In Google Drive, ideally in a Shared Drive that only administrators can access, create a new blank Google Sheet. Name it, e.g., `Behavior Tracker – Lincoln Elementary`.
2. **Add the code.** In the Sheet, go to **Extensions → Apps Script**.
   - In `Code.gs`, select all of the starter code (Ctrl+A / ⌘+A) and delete it, **including the `function myFunction() { }` lines**. Then paste in the contents of [`src/Code.gs`](src/Code.gs). If the pasted code ends up inside `myFunction`, the Behavior Tracker menu won't appear.
   - Click **+ → HTML**, name it `Index` (exactly), and paste in [`src/Index.html`](src/Index.html).
   - Click **Project Settings** (gear icon) and tick **Show "appsscript.json" manifest file in editor**. Go back to the editor and replace that file's contents with [`src/appsscript.json`](src/appsscript.json). If your school isn't in US Eastern time, change `"timeZone"` (e.g. `America/Chicago`, `America/Denver`, `America/Los_Angeles`).
   - Click **Save**.
3. **Create the tabs.** Reload the Sheet. A **Behavior Tracker** menu appears. Choose **Behavior Tracker → Set up tabs** and approve the permissions prompt. The script asks only for access to *this* spreadsheet, not your whole Drive.
4. **Fill in the tabs:** `Users` (staff emails and classrooms), `Roster`, `Lists`, `Settings`, and optionally `Schedule`.
5. **Publish the form.** In Apps Script, choose **Deploy → New deployment**. Pick type **Web app**, then set:
   - **Execute as:** *Me*
   - **Who has access:** *Anyone within [your school domain]*

   Click **Deploy** and copy the **Web app URL**.
6. **Turn on automatic deletion.** Choose **Behavior Tracker → Turn on automatic deletion**. First set the number of days on the `Settings` tab to match your district's records-retention rules (see the FERPA notes).
7. **Check the Sheet's sharing.** Click **Share** and make sure only the people who need to review records have access, and that General access is **Restricted**.

### Setting up classroom devices

On each classroom phone, iPad or laptop:

1. Sign in to the browser with the school Google account listed on the `Users` tab.
2. Open the Web app URL and bookmark it, or use **Share → Add to Home Screen** on iPhone/iPad.
3. Make sure the device has a screen lock.

If a device is signed in to more than one Google account, the browser may open the form as the wrong account. Use one account per browser.

### Setting up the other schools

Repeat the setup for each school so each one has its own Sheet and its own web address. Once one school works, you can use **File → Make a copy** to start the next one; the script is copied along with it. Then:

- Delete any rows on the `Events`, `Users`, `Roster` and `Deletion Log` tabs in the copy, keeping the header rows.
- Do step 5 again in the copy to get that school's own URL.
- Do step 6 again, because automatic deletion doesn't carry over to copies.

## Updating the code later

Paste in the new code, then run **Behavior Tracker → Set up tabs** in the Sheet; it adds any new tabs and is safe to run again. If the `Events` tab already holds records in an older column layout, setup renames it to `Events (old format)` and starts a fresh one. Nothing is deleted. Then go to **Deploy → Manage deployments → ✏️ Edit**, set **Version: New version**, and click **Deploy**. The web address stays the same.

## Troubleshooting

| Problem | Fix |
|---|---|
| No **Behavior Tracker** menu after reloading the Sheet | In the Apps Script editor, pick `setup` in the function dropdown next to **Run**, then click **Run**. That creates the tabs without the menu. Common causes of a missing menu: being signed in to more than one Google account in the browser (use a single-account window), a script that wasn't saved or was only partly pasted, or a script created at script.google.com instead of from the Sheet's **Extensions → Apps Script**. |
| "Not authorized" | Make sure the signed-in email is on the `Users` tab, spelled exactly right. |
| "You need access" or a Google sign-in page | The device isn't signed in with a school account, or the deployment's access isn't set to your domain. |
| A classroom picker appears in the top bar | That user's classroom is blank on the `Users` tab. |
| Students missing from the list | Check the `Schedule` times and days, or tap **Show all students**. Changes to the Sheet appear after reloading the page. |
| A Schedule row is ignored | Check that its Days and times use one of the formats above and that End is after Start. |

## Development

The `src/` folder holds the three Apps Script files. To manage them from the command line, [clasp](https://github.com/google/clasp) works with this layout. Put `.clasp.json` (git-ignored) at the repo root with `"rootDir": "src"`.

**Never use real student data for testing.** Use made-up names.
