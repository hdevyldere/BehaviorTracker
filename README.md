# BehaviorTracker

A simple, mobile-friendly form for recording classroom behavior events. Each entry goes straight into your school's own Google Sheet.

- Works on phones, iPads and laptops. There's nothing to install: it's just a web page.
- Only staff signed in with a school Google account **and** listed on the Sheet's `Users` tab can use it.
- Staff can only *add* events. The form never shows past records, and staff don't need access to the Sheet.
- Records stay in your school's Google Workspace. Nothing is stored on the classroom device or sent anywhere else.
- Old records can be deleted automatically after a number of days you choose.

Read **[docs/FERPA.md](docs/FERPA.md)** before you put real student data in it.

## What gets recorded

The `Events` tab has these columns:

| Column | Filled in by |
|---|---|
| Record ID | automatic |
| Entered At | automatic (date and time saved) |
| Entered By | automatic (the signed-in staff email) |
| Classroom | automatic, from the `Users` tab |
| Event Date | staff (defaults to today) |
| Student Name | staff (required, suggestions come from the `Roster` tab) |
| Effectee Name | staff (optional) |
| Behavior | staff, picked from the `Lists` tab |
| Location | staff, picked from the `Lists` tab |
| Notes | staff (optional, up to 2,000 characters) |

## Tabs in each school's Sheet

| Tab | Purpose |
|---|---|
| `Events` | All submitted records |
| `Users` | Who may use the form. Column A is the email; column B is the classroom. Leave the classroom blank for staff who work in several rooms; they'll type it in. |
| `Roster` | Optional. Classroom and student name, used for name suggestions. |
| `Lists` | Behavior choices (column A) and location choices (column B) |
| `Settings` | School name, and how many days to keep records |
| `Deletion Log` | When automatic deletion ran and how many records it removed. No student data. |

## Setup (once per school, about 15 minutes)

Use a **school** Google account. Ideally it's an administrator or a shared role account, not a teacher's personal school account that could be removed when the teacher leaves.

1. **Create the Sheet.** In Google Drive, ideally in a Shared Drive that only administrators can access, create a new blank Google Sheet. Name it, e.g., `Behavior Tracker – Lincoln Elementary`.
2. **Add the code.** In the Sheet, go to **Extensions → Apps Script**.
   - Replace everything in `Code.gs` with the contents of [`src/Code.gs`](src/Code.gs).
   - Click **+ → HTML**, name it `Index` (exactly), and paste in [`src/Index.html`](src/Index.html).
   - Click **Project Settings** (gear icon) and tick **Show "appsscript.json" manifest file in editor**. Go back to the editor and replace that file's contents with [`src/appsscript.json`](src/appsscript.json). If your school isn't in US Eastern time, change `"timeZone"` (e.g. `America/Chicago`, `America/Denver`, `America/Los_Angeles`).
   - Click **Save**.
3. **Create the tabs.** Reload the Sheet. A **Behavior Tracker** menu appears. Choose **Behavior Tracker → Set up tabs** and approve the permissions prompt. The script asks only for access to *this* spreadsheet, not your whole Drive.
4. **Fill in the tabs:** `Users` (staff emails and classrooms), `Lists`, `Settings`, and optionally `Roster`.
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

Paste in the new code, then go to **Deploy → Manage deployments → ✏️ Edit**, set **Version: New version**, and click **Deploy**. The web address stays the same.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Not authorized" | Make sure the signed-in email is on the `Users` tab, spelled exactly right. |
| "You need access" or a Google sign-in page | The device isn't signed in with a school account, or the deployment's access isn't set to your domain. |
| "That behavior is not on the list" | The `Lists` tab was changed while the page was open. Reload the page. |
| Classroom box appears | That user's classroom is blank on the `Users` tab. |

## Development

The `src/` folder holds the three Apps Script files. To manage them from the command line, [clasp](https://github.com/google/clasp) works with this layout. Put `.clasp.json` (git-ignored) at the repo root with `"rootDir": "src"`.

**Never use real student data for testing.** Use made-up names.
