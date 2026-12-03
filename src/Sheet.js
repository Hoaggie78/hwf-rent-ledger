/**
 * Rent Ledger: the spreadsheet (Apps Script only).
 * Tabs: Settings, Units, Ledger (one row per unit per month), Expenses, Summary, Statements.
 * A daily 9 a.m. run updates balances and makes rent reminders and late notices, as Gmail drafts by default.
 */

var SETTINGS_ROWS = [
  ['Your name or business', 'Sample Property Co.', 'Signs reminders and owner statements.'],
  ['Reminders', 'Draft', 'Draft = saved in your Gmail Drafts for you to check and send. Send = sent automatically. Off = none.'],
  ['Add late fees automatically', 'no', 'yes = the late fee from Units is added to the row the day after the grace period. Check your lease and local law first.'],
];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Rent ledger')
    .addItem('Set up (first time)', 'setUp')
    .addItem('Start a new month', 'startMonth')
    .addItem('Refresh balances and summary', 'refresh')
    .addItem('Make today\'s reminders now', 'sendReminders')
    .addItem('Make owner statements', 'makeStatements')
    .addSeparator()
    .addItem('Load sample data (demo)', 'loadSampleData')
    .addItem('Turn off the daily run', 'turnOff')
    .addToUi();
}

function setUp() {
  var s = header_('Settings', ['Setting', 'Value', 'What it means'], [230, 180, 620]);
  if (s.getLastRow() < 2) {
    s.getRange(2, 1, SETTINGS_ROWS.length, 3).setValues(SETTINGS_ROWS);
    s.getRange('B3').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Draft', 'Send', 'Off']).build());
    s.getRange('B4').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['yes', 'no']).build());
  }
  header_('Units', UNIT_HEADERS, [130, 120, 120, 170, 120, 170, 110, 70, 90, 80, 140, 100]);
  var l = header_('Ledger', LEDGER_HEADERS, [80, 130, 120, 90, 90, 80, 90, 90, 100, 90, 90, 140, 200]);
  l.getRange('J2:J').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Cash', 'Check', 'Zelle', 'Venmo', 'ACH', 'Card', 'Money order', 'Other']).setAllowInvalid(true).build());
  var e = header_('Expenses', EXPENSE_HEADERS, [100, 120, 130, 220, 160, 90, 220]);
  e.getRange('D2:D').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SCHEDULE_E).build());
  sheet_('Summary'); sheet_('Statements');
  var first = SpreadsheetApp.getActive().getSheetByName('Sheet1');
  if (first && first.getLastRow() < 1) SpreadsheetApp.getActive().deleteSheet(first);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dailyRun') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dailyRun').timeBased().everyDays(1).atHour(9).create();
  SpreadsheetApp.getActive().setActiveSheet(sheet_('Units'));
  SpreadsheetApp.getUi().alert('Set up. 1) List your units on Units. 2) Rent ledger > Start a new month. 3) When rent comes in, type the amount, date and method on Ledger. Reminders are saved as Gmail drafts each morning at 9 (change it on Settings).');
}

function header_(name, headers, widths) {
  var s = sheet_(name);
  if (s.getLastRow() >= 1) return s;
  s.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  s.setFrozenRows(1);
  widths.forEach(function (w, i) { s.setColumnWidth(i + 1, w); });
  return s;
}

function rows_(name, width) {
  var s = sheet_(name);
  return s.getLastRow() < 2 ? [] : s.getRange(2, 1, s.getLastRow() - 1, width).getValues();
}

function setting_(name) {
  var r = rows_('Settings', 2).filter(function (x) { return x[0] === name; })[0];
  return r ? r[1] : '';
}

function today_() { return Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd'); }

function startMonth() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Start a new month', 'Which month? (for example ' + today_().slice(0, 7) + ')', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var month = normalizeMonth(r.getResponseText());
  if (!month) { ui.alert('Type the month like 2026-12.'); return; }
  refresh_();
  var rows = startMonthRows_(month);
  ui.alert(rows ? rows + ' rows added for ' + month + ', with last month\'s balances carried over as Past due.' : 'Every unit with a tenant already has a row for ' + month + '.');
}

function startMonthRows_(month) {
  var rows = startMonth_core_(month);
  if (!rows.length) return 0;
  var l = sheet_('Ledger');
  l.getRange(l.getLastRow() + 1, 1, rows.length, LEDGER_HEADERS.length).setValues(rows);
  formatLedger_();
  return rows.length;
}

function startMonth_core_(month) {
  return startMonthLogic(rows_('Units', UNIT_HEADERS.length), rows_('Ledger', LEDGER_HEADERS.length), month, today_());
}

function refresh() {
  var res = refresh_();
  SpreadsheetApp.getActive().setActiveSheet(sheet_('Summary'));
  SpreadsheetApp.getUi().alert(res.month + ': ' + (res.collected === '' ? 'nothing billed yet' : Math.round(res.collected * 100) + '% collected') + ', $' + res.owed.toFixed(2) + ' still owed' + (res.late.length ? ', late: ' + res.late.map(function (x) { return x.unit; }).join(', ') : '') + '.');
}

/** Recomputes Total due, Balance and Status on every ledger row, then writes the Summary tab. */
function refresh_() {
  var unitsByKey = {};
  readUnits(rows_('Units', UNIT_HEADERS.length)).forEach(function (u) { unitsByKey[u.unit.toLowerCase()] = u; });
  var l = sheet_('Ledger');
  var rows = rows_('Ledger', LEDGER_HEADERS.length);
  var today = today_();
  if (rows.length) {
    var settled = rows.map(function (r) { return String(r[L.unit]).trim() ? settleRow(r, unitsByKey[String(r[L.unit]).trim().toLowerCase()], today) : r; });
    l.getRange(2, 1, settled.length, LEDGER_HEADERS.length).setValues(settled);
    rows = settled;
  }
  formatLedger_();
  var month = today.slice(0, 7);
  var sum = monthSummary(rows, month);
  var s = sheet_('Summary');
  s.clear();
  s.getRange('A1').setValue('Rent for ' + month).setFontWeight('bold').setFontSize(14);
  s.getRange(3, 1, 5, 2).setValues([['Units billed', sum.units], ['Total due (incl. past due)', sum.due], ['Collected', sum.paid], ['Still owed', sum.owed], ['Collected %', sum.collected]]);
  s.getRange(4, 2, 3, 1).setNumberFormat('$#,##0.00'); s.getRange(7, 2).setNumberFormat('0%');
  s.getRange(9, 1).setValue('Late').setFontWeight('bold');
  if (sum.late.length) s.getRange(10, 1, sum.late.length, 3).setValues(sum.late.map(function (x) { return [x.unit, x.tenant, x.balance]; }));
  else s.getRange(10, 1).setValue('Nobody. 🎉');
  var year = today.slice(0, 4);
  var se = scheduleE(rows_('Expenses', EXPENSE_HEADERS.length), year);
  var at = 12 + Math.max(1, sum.late.length);
  s.getRange(at, 1).setValue('Expenses ' + year + ' by Schedule E line (for your tax preparer)').setFontWeight('bold');
  var props = Object.keys(se.totals).sort();
  if (props.length) {
    s.getRange(at + 1, 1, 1, props.length + 1).setValues([['Category'].concat(props)]).setFontWeight('bold');
    var cats = SCHEDULE_E.filter(function (c) { return props.some(function (p) { return se.totals[p][c]; }); });
    if (cats.length) {
      s.getRange(at + 2, 1, cats.length, props.length + 1).setValues(cats.map(function (c) { return [c].concat(props.map(function (p) { return se.totals[p][c] || 0; })); }));
      s.getRange(at + 2, 2, cats.length, props.length).setNumberFormat('$#,##0.00');
    }
  } else s.getRange(at + 1, 1).setValue('No expenses yet this year.');
  if (se.problems.length) s.getRange(at + 20, 1).setValue('Check: ' + se.problems.join(' | ')).setFontColor('#a33');
  s.setColumnWidth(1, 260);
  return sum;
}

function formatLedger_() {
  var l = sheet_('Ledger');
  var n = Math.max(1, l.getLastRow() - 1);
  l.getRange(2, 4, n, 5).setNumberFormat('$#,##0.00');
  l.getRange(2, 11, n, 1).setNumberFormat('$#,##0.00');
  l.getRange(2, 1, n, 1).setNumberFormat('@');
}

/** Makes today's reminders and late notices (drafts by default) and adds late fees if Settings says so. */
function sendReminders() {
  var made = reminders_();
  SpreadsheetApp.getUi().alert(made.length ? made.join('\n') : 'Nothing to send today. Reminders go out 3 days before each due date, and late notices the day after the grace period, only to tenants who still owe.');
}

function reminders_() {
  var mode = String(setting_('Reminders') || 'Draft');
  if (mode === 'Off') return [];
  refresh_();
  var plan = reminderPlan(rows_('Units', UNIT_HEADERS.length), rows_('Ledger', LEDGER_HEADERS.length), today_(), String(setting_('Your name or business') || ''));
  var addFees = /^y/i.test(String(setting_('Add late fees automatically')));
  var l = sheet_('Ledger');
  var made = [];
  plan.forEach(function (p) {
    if (p.addLateFee && addFees) {
      var rows = rows_('Ledger', LEDGER_HEADERS.length);
      rows.forEach(function (r, i) {
        if (normalizeMonth(r[L.month]) === p.month && String(r[L.unit]).trim().toLowerCase() === p.unit.toLowerCase() && !(Number(r[L.lateFee]) > 0)) {
          l.getRange(i + 2, L.lateFee + 1).setValue(p.lateFee);
          l.getRange(i + 2, L.note + 1).setValue((r[L.note] ? r[L.note] + '; ' : '') + 'Late fee added ' + today_());
        }
      });
    }
    if (mode === 'Send') GmailApp.sendEmail(p.to, p.subject, p.body);
    else GmailApp.createDraft(p.to, p.subject, p.body);
    made.push(p.type + ' for ' + p.unit + (mode === 'Send' ? ' sent to ' : ' saved as a draft to ') + p.to);
  });
  if (addFees) refresh_();
  return made;
}

function dailyRun() {
  try { reminders_(); } catch (e) { console.warn(e.message); }
  refresh_();
}

function makeStatements() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Owner statements', 'Which month? (for example ' + today_().slice(0, 7) + ')', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var month = normalizeMonth(r.getResponseText());
  if (!month) { ui.alert('Type the month like 2026-11.'); return; }
  refresh_();
  var business = String(setting_('Your name or business') || '');
  var sts = ownerStatements(rows_('Units', UNIT_HEADERS.length), rows_('Ledger', LEDGER_HEADERS.length), rows_('Expenses', EXPENSE_HEADERS.length), month);
  var s = sheet_('Statements');
  s.clear();
  var row = 1, drafts = 0;
  sts.forEach(function (st) {
    var text = statementText(st, business);
    var lines = text.split('\n');
    s.getRange(row, 1, lines.length, 1).setValues(lines.map(function (x) { return [x]; }));
    s.getRange(row, 1).setFontWeight('bold');
    row += lines.length + 2;
    if (st.email) { GmailApp.createDraft(st.email, 'Owner statement ' + month + (business ? ' from ' + business : ''), text); drafts++; }
  });
  s.setColumnWidth(1, 640);
  SpreadsheetApp.getActive().setActiveSheet(s);
  ui.alert(sts.length + ' statement' + (sts.length === 1 ? '' : 's') + ' on the Statements tab' + (drafts ? ', and ' + drafts + ' saved as Gmail drafts to the owners. Check them and press Send.' : '.'));
}

function loadSampleData() {
  var ui = SpreadsheetApp.getUi();
  if (rows_('Units', 1).length && ui.alert('Replace Units, Ledger and Expenses with made-up sample data?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  if (sheet_('Settings').getLastRow() < 2) setUp();
  [['Units', SAMPLE_UNITS], ['Ledger', SAMPLE_LEDGER], ['Expenses', SAMPLE_EXPENSES]].forEach(function (x) {
    var s = sheet_(x[0]);
    if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, s.getLastColumn()).clearContent();
    s.getRange(2, 1, x[1].length, x[1][0].length).setValues(x[1]);
  });
  refresh();
}

function turnOff() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dailyRun') ScriptApp.deleteTrigger(t); });
  SpreadsheetApp.getUi().alert('The daily run is off: no reminders. Use Set up to turn it back on.');
}

function sheet_(name) {
  var ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}
