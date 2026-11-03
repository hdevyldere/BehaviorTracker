/**
 * BehaviorTracker: a Google Apps Script web app bound to one school's Google Sheet.
 *
 * Privacy design (see docs/FERPA.md):
 *  - Every record is written only to the Sheet this script is bound to. Nothing is
 *    sent to any other service, and nothing is kept on the classroom device.
 *  - The web app runs as the Sheet owner and is limited to the school's Google
 *    Workspace domain. On top of that, only emails listed on the "Users" tab can
 *    submit. Staff therefore never need access to the Sheet itself.
 *  - Staff can only add records. The web app never shows existing records.
 *  - Records can be deleted automatically after a set number of days (Settings tab).
 *  - Student data is never written to execution logs.
 */

var SHEETS = {
  EVENTS: 'Events',
  USERS: 'Users',
  LISTS: 'Lists',
  ROSTER: 'Roster',
  SETTINGS: 'Settings',
  LOG: 'Deletion Log'
};

var EVENT_HEADERS = [
  'Record ID', 'Entered At', 'Entered By', 'Classroom', 'Event Date',
  'Student Name', 'Effectee Name', 'Behavior', 'Location', 'Notes'
];
var COL_ENTERED_AT = 2; // 1-based column number of "Entered At"

var LIMITS = { name: 100, classroom: 100, notes: 2000 };

var DEFAULT_BEHAVIORS = [
  'Physical aggression', 'Verbal aggression', 'Disruption', 'Property damage',
  'Leaving assigned area', 'Refusal', 'Other'
];
var DEFAULT_LOCATIONS = [
  'Classroom', 'Hallway', 'Cafeteria', 'Playground', 'Gym', 'Restroom', 'Bus', 'Other'
];

var SETTING_SCHOOL = 'School name';
var SETTING_RETENTION = 'Delete records after (days)';

/* ------------------------------------------------------------------ */
/* Sheet menu and one-time setup                                       */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Behavior Tracker')
    .addItem('Set up tabs', 'setup')
    .addSeparator()
    .addItem('Turn on automatic deletion', 'enableAutoDelete')
    .addItem('Turn off automatic deletion', 'disableAutoDelete')
    .addItem('Run deletion now', 'purgeOldRecordsFromMenu')
    .addToUi();
}

/** Creates any missing tabs with their headers and starter values. Safe to run again. */
function setup() {
  var ss = SpreadsheetApp.getActive();

  ensureSheet_(ss, SHEETS.EVENTS, [EVENT_HEADERS]);
  ensureSheet_(ss, SHEETS.USERS, [['Email', 'Classroom']]);
  ensureSheet_(ss, SHEETS.ROSTER, [['Classroom', 'Student Name']]);
  ensureSheet_(ss, SHEETS.LOG, [['Ran At', 'Run By', 'Records Deleted', 'Cutoff']]);

  var listRows = [['Behaviors', 'Locations']];
  var n = Math.max(DEFAULT_BEHAVIORS.length, DEFAULT_LOCATIONS.length);
  for (var i = 0; i < n; i++) {
    listRows.push([DEFAULT_BEHAVIORS[i] || '', DEFAULT_LOCATIONS[i] || '']);
  }
  ensureSheet_(ss, SHEETS.LISTS, listRows);

  ensureSheet_(ss, SHEETS.SETTINGS, [
    ['Setting', 'Value'],
    [SETTING_SCHOOL, ''],
    [SETTING_RETENTION, 365]
  ]);

  // Keep long notes readable and stop dates from being shown as numbers.
  var events = ss.getSheetByName(SHEETS.EVENTS);
  events.getRange('B:B').setNumberFormat('yyyy-mm-dd hh:mm');
  events.getRange('E:E').setNumberFormat('yyyy-mm-dd');
  events.getRange('J:J').setWrap(true);

  SpreadsheetApp.getUi().alert(
    'Setup complete.\n\n' +
    '1. Add staff emails (and their classroom) on the Users tab.\n' +
    '2. Optionally add students on the Roster tab for name suggestions.\n' +
    '3. Edit the Behaviors and Locations on the Lists tab.\n' +
    '4. Set the school name and how long to keep records on the Settings tab.\n' +
    '5. Use Behavior Tracker > Turn on automatic deletion.'
  );
}

function ensureSheet_(ss, name, initialRows) {
  var sheet = ss.getSheetByName(name);
  if (sheet) return sheet;
  sheet = ss.insertSheet(name);
  sheet.getRange(1, 1, initialRows.length, initialRows[0].length).setValues(initialRows);
  sheet.getRange(1, 1, 1, initialRows[0].length).setFontWeight('bold');
  sheet.setFrozenRows(1);
  return sheet;
}

/* ------------------------------------------------------------------ */
/* Web app                                                             */
/* ------------------------------------------------------------------ */

function doGet() {
  var user = getAuthorizedUser_();
  var output;
  if (!user) {
    output = HtmlService.createHtmlOutput(
      '<div style="font-family:system-ui,sans-serif;max-width:480px;margin:48px auto;padding:0 16px">' +
      '<h2>Not authorized</h2>' +
      '<p>Your account is not on the list of staff allowed to use this tracker. ' +
      'Please contact your school\'s tracker administrator.</p></div>'
    );
  } else {
    output = HtmlService.createTemplateFromFile('Index').evaluate();
  }
  return output
    .setTitle('Behavior Tracker')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  // X-Frame-Options stays at its default (DENY), so the page cannot be embedded elsewhere.
}

/** Called by the page on load. Returns the dropdown lists and the user's classroom. */
function getConfig() {
  var user = requireUser_();
  var ss = SpreadsheetApp.getActive();
  var lists = readColumns_(ss.getSheetByName(SHEETS.LISTS));

  var students = [];
  var roster = ss.getSheetByName(SHEETS.ROSTER);
  if (roster && roster.getLastRow() > 1) {
    roster.getRange(2, 1, roster.getLastRow() - 1, 2).getValues().forEach(function (r) {
      var room = String(r[0]).trim();
      var name = String(r[1]).trim();
      if (!name) return;
      if (!user.classroom || !room || sameText_(room, user.classroom)) students.push(name);
    });
  }
  students.sort();

  return {
    school: getSetting_(SETTING_SCHOOL) || '',
    email: user.email,
    classroom: user.classroom,
    behaviors: lists[0] || [],
    locations: lists[1] || [],
    students: students,
    today: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd')
  };
}

/** Called by the page to save one event. Returns { ok: true } or throws a readable error. */
function submitEvent(input) {
  var user = requireUser_();
  var record = validateEvent_(input, user);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.EVENTS);
    if (!sheet) throw new Error('The Events tab is missing. Ask the administrator to run setup.');
    sheet.appendRow([
      Utilities.getUuid(),
      new Date(),
      user.email,
      safeCell_(record.classroom),
      record.eventDate,
      safeCell_(record.student),
      safeCell_(record.effectee),
      safeCell_(record.behavior),
      safeCell_(record.location),
      safeCell_(record.notes)
    ]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Validation and access control                                       */
/* ------------------------------------------------------------------ */

function validateEvent_(input, user) {
  input = input || {};
  var lists = readColumns_(SpreadsheetApp.getActive().getSheetByName(SHEETS.LISTS));

  var r = {
    classroom: clean_(user.classroom || input.classroom, LIMITS.classroom),
    student: clean_(input.student, LIMITS.name),
    effectee: clean_(input.effectee, LIMITS.name),
    behavior: clean_(input.behavior, LIMITS.name),
    location: clean_(input.location, LIMITS.name),
    notes: clean_(input.notes, LIMITS.notes, true),
    eventDate: parseDate_(input.date)
  };

  if (!r.classroom) throw new Error('Please enter a classroom.');
  if (!r.student) throw new Error('Please enter the student\'s name.');
  if (!r.behavior) throw new Error('Please choose a behavior.');
  if (!r.location) throw new Error('Please choose a location.');
  if (lists[0] && lists[0].length && !containsText_(lists[0], r.behavior)) {
    throw new Error('That behavior is not on the list. Please reload the page.');
  }
  if (lists[1] && lists[1].length && !containsText_(lists[1], r.location)) {
    throw new Error('That location is not on the list. Please reload the page.');
  }
  return r;
}

function parseDate_(value) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!m) throw new Error('Please enter a valid date.');
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getMonth() !== Number(m[2]) - 1) throw new Error('Please enter a valid date.');
  var now = new Date();
  var tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  var yearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  if (d > tomorrow) throw new Error('The date cannot be in the future.');
  if (d < yearAgo) throw new Error('The date is more than a year ago.');
  return d;
}

/** Returns { email, classroom } if the signed-in user is listed on the Users tab, else null. */
function getAuthorizedUser_() {
  var email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  if (!email) return null; // Outside the domain, or Google could not identify the user.
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.USERS);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === email) {
      return { email: email, classroom: String(rows[i][1] || '').trim() };
    }
  }
  return null;
}

function requireUser_() {
  var user = getAuthorizedUser_();
  if (!user) throw new Error('Your account is not authorized to use this tracker.');
  return user;
}

/* ------------------------------------------------------------------ */
/* Automatic deletion (data retention)                                 */
/* ------------------------------------------------------------------ */

function enableAutoDelete() {
  disableAutoDelete_(); // avoid duplicate triggers
  ScriptApp.newTrigger('purgeOldRecords').timeBased().everyDays(1).atHour(2).create();
  var days = getRetentionDays_();
  SpreadsheetApp.getUi().alert(
    'Automatic deletion is on. Every night, records entered more than ' + days +
    ' days ago will be permanently deleted. Change the number of days on the Settings tab.'
  );
}

function disableAutoDelete() {
  disableAutoDelete_();
  SpreadsheetApp.getUi().alert('Automatic deletion is off. Records will be kept until deleted by hand.');
}

function disableAutoDelete_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'purgeOldRecords') ScriptApp.deleteTrigger(t);
  });
}

function purgeOldRecordsFromMenu() {
  var ui = SpreadsheetApp.getUi();
  var days = getRetentionDays_();
  var answer = ui.alert(
    'Delete old records?',
    'This permanently deletes every record entered more than ' + days + ' days ago.',
    ui.ButtonSet.OK_CANCEL
  );
  if (answer !== ui.Button.OK) return;
  var count = purgeOldRecords();
  ui.alert(count + ' record(s) deleted.');
}

/** Deletes Events rows whose "Entered At" is older than the retention period. Returns the count. */
function purgeOldRecords() {
  var days = getRetentionDays_();
  var cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  var ss = SpreadsheetApp.getActive();
  var sheet = ss.getSheetByName(SHEETS.EVENTS);
  if (!sheet || sheet.getLastRow() < 2) return 0;

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var deleted = 0;
  try {
    var numRows = sheet.getLastRow() - 1;
    var numCols = EVENT_HEADERS.length;
    var range = sheet.getRange(2, 1, numRows, numCols);
    var keep = range.getValues().filter(function (row) {
      var entered = row[COL_ENTERED_AT - 1];
      return !(entered instanceof Date) || entered >= cutoff;
    });
    deleted = numRows - keep.length;
    if (deleted > 0) {
      range.clearContent();
      if (keep.length) sheet.getRange(2, 1, keep.length, numCols).setValues(keep);
      sheet.deleteRows(keep.length + 2, deleted);
    }
  } finally {
    lock.releaseLock();
  }

  var log = ss.getSheetByName(SHEETS.LOG);
  if (log) {
    log.appendRow([new Date(), Session.getEffectiveUser().getEmail() || 'automatic', deleted, cutoff]);
  }
  return deleted;
}

function getRetentionDays_() {
  var days = Number(getSetting_(SETTING_RETENTION));
  if (!isFinite(days) || days < 1) days = 365;
  return Math.floor(days);
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function getSetting_(key) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.SETTINGS);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === key) return rows[i][1];
  }
  return null;
}

/** Reads each column below the header row into an array of non-empty, trimmed strings. */
function readColumns_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var cols = [];
  for (var c = 0; c < sheet.getLastColumn(); c++) {
    cols.push(values.map(function (r) { return String(r[c]).trim(); }).filter(String));
  }
  return cols;
}

function clean_(value, maxLen, multiline) {
  var s = String(value == null ? '' : value);
  s = multiline ? s.replace(/\r\n?/g, '\n') : s.replace(/\s+/g, ' ');
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (s.length > maxLen) throw new Error('One of the entries is too long (limit ' + maxLen + ' characters).');
  return s;
}

/** Stops text that starts with = + - @ from being treated as a spreadsheet formula. */
function safeCell_(s) {
  return /^[=+\-@\t]/.test(s) ? "'" + s : s;
}

function sameText_(a, b) {
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function containsText_(list, value) {
  return list.some(function (item) { return sameText_(item, value); });
}
