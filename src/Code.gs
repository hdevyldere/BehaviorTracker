/**
 * BehaviorTracker: a Google Apps Script web app bound to a school's central Google Sheet.
 *
 * Layout:
 *  - Central Sheet (this one): Events, Classrooms, Lists, Settings, Deletion Log.
 *    All events from every classroom are saved here and nowhere else.
 *  - One classroom Sheet per classroom (made with "Add a classroom"): Students (with
 *    cohorts), Staff, and a schedule tab for each weekday. The app reads these to know
 *    who may submit for a classroom and which students and location to suggest.
 *
 * Privacy design (see docs/FERPA.md):
 *  - Event records are written only to this central Sheet. Nothing is sent to any other
 *    service, and nothing is kept on the classroom device.
 *  - The web app runs as the central Sheet's owner and is limited to the school's Google
 *    Workspace domain. On top of that, only emails on a classroom Sheet's Staff tab can
 *    submit, and only for that classroom. Staff never need access to the central Sheet.
 *  - Staff can only add records. The web app never shows existing records.
 *  - Records can be deleted automatically after a set number of days (Settings tab).
 *  - Student data is never written to execution logs. The only cached data is the list
 *    of staff emails per classroom (no student information).
 */

var SHEETS = {
  EVENTS: 'Events',
  CLASSROOMS: 'Classrooms',
  LISTS: 'Lists',
  SETTINGS: 'Settings',
  LOG: 'Deletion Log',
  SCHOOL_STAFF: 'School Staff'
};

var CLASS_TABS = { STUDENTS: 'Students', STAFF: 'Staff' };
var WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']; // day numbers 1-5

var EVENT_HEADERS = [
  'Record ID', 'Entered At', 'Entered By', 'Classroom', 'Event Time',
  'Student Name', 'Cohort', 'Behaviors', 'Adults Present', 'Location',
  'Transition From', 'Transition To', 'Notes'
];
var COL_ENTERED_AT = 2; // 1-based column number of "Entered At"
var DAY_HEADERS = ['Start', 'End', 'Cohort', 'Location'];

var LIMITS = { name: 100, notes: 2000, items: 20 };
var LIST_SEPARATOR = '; ';
var STAFF_CACHE_KEY = 'staffIndex:v3';
var STAFF_CACHE_SECONDS = 300; // staff changes on classroom Sheets apply within 5 minutes

var DEFAULT_BEHAVIORS = [
  'Physical aggression', 'Verbal aggression', 'Disruption', 'Property damage',
  'Leaving assigned area', 'Refusal', 'Other'
];
var DEFAULT_LOCATIONS = [
  'Classroom', 'Hallway', 'Cafeteria', 'Playground', 'Gym', 'Restroom', 'Bus', 'Other'
];

var DEFAULT_FAMILY = [
  'Mom', 'Dad', 'Stepmom', 'Stepdad', 'Grandmother', 'Grandfather', 'Guardian',
  'Foster parent', 'Aunt', 'Uncle', 'Older sibling'
];

var SETTING_SCHOOL = 'School name';
var SETTING_RETENTION = 'Delete records after (days)';

/* ------------------------------------------------------------------ */
/* Sheet menu and setup                                                */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Behavior Tracker')
    .addItem('Set up tabs', 'setup')
    .addItem('Add a classroom…', 'addClassroom')
    .addItem('Check classroom Sheets', 'checkClassrooms')
    .addSeparator()
    .addItem('Turn on automatic deletion', 'enableAutoDelete')
    .addItem('Turn off automatic deletion', 'disableAutoDelete')
    .addItem('Run deletion now', 'purgeOldRecordsFromMenu')
    .addToUi();
}

/** Creates any missing tabs in the central Sheet. Safe to run again. */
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
  ['Users', 'Roster', 'Schedule'].forEach(function (name) {
    if (ss.getSheetByName(name)) {
      notes.push('The "' + name + '" tab is no longer used (this now lives in classroom Sheets). ' +
        'You can delete it.');
    }
  });

  ensureSheet_(ss, SHEETS.EVENTS, [EVENT_HEADERS]);
  ensureSheet_(ss, SHEETS.CLASSROOMS, [['Classroom', 'Classroom Sheet link']]);
  ensureSheet_(ss, SHEETS.LOG, [['Ran At', 'Run By', 'Records Deleted', 'Cutoff']]);

  var listRows = [['Behaviors', 'Locations', 'Family']];
  var n = Math.max(DEFAULT_BEHAVIORS.length, DEFAULT_LOCATIONS.length, DEFAULT_FAMILY.length);
  for (var i = 0; i < n; i++) {
    listRows.push([DEFAULT_BEHAVIORS[i] || '', DEFAULT_LOCATIONS[i] || '', DEFAULT_FAMILY[i] || '']);
  }
  var lists = ensureSheet_(ss, SHEETS.LISTS, listRows);
  // Lists tabs from earlier versions have no Family column yet: add it with the defaults.
  if (!String(lists.getRange(1, 3).getValue()).trim()) {
    lists.getRange(1, 3).setValue('Family').setFontWeight('bold');
    lists.getRange(2, 3, DEFAULT_FAMILY.length, 1).setValues(DEFAULT_FAMILY.map(function (f) { return [f]; }));
  }

  var schoolStaff = ensureSheet_(ss, SHEETS.SCHOOL_STAFF, [['Name']]);
  schoolStaff.getRange('A1').setNote('Staff who work in the school but are not on a classroom\'s Staff tab ' +
    '(e.g. principal, counselor, nurse). They appear under "Other school staff" in Adults present. ' +
    'Staff from every classroom Sheet are included automatically.');

  ensureSheet_(ss, SHEETS.SETTINGS, [
    ['Setting', 'Value'],
    [SETTING_SCHOOL, ''],
    [SETTING_RETENTION, 365]
  ]);

  var events = ss.getSheetByName(SHEETS.EVENTS);
  events.getRange('B:B').setNumberFormat('yyyy-mm-dd h:mm am/pm');
  events.getRange('E:E').setNumberFormat('yyyy-mm-dd h:mm am/pm');
  events.getRange('M:M').setWrap(true);

  notify_(
    'Setup complete.\n\n' + (notes.length ? notes.join('\n') + '\n\n' : '') +
    '1. Edit the Behaviors, Locations and Family lists on the Lists tab.\n' +
    '   Add non-classroom staff (principal, counselor…) on the School Staff tab.\n' +
    '2. Set the school name and how long to keep records on the Settings tab.\n' +
    '3. Use Behavior Tracker > Add a classroom… for each classroom.\n' +
    '4. Use Behavior Tracker > Turn on automatic deletion.'
  );
}

/** Creates a new classroom Sheet with the right tabs and lists it on the Classrooms tab. */
function addClassroom() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('Add a classroom', 'Classroom name (e.g. Room 5):', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var name = res.getResponseText().replace(/\s+/g, ' ').trim();
  if (!name) return;

  var ss = SpreadsheetApp.getActive();
  var list = ss.getSheetByName(SHEETS.CLASSROOMS);
  if (!list) { ui.alert('Run Behavior Tracker > Set up tabs first.'); return; }
  if (readClassroomList_().some(function (c) { return sameText_(c.name, name); })) {
    ui.alert('There is already a classroom called "' + name + '".');
    return;
  }

  var school = String(getSetting_(SETTING_SCHOOL) || '').trim();
  var title = 'Behavior Tracker – ' + name + (school ? ' – ' + school : '') + ' (classroom setup)';
  var classSheet = createClassroomSheet_(title);
  list.appendRow([safeCell_(name), classSheet.getUrl()]);
  CacheService.getScriptCache().remove(STAFF_CACHE_KEY);

  ui.alert(
    'Classroom Sheet created',
    '"' + title + '" is in your Google Drive and is listed on the Classrooms tab.\n\n' +
    'Next:\n' +
    '1. Open it from the Classrooms tab and share it with the classroom teacher as an Editor.\n' +
    '2. The teacher fills in Students (with cohorts), Staff (names and school emails) ' +
    'and the Monday–Friday schedule tabs.\n' +
    '3. Staff listed on the Staff tab can then use the app for this classroom.',
    ui.ButtonSet.OK
  );
}

/** Builds the classroom template tabs in a new spreadsheet. */
function createClassroomSheet_(title) {
  var ss = SpreadsheetApp.create(title);
  var first = ss.getSheets()[0];

  var students = first.setName(CLASS_TABS.STUDENTS);
  writeHeader_(students, ['Student Name', 'Cohort']);
  students.getRange('B1').setNote('Cohort name, e.g. "A", "B" or "Morning group". ' +
    'Use the same names in the Cohort column of the schedule tabs.');
  students.setColumnWidth(1, 220);

  var staff = ss.insertSheet(CLASS_TABS.STAFF);
  writeHeader_(staff, ['Name', 'Email']);
  staff.getRange('B1').setNote('School Google account email. Everyone listed here can log ' +
    'events for this classroom, and their names appear first under "Adults present".');
  staff.setColumnWidth(1, 200);
  staff.setColumnWidth(2, 260);

  var locations = readColumns_(SpreadsheetApp.getActive().getSheetByName(SHEETS.LISTS))[1] || [];
  WEEKDAYS.forEach(function (day) {
    var sh = ss.insertSheet(day);
    writeHeader_(sh, DAY_HEADERS);
    sh.getRange('A1').setNote('Start time, e.g. 8:00 AM');
    sh.getRange('B1').setNote('End time, e.g. 10:30 AM. The block runs up to, but not including, this time.');
    sh.getRange('C1').setNote('Cohort present (from the Students tab). Several: separate with commas. ' +
      'Everyone: type All. Leave blank to show all students.');
    sh.getRange('D1').setNote('Where the class is during this block. Becomes the default location in the app.');
    sh.setColumnWidth(3, 160);
    sh.setColumnWidth(4, 160);
    if (locations.length) {
      sh.getRange('D2:D200').setDataValidation(
        SpreadsheetApp.newDataValidation().requireValueInList(locations, true).setAllowInvalid(true).build()
      );
    }
  });
  return ss;
}

function writeHeader_(sheet, headers) {
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

/** Reports on every classroom Sheet: can it be opened, and is anything in it unreadable? */
function checkClassrooms() {
  CacheService.getScriptCache().remove(STAFF_CACHE_KEY);
  var lines = [];
  var classrooms = readClassroomList_();
  if (!classrooms.length) {
    notify_('No classrooms yet. Use Behavior Tracker > Add a classroom….');
    return;
  }
  classrooms.forEach(function (c) {
    try {
      var data = loadClassroom_(c.name);
      var blocks = 0;
      for (var d in data.schedule) blocks += data.schedule[d].length;
      var line = '✓ ' + c.name + ': ' + data.students.length + ' students, ' +
        data.staffEmails.length + ' staff, ' + blocks + ' schedule blocks';
      if (data.problems.length) line += '\n    ⚠ ' + data.problems.join('\n    ⚠ ');
      lines.push(line);
    } catch (e) {
      lines.push('✗ ' + c.name + ': ' + e.message);
    }
  });
  notify_(lines.join('\n\n'));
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
      '<p>Your account is not on the Staff list of any classroom. ' +
      'Ask your classroom teacher or the tracker administrator to add your school email. ' +
      'Changes can take up to 5 minutes to apply.</p></div>'
    );
  } else {
    output = HtmlService.createTemplateFromFile('Index').evaluate();
  }
  return output
    .setTitle('Behavior Tracker')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  // X-Frame-Options stays at its default (DENY), so the page cannot be embedded elsewhere.
}

/** Called by the page on load: the shared lists plus the data for each of the user's classrooms. */
function getConfig() {
  var user = requireUser_();
  var lists = readColumns_(SpreadsheetApp.getActive().getSheetByName(SHEETS.LISTS));
  return {
    school: String(getSetting_(SETTING_SCHOOL) || ''),
    email: user.email,
    behaviors: lists[0] || [],
    locations: lists[1] || [],
    family: lists[2] || [],
    schoolStaff: getSchoolStaff_(),
    classrooms: user.classrooms.map(function (name) {
      var c = loadClassroom_(name);
      return { name: c.name, students: c.students, staff: c.staffNames, schedule: c.schedule };
    })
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
      safeCell_(record.cohort),
      safeCell_(behaviors.join(LIST_SEPARATOR)),
      safeCell_(record.adults.join(LIST_SEPARATOR)),
      safeCell_(record.location),
      safeCell_(record.from),
      safeCell_(record.to),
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
/* Classroom Sheets                                                    */
/* ------------------------------------------------------------------ */

/** Rows of the Classrooms tab as [{ name, url }]. */
function readClassroomList_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.CLASSROOMS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getDisplayValues()
    .map(function (r) { return { name: r[0].trim(), url: r[1].trim() }; })
    .filter(function (c) { return c.name && c.url; });
}

function openClassroomSheet_(name) {
  var entry = readClassroomList_().filter(function (c) { return sameText_(c.name, name); })[0];
  if (!entry) throw new Error('"' + name + '" is not on the Classrooms tab.');
  try {
    return { name: entry.name, ss: SpreadsheetApp.openByUrl(entry.url) };
  } catch (e) {
    throw new Error('Could not open the Sheet for ' + entry.name + '. Check the link on the ' +
      'Classrooms tab and that the classroom Sheet is shared with the central Sheet\'s owner.');
  }
}

/**
 * Reads a classroom Sheet:
 * { name, students: [{ name, cohort }], staffNames, staffEmails,
 *   schedule: { 1: [{ start, end, cohorts, location }], ... 5: [...] }, problems: [] }
 */
function loadClassroom_(name) {
  var opened = openClassroomSheet_(name);
  var ss = opened.ss;
  var out = { name: opened.name, students: [], staffNames: [], staffEmails: [], schedule: {}, problems: [] };

  var st = ss.getSheetByName(CLASS_TABS.STUDENTS);
  if (!st) out.problems.push('No "' + CLASS_TABS.STUDENTS + '" tab.');
  else if (st.getLastRow() > 1) {
    st.getRange(2, 1, st.getLastRow() - 1, 2).getDisplayValues().forEach(function (r) {
      var n = r[0].trim();
      if (n) out.students.push({ name: n, cohort: r[1].trim() });
    });
  }

  var sf = ss.getSheetByName(CLASS_TABS.STAFF);
  if (!sf) out.problems.push('No "' + CLASS_TABS.STAFF + '" tab.');
  else if (sf.getLastRow() > 1) {
    sf.getRange(2, 1, sf.getLastRow() - 1, 2).getDisplayValues().forEach(function (r) {
      var n = r[0].trim(), email = r[1].trim().toLowerCase();
      if (n) out.staffNames.push(n);
      if (email) out.staffEmails.push(email);
    });
  }

  WEEKDAYS.forEach(function (day, i) {
    var blocks = [];
    var sh = ss.getSheetByName(day);
    if (!sh) { out.problems.push('No "' + day + '" tab.'); }
    else if (sh.getLastRow() > 1) {
      sh.getRange(2, 1, sh.getLastRow() - 1, DAY_HEADERS.length).getDisplayValues().forEach(function (r, j) {
        if (!r.join('').trim()) return;
        var block = parseBlock_(r);
        if (block) blocks.push(block);
        else out.problems.push(day + ' row ' + (j + 2) + ': start/end time not understood or end is not after start.');
      });
    }
    blocks.sort(function (a, b) { return a.start - b.start; });
    out.schedule[i + 1] = blocks;
  });

  var cohorts = {};
  out.students.forEach(function (s) { if (s.cohort) cohorts[s.cohort.toLowerCase()] = true; });
  Object.keys(out.schedule).forEach(function (d) {
    out.schedule[d].forEach(function (b) {
      b.cohorts.forEach(function (c) {
        if (c.toLowerCase() !== 'all' && !cohorts[c.toLowerCase()]) {
          out.problems.push(WEEKDAYS[d - 1] + ': cohort "' + c + '" has no students on the Students tab.');
        }
      });
    });
  });
  return out;
}

/** A weekday-tab row [Start, End, Cohort, Location] -> block, or null if the times are unreadable. */
function parseBlock_(r) {
  var start = parseClock_(r[0]);
  var end = parseClock_(r[1]);
  if (start === null || end === null || end <= start) return null;
  return {
    start: start,
    end: end,
    cohorts: String(r[2] || '').split(/[,;]/).map(function (s) { return s.trim(); }).filter(String),
    location: String(r[3] || '').trim()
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

/* ------------------------------------------------------------------ */
/* Access control                                                      */
/* ------------------------------------------------------------------ */

/**
 * Built from every classroom Sheet's Staff tab:
 *   { byEmail: { email: [classroom names] }, names: [every staff name] }
 * Cached for a few minutes so the app stays fast; holds no student information.
 */
function getStaffIndex_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get(STAFF_CACHE_KEY);
  if (hit) return JSON.parse(hit);

  var index = { byEmail: {}, names: [] };
  readClassroomList_().forEach(function (c) {
    try {
      var sheet = SpreadsheetApp.openByUrl(c.url).getSheetByName(CLASS_TABS.STAFF);
      if (!sheet || sheet.getLastRow() < 2) return;
      sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getDisplayValues().forEach(function (r) {
        var name = r[0].trim(), email = r[1].trim().toLowerCase();
        if (name && !containsText_(index.names, name)) index.names.push(name);
        if (!email) return;
        var rooms = index.byEmail[email] = index.byEmail[email] || [];
        if (!containsText_(rooms, c.name)) rooms.push(c.name);
      });
    } catch (e) {
      // An unreadable classroom Sheet grants no access. "Check classroom Sheets" reports it.
    }
  });
  cache.put(STAFF_CACHE_KEY, JSON.stringify(index), STAFF_CACHE_SECONDS);
  return index;
}

/** Every staff name in the school: the School Staff tab plus all classroom Staff tabs, sorted. */
function getSchoolStaff_() {
  var names = getStaffIndex_().names.slice();
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.SCHOOL_STAFF);
  ((readColumns_(sheet)[0]) || []).forEach(function (n) {
    if (!containsText_(names, n)) names.push(n);
  });
  return names.sort(function (a, b) { return a.localeCompare(b); });
}

/** Returns { email, classrooms: [names] } if the user is on any classroom's Staff tab, else null. */
function getAuthorizedUser_() {
  var email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  if (!email) return null; // Outside the domain, or Google could not identify the user.
  var classrooms = getStaffIndex_().byEmail[email];
  if (!classrooms || !classrooms.length) return null;
  return { email: email, classrooms: classrooms };
}

function requireUser_() {
  var user = getAuthorizedUser_();
  if (!user) throw new Error('Your account is not on the Staff list of any classroom.');
  return user;
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

function validateEvent_(input, user) {
  input = input || {};
  var classroom = user.classrooms.length === 1
    ? user.classrooms[0]
    : user.classrooms.filter(function (c) { return sameText_(c, input.classroom); })[0];
  if (!classroom) throw new Error('Please choose one of your classrooms.');

  var r = {
    classroom: classroom,
    student: clean_(input.student, LIMITS.name),
    behaviors: cleanList_(input.behaviors),
    adults: cleanList_(input.adults),
    location: clean_(input.location, LIMITS.name),
    from: clean_(input.from, LIMITS.name),
    to: clean_(input.to, LIMITS.name),
    notes: clean_(input.notes, LIMITS.notes, true),
    eventTime: parseEventTime_(input.when),
    cohort: ''
  };
  if (!r.student) throw new Error('Please choose a student.');
  if (!r.behaviors.length) throw new Error('Please choose at least one behavior.');

  // Record the student's cohort from the classroom Sheet (blank for students not listed there).
  var students = loadClassroom_(classroom).students;
  for (var i = 0; i < students.length; i++) {
    if (sameText_(students[i].name, r.student)) { r.cohort = students[i].cohort; break; }
  }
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
