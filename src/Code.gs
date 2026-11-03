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
  SCHEDULE: 'Schedule',
  SETTINGS: 'Settings',
  LOG: 'Deletion Log'
};

var EVENT_HEADERS = [
  'Record ID', 'Entered At', 'Entered By', 'Classroom', 'Event Time',
  'Student Name', 'Behaviors', 'Effectees', 'Location', 'Notes'
];
var COL_ENTERED_AT = 2; // 1-based column number of "Entered At"
var SCHEDULE_HEADERS = ['Classroom', 'Days', 'Start', 'End', 'Location', 'Students'];

var LIMITS = { name: 100, notes: 2000, items: 20 };
var LIST_SEPARATOR = '; ';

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
  var notes = [];

  // If an Events tab from an older version exists, keep it under a new name.
  var existing = ss.getSheetByName(SHEETS.EVENTS);
  if (existing) {
    var header = existing.getRange(1, 1, 1, existing.getLastColumn() || 1).getValues()[0];
    if (header.join('|') !== EVENT_HEADERS.join('|')) {
      if (existing.getLastRow() <= 1) {
        ss.deleteSheet(existing);
      } else {
        var oldName = uniqueSheetName_(ss, SHEETS.EVENTS + ' (old format)');
        existing.setName(oldName);
        notes.push('Your existing records were kept on the "' + oldName + '" tab.');
      }
    }
  }

  ensureSheet_(ss, SHEETS.EVENTS, [EVENT_HEADERS]);
  ensureSheet_(ss, SHEETS.USERS, [['Email', 'Classroom']]);
  ensureSheet_(ss, SHEETS.ROSTER, [['Classroom', 'Student Name']]);
  ensureSheet_(ss, SHEETS.SCHEDULE, [SCHEDULE_HEADERS]);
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

  var events = ss.getSheetByName(SHEETS.EVENTS);
  events.getRange('B:B').setNumberFormat('yyyy-mm-dd h:mm am/pm');
  events.getRange('E:E').setNumberFormat('yyyy-mm-dd h:mm am/pm');
  events.getRange('J:J').setWrap(true);

  notify_(
    'Setup complete.\n\n' + (notes.length ? notes.join('\n') + '\n\n' : '') +
    '1. Add staff emails (and their classroom) on the Users tab.\n' +
    '2. Add students on the Roster tab (classroom + name).\n' +
    '3. Optional: on the Schedule tab, list which students are in each classroom when, ' +
    'e.g.  Room 5 | Mon-Fri | 8:00 AM | 10:30 AM | Classroom | Name One, Name Two\n' +
    '4. Edit the Behaviors and Locations on the Lists tab.\n' +
    '5. Set the school name and how long to keep records on the Settings tab.\n' +
    '6. Use Behavior Tracker > Turn on automatic deletion.'
  );
}

/**
 * Shows a message in the Sheet. When a function is run from the Apps Script editor
 * instead of the Sheet's menu, there is no Sheet window, so the message goes to the
 * editor's Execution log instead.
 */
function notify_(message) {
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (e) {
    console.log(message);
  }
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

function uniqueSheetName_(ss, base) {
  var name = base;
  for (var i = 2; ss.getSheetByName(name); i++) name = base + ' ' + i;
  return name;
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

/**
 * Called by the page on load. Returns the lists, the roster and the schedule for the
 * user's classroom (or for every classroom if the user has none assigned).
 */
function getConfig() {
  var user = requireUser_();
  var ss = SpreadsheetApp.getActive();
  var lists = readColumns_(ss.getSheetByName(SHEETS.LISTS));
  var inScope = function (room) {
    return !user.classroom || !room || sameText_(room, user.classroom);
  };

  var roster = [];
  var rosterSheet = ss.getSheetByName(SHEETS.ROSTER);
  if (rosterSheet && rosterSheet.getLastRow() > 1) {
    rosterSheet.getRange(2, 1, rosterSheet.getLastRow() - 1, 2).getDisplayValues().forEach(function (r) {
      var room = r[0].trim(), name = r[1].trim();
      if (name && inScope(room)) roster.push({ classroom: room, name: name });
    });
  }

  var schedule = [];
  var schedSheet = ss.getSheetByName(SHEETS.SCHEDULE);
  if (schedSheet && schedSheet.getLastRow() > 1) {
    schedSheet.getRange(2, 1, schedSheet.getLastRow() - 1, SCHEDULE_HEADERS.length)
      .getDisplayValues().forEach(function (r) {
        var block = parseScheduleRow_(r);
        if (block && inScope(block.classroom)) schedule.push(block);
      });
  }

  var classrooms = [];
  if (!user.classroom) {
    var seen = {};
    var add = function (room) {
      room = String(room || '').trim();
      if (room && !seen[room.toLowerCase()]) { seen[room.toLowerCase()] = true; classrooms.push(room); }
    };
    roster.forEach(function (s) { add(s.classroom); });
    schedule.forEach(function (b) { add(b.classroom); });
    var usersSheet = ss.getSheetByName(SHEETS.USERS);
    if (usersSheet && usersSheet.getLastRow() > 1) {
      usersSheet.getRange(2, 2, usersSheet.getLastRow() - 1, 1).getDisplayValues()
        .forEach(function (r) { add(r[0]); });
    }
    classrooms.sort();
  }

  return {
    school: String(getSetting_(SETTING_SCHOOL) || ''),
    email: user.email,
    classroom: user.classroom,
    classrooms: classrooms,
    behaviors: lists[0] || [],
    locations: lists[1] || [],
    roster: roster,
    schedule: schedule
  };
}

/**
 * Called by the page to save one event. Behaviors that are not yet on the Lists tab are
 * added to it so they show up as buttons next time. Returns { ok: true } or throws.
 */
function submitEvent(input) {
  var user = requireUser_();
  var record = validateEvent_(input, user);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActive();
    var sheet = ss.getSheetByName(SHEETS.EVENTS);
    if (!sheet) throw new Error('The Events tab is missing. Ask the administrator to run setup.');

    var behaviors = addMissingBehaviors_(ss, record.behaviors);

    sheet.appendRow([
      Utilities.getUuid(),
      new Date(),
      user.email,
      safeCell_(record.classroom),
      record.eventTime,
      safeCell_(record.student),
      safeCell_(behaviors.join(LIST_SEPARATOR)),
      safeCell_(record.effectees.join(LIST_SEPARATOR)),
      safeCell_(record.location),
      safeCell_(record.notes)
    ]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

/** Appends new behaviors to column A of the Lists tab; returns names using the list's spelling. */
function addMissingBehaviors_(ss, behaviors) {
  var sheet = ss.getSheetByName(SHEETS.LISTS);
  if (!sheet) return behaviors;
  var colA = sheet.getLastRow() > 1
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]).trim(); })
    : [];
  var lastFilled = 0; // number of filled rows below the header, up to the last non-empty one
  colA.forEach(function (v, i) { if (v) lastFilled = i + 1; });

  return behaviors.map(function (b) {
    for (var i = 0; i < colA.length; i++) {
      if (colA[i] && sameText_(colA[i], b)) return colA[i];
    }
    lastFilled++;
    sheet.getRange(lastFilled + 1, 1).setValue(safeCell_(b));
    colA[lastFilled - 1] = b;
    return b;
  });
}

/* ------------------------------------------------------------------ */
/* Validation and access control                                       */
/* ------------------------------------------------------------------ */

function validateEvent_(input, user) {
  input = input || {};
  var r = {
    classroom: clean_(user.classroom || input.classroom, LIMITS.name),
    student: clean_(input.student, LIMITS.name),
    behaviors: cleanList_(input.behaviors),
    effectees: cleanList_(input.effectees),
    location: clean_(input.location, LIMITS.name),
    notes: clean_(input.notes, LIMITS.notes, true),
    eventTime: parseEventTime_(input.when)
  };
  if (!r.classroom) throw new Error('Please choose a classroom.');
  if (!r.student) throw new Error('Please choose a student.');
  if (!r.behaviors.length) throw new Error('Please choose at least one behavior.');
  if (!r.location) throw new Error('Please choose a location.');
  return r;
}

/** Empty means "now". Otherwise expects "YYYY-MM-DDTHH:MM" in the school's time zone. */
function parseEventTime_(value) {
  var now = new Date();
  if (!value) return now;
  var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(value));
  if (!m) throw new Error('Please enter a valid date and time.');
  var d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) throw new Error('Please enter a valid date.');
  if (d.getTime() > now.getTime() + 15 * 60 * 1000) throw new Error('The event time cannot be in the future.');
  var yearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  if (d < yearAgo) throw new Error('The event date is more than a year ago.');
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
/* Schedule parsing                                                    */
/* ------------------------------------------------------------------ */

/**
 * Turns a Schedule row (display text) into
 * { classroom, days: [0-6], start: minutes, end: minutes, location, students: [] },
 * or null if the row is blank or cannot be read.
 */
function parseScheduleRow_(r) {
  var students = String(r[5] || '').split(/[,;\n]/)
    .map(function (s) { return s.trim(); }).filter(String);
  var start = parseClock_(r[2]);
  var end = parseClock_(r[3]);
  var days = parseDays_(r[1]);
  if (!students.length || start === null || end === null || end <= start || !days) return null;
  return {
    classroom: String(r[0] || '').trim(),
    days: days,
    start: start,
    end: end,
    location: String(r[4] || '').trim(),
    students: students
  };
}

/** "8:00 AM", "08:00", "13:30", "8am", "8:00:00 AM" -> minutes after midnight, or null. */
function parseClock_(text) {
  var m = /^\s*(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])?\.?\s*m?\.?\s*$/i.exec(String(text || ''));
  if (!m) return null;
  var h = +m[1], min = +(m[2] || 0), ap = (m[3] || '').toLowerCase();
  if (min > 59) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    if (h === 12) h = 0;
    if (ap === 'p') h += 12;
  } else if (h > 23) {
    return null;
  }
  return h * 60 + min;
}

var DAY_NAMES_ = {
  su: 0, sun: 0, sunday: 0,
  m: 1, mo: 1, mon: 1, monday: 1,
  t: 2, tu: 2, tue: 2, tues: 2, tuesday: 2,
  w: 3, we: 3, wed: 3, wednesday: 3,
  th: 4, r: 4, thu: 4, thur: 4, thurs: 4, thursday: 4,
  f: 5, fr: 5, fri: 5, friday: 5,
  sa: 6, sat: 6, saturday: 6
};

/**
 * "Mon-Fri", "M-F", "Mon, Wed, Fri", "MWF", "Tu/Th", "Daily" or blank -> array of day
 * numbers (0 = Sunday). Returns null if the text cannot be read.
 */
function parseDays_(text) {
  var s = String(text || '').trim().toLowerCase().replace(/\s*[-–]\s*/g, '-');
  if (!s || /^(daily|every ?day|all|any)$/.test(s)) return [0, 1, 2, 3, 4, 5, 6];
  if (/^(weekdays?|school ?days)$/.test(s)) return [1, 2, 3, 4, 5];
  var days = {};
  var parts = s.split(/[\s,;\/&]+|\band\b/).filter(String);
  for (var i = 0; i < parts.length; i++) {
    var part = parts[i].replace(/\./g, '');
    var range = part.split(/[-–]/);
    if (range.length === 2 && range[0] in DAY_NAMES_ && range[1] in DAY_NAMES_) {
      var a = DAY_NAMES_[range[0]], b = DAY_NAMES_[range[1]];
      for (var d = a; ; d = (d + 1) % 7) { days[d] = true; if (d === b) break; }
    } else if (part in DAY_NAMES_) {
      days[DAY_NAMES_[part]] = true;
    } else if (/^(th|tu|su|sa|m|t|w|r|f)+$/.test(part)) {
      part.match(/th|tu|su|sa|m|t|w|r|f/g).forEach(function (tok) { days[DAY_NAMES_[tok]] = true; });
    } else {
      return null;
    }
  }
  var out = Object.keys(days).map(Number).sort();
  return out.length ? out : null;
}

/* ------------------------------------------------------------------ */
/* Automatic deletion (data retention)                                 */
/* ------------------------------------------------------------------ */

function enableAutoDelete() {
  disableAutoDelete_(); // avoid duplicate triggers
  ScriptApp.newTrigger('purgeOldRecords').timeBased().everyDays(1).atHour(2).create();
  var days = getRetentionDays_();
  notify_(
    'Automatic deletion is on. Every night, records entered more than ' + days +
    ' days ago will be permanently deleted. Change the number of days on the Settings tab.'
  );
}

function disableAutoDelete() {
  disableAutoDelete_();
  notify_('Automatic deletion is off. Records will be kept until deleted by hand.');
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
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getDisplayValues();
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

/** Cleans an array of names: trims, drops blanks and case-insensitive duplicates. */
function cleanList_(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) value = [value];
  if (value.length > LIMITS.items) throw new Error('Too many items selected (limit ' + LIMITS.items + ').');
  var out = [];
  value.forEach(function (v) {
    var s = clean_(v, LIMITS.name).replace(/;/g, ',');
    if (s && !containsText_(out, s)) out.push(s);
  });
  return out;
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
