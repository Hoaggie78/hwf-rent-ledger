/**
 * @OnlyCurrentDoc
 * Rent Ledger 0.1.0: a free Hoagie Work Force tool. https://github.com/Hoaggie78/hwf-rent-ledger
 * Paste this whole file into Extensions > Apps Script (replacing what is there), save, then reload the sheet.
 * Generated from src/ by tools/bundle.js. Edit src/, not this file.
 */
// ===== Core.js =====
/**
 * Rent Ledger: the arithmetic for small landlords and property managers. Pure functions, unit-tested in Node.
 * One ledger row per unit per month; balances carry forward; reminders and late notices are planned here
 * and only sent (or saved as Gmail drafts) by the sheet.
 */

var UNIT_HEADERS = ['Unit', 'Property', 'Owner', 'Owner email', 'Tenant', 'Tenant email', 'Monthly rent', 'Due day', 'Grace days', 'Late fee', 'Management fee %', 'Lease ends'];
var LEDGER_HEADERS = ['Month', 'Unit', 'Tenant', 'Past due', 'Rent', 'Late fee', 'Total due', 'Paid', 'Paid on', 'Method', 'Balance', 'Status', 'Note'];
var EXPENSE_HEADERS = ['Date', 'Property', 'Unit', 'Category', 'Vendor', 'Amount', 'Note'];
// The rental expense lines on IRS Schedule E, so the tax preparer can copy totals straight across.
var SCHEDULE_E = ['Advertising', 'Auto and travel', 'Cleaning and maintenance', 'Commissions', 'Insurance', 'Legal and other professional fees', 'Management fees', 'Mortgage interest', 'Other interest', 'Repairs', 'Supplies', 'Taxes', 'Utilities', 'Depreciation', 'Other'];
var L = { month: 0, unit: 1, tenant: 2, pastDue: 3, rent: 4, lateFee: 5, total: 6, paid: 7, paidOn: 8, method: 9, balance: 10, status: 11, note: 12 };

function num(v) {
  if (typeof v === 'number') return v;
  var n = parseFloat(String(v === undefined || v === null ? '' : v).replace(/[^0-9.\-]/g, ''));
  return isNaN(n) ? 0 : n;
}
function r2(x) { return Math.round(x * 100) / 100; }
function pad(n) { return ('0' + n).slice(-2); }
function key(s) { return String(s || '').trim().toLowerCase(); }

function normalizeDate(value) {
  if (Object.prototype.toString.call(value) === '[object Date]') return value.getFullYear() + '-' + pad(value.getMonth() + 1) + '-' + pad(value.getDate());
  var s = String(value || '').trim();
  var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad(m[1]) + '-' + pad(m[2]);
  return '';
}

/** "2026-12", a Date, or "12/2026" → "2026-12". */
function normalizeMonth(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return v.getFullYear() + '-' + pad(v.getMonth() + 1);
  var s = String(v || '').trim();
  var m = s.match(/^(\d{4})-(\d{1,2})/);
  if (m) return m[1] + '-' + pad(m[2]);
  m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) return m[2] + '-' + pad(m[1]);
  return '';
}

function prevMonth(month) {
  var p = month.split('-').map(Number);
  return p[1] === 1 ? (p[0] - 1) + '-12' : p[0] + '-' + pad(p[1] - 1);
}

function addDays(date, n) {
  var p = date.split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

/** Due date for a month and a due day, clamped to the month's last day (due day 31 in February → the 28th or 29th). */
function dueDate(month, dueDay) {
  var p = month.split('-').map(Number);
  var last = new Date(Date.UTC(p[0], p[1], 0)).getUTCDate();
  return month + '-' + pad(Math.min(Math.max(1, Math.round(num(dueDay) || 1)), last));
}

function readUnits(rows) {
  var out = [];
  (rows || []).forEach(function (r) {
    if (!String(r[0] || '').trim()) return;
    out.push({ unit: String(r[0]).trim(), property: String(r[1] || ''), owner: String(r[2] || ''), ownerEmail: String(r[3] || ''), tenant: String(r[4] || ''), tenantEmail: String(r[5] || ''), rent: num(r[6]), dueDay: num(r[7]) || 1, grace: num(r[8]), lateFee: num(r[9]), mgmtPct: num(r[10]), leaseEnds: normalizeDate(r[11]) });
  });
  return out;
}

/** Works out Total due, Balance and Status for a ledger row, as of today. Returns a new row. */
function settleRow(row, unit, today) {
  var r = row.slice();
  var total = r2(num(r[L.pastDue]) + num(r[L.rent]) + num(r[L.lateFee]));
  var balance = r2(total - num(r[L.paid]));
  var month = normalizeMonth(r[L.month]);
  var lateAfter = unit ? addDays(dueDate(month, unit.dueDay), unit.grace) : dueDate(month, 1);
  var status;
  if (balance <= 0) status = balance < 0 ? 'Paid (credit)' : 'Paid';
  else if (today > lateAfter) status = num(r[L.paid]) > 0 ? 'Partly paid, late' : 'Late';
  else status = num(r[L.paid]) > 0 ? 'Partly paid' : 'Due';
  r[L.total] = total; r[L.balance] = balance; r[L.status] = status;
  return r;
}

/**
 * New ledger rows for a month: one per unit with a tenant, carrying last month's balance as Past due
 * (a credit carries as a negative). Units that already have a row for the month are skipped.
 */
function startMonthLogic(unitRows, ledgerRows, month, today) {
  var units = readUnits(unitRows);
  var prev = prevMonth(month);
  var have = {}, lastBal = {};
  (ledgerRows || []).forEach(function (r) {
    var m = normalizeMonth(r[L.month]);
    if (m === month) have[key(r[L.unit])] = 1;
    if (m === prev) lastBal[key(r[L.unit])] = num(r[L.total]) - num(r[L.paid]);
  });
  return units.filter(function (u) { return u.tenant && !have[key(u.unit)]; }).map(function (u) {
    var row = [month, u.unit, u.tenant, r2(lastBal[key(u.unit)] || 0), u.rent, 0, 0, 0, '', '', 0, '', ''];
    return settleRow(row, u, today);
  });
}

/** Collection summary for a month: [{label, value}] plus who's late. */
function monthSummary(ledgerRows, month) {
  var rows = (ledgerRows || []).filter(function (r) { return normalizeMonth(r[L.month]) === month; });
  var billed = rows.reduce(function (a, r) { return a + num(r[L.rent]) + num(r[L.lateFee]); }, 0);
  var due = rows.reduce(function (a, r) { return a + num(r[L.total]); }, 0);
  var paid = rows.reduce(function (a, r) { return a + num(r[L.paid]); }, 0);
  var late = rows.filter(function (r) { return /late/i.test(String(r[L.status])); }).map(function (r) { return { unit: r[L.unit], tenant: r[L.tenant], balance: num(r[L.balance]) }; });
  return { month: month, units: rows.length, billed: r2(billed), due: r2(due), paid: r2(paid), owed: r2(Math.max(0, due - paid)), collected: due > 0 ? Math.round(Math.min(1, paid / due) * 1000) / 1000 : '', late: late };
}

/**
 * What to send today. A reminder 3 days before each due date (if not paid yet); a late notice the day after
 * the grace period ends (if still owing), with the late fee added to that row once. Looks at last month,
 * this month and next month, because rent due on the 1st is reminded about in the month before.
 * If next month's ledger row hasn't been started yet, the reminder uses the unit's rent plus any balance.
 * Returns [{type, unit, tenant, to, subject, body, addLateFee, lateFee, month}]
 */
function reminderPlan(unitRows, ledgerRows, today, business) {
  var out = [];
  var thisMonth = today.slice(0, 7);
  var months = [prevMonth(thisMonth), thisMonth, nextMonth(thisMonth)];
  readUnits(unitRows).forEach(function (u) {
    if (!u.tenant || !u.tenantEmail) return;
    var first = String(u.tenant).split(/\s+/)[0];
    var mine = (ledgerRows || []).filter(function (r) { return key(r[L.unit]) === key(u.unit); });
    months.forEach(function (month) {
      var due = dueDate(month, u.dueDay);
      var row = mine.filter(function (r) { return normalizeMonth(r[L.month]) === month; })[0];
      var bal;
      if (row) bal = num(settleRow(row, u, today)[L.balance]);
      else {
        var earlier = mine.filter(function (r) { return normalizeMonth(r[L.month]) < month; })
          .sort(function (a, b) { return normalizeMonth(a[L.month]) < normalizeMonth(b[L.month]) ? 1 : -1; })[0];
        bal = u.rent + Math.max(0, earlier ? num(earlier[L.total]) + 0 - num(earlier[L.paid]) : 0);
      }
      if (!(bal > 0)) return;
      if (today === addDays(due, -3)) {
        out.push({ type: 'Reminder', unit: u.unit, tenant: u.tenant, to: u.tenantEmail, addLateFee: false, lateFee: 0, month: month,
          subject: 'Rent reminder: ' + u.unit + ', due ' + niceDate(due),
          body: 'Hi ' + first + ',\n\nA friendly reminder that rent for ' + u.unit + ' ($' + bal.toFixed(2) + ') is due on ' + niceDate(due) + '.\n\nIf you\'ve already paid, thank you, and please ignore this.\n\n' + (business || 'Your landlord') });
      }
      if (row && today === addDays(due, u.grace + 1) && !(num(row[L.lateFee]) > 0)) {
        var fee = u.lateFee || 0;
        out.push({ type: 'Late notice', unit: u.unit, tenant: u.tenant, to: u.tenantEmail, addLateFee: fee > 0, lateFee: fee, month: month,
          subject: 'Rent past due: ' + u.unit,
          body: 'Hi ' + first + ',\n\nWe haven\'t received rent for ' + u.unit + ', which was due on ' + niceDate(due) + '. The balance is $' + bal.toFixed(2) + (fee > 0 ? ', and a late fee of $' + fee.toFixed(2) + ' applies under your lease, for a total of $' + (bal + fee).toFixed(2) : '') + '.\n\nIf something has come up, please reply or call so we can talk about it.\n\n' + (business || 'Your landlord') });
      }
    });
  });
  return out;
}

function nextMonth(month) {
  var p = month.split('-').map(Number);
  return p[1] === 12 ? (p[0] + 1) + '-01' : p[0] + '-' + pad(p[1] + 1);
}

function niceDate(d) {
  var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var p = d.split('-').map(Number);
  return months[p[1] - 1] + ' ' + p[2];
}

/** Expenses by property and Schedule E category for a year: {property: {category: total}} and problems. */
function scheduleE(expenseRows, year) {
  var out = {}, problems = [];
  (expenseRows || []).forEach(function (r, i) {
    var d = normalizeDate(r[0]);
    if (!d && !String(r[5] || '').trim()) return;
    if (!d) { problems.push('Expenses row ' + (i + 2) + ': no date.'); return; }
    if (d.slice(0, 4) !== String(year)) return;
    var cat = SCHEDULE_E.filter(function (c) { return key(c) === key(r[3]); })[0];
    if (!cat) { problems.push('Expenses row ' + (i + 2) + ': "' + r[3] + '" isn\'t a Schedule E category, so it was counted as Other.'); cat = 'Other'; }
    var prop = String(r[1] || '(no property)');
    out[prop] = out[prop] || {};
    out[prop][cat] = r2((out[prop][cat] || 0) + num(r[5]));
  });
  return { totals: out, problems: problems };
}

/**
 * Owner statements for a month: rent collected for each owner's units, expenses dated that month for their
 * properties (or units), the management fee on collected rent, and the net to the owner.
 */
function ownerStatements(unitRows, ledgerRows, expenseRows, month) {
  var units = readUnits(unitRows);
  var owners = {};
  units.forEach(function (u) {
    var k = key(u.owner) || '(no owner)';
    var o = owners[k] || (owners[k] = { owner: u.owner || '(no owner)', email: u.ownerEmail, units: [], properties: {}, income: [], expenses: [], collected: 0, fee: 0, spent: 0 });
    o.units.push(u);
    o.properties[key(u.property)] = 1;
  });
  (ledgerRows || []).forEach(function (r) {
    if (normalizeMonth(r[L.month]) !== month) return;
    var u = units.filter(function (x) { return key(x.unit) === key(r[L.unit]); })[0];
    if (!u) return;
    var o = owners[key(u.owner) || '(no owner)'];
    var paid = num(r[L.paid]);
    o.income.push([u.unit, r[L.tenant], num(r[L.total]), paid, r[L.status]]);
    o.collected += paid;
    o.fee += paid * (u.mgmtPct || 0) / 100;
  });
  (expenseRows || []).forEach(function (r) {
    var d = normalizeDate(r[0]);
    if (!d || d.slice(0, 7) !== month) return;
    Object.keys(owners).forEach(function (k) {
      var o = owners[k];
      var unitMatch = String(r[2] || '').trim() && o.units.some(function (u) { return key(u.unit) === key(r[2]); });
      var propMatch = !String(r[2] || '').trim() && o.properties[key(r[1])];
      if (unitMatch || propMatch) { o.expenses.push([d, r[1], r[2] || '', r[3], r[4], num(r[5])]); o.spent += num(r[5]); }
    });
  });
  return Object.keys(owners).sort().map(function (k) {
    var o = owners[k];
    return { owner: o.owner, email: o.email, month: month, income: o.income, expenses: o.expenses, collected: r2(o.collected), fee: r2(o.fee), spent: r2(o.spent), net: r2(o.collected - o.fee - o.spent) };
  });
}

function statementText(st, business) {
  var lines = [(business || 'Property management') + ': owner statement for ' + st.month, 'Owner: ' + st.owner, '', 'Rent'];
  st.income.forEach(function (i) { lines.push('  ' + i[0] + ' (' + i[1] + '): billed $' + i[2].toFixed(2) + ', collected $' + i[3].toFixed(2) + ', ' + i[4]); });
  lines.push('Collected: $' + st.collected.toFixed(2), '', 'Expenses');
  if (!st.expenses.length) lines.push('  None this month');
  st.expenses.forEach(function (e) { lines.push('  ' + e[0] + ' ' + e[3] + ' · ' + e[4] + ': $' + e[5].toFixed(2)); });
  lines.push('Expenses: $' + st.spent.toFixed(2), 'Management fee: $' + st.fee.toFixed(2), '', 'Net to owner: $' + st.net.toFixed(2));
  return lines.join('\n');
}

if (typeof module !== 'undefined') {
  module.exports = {
    UNIT_HEADERS: UNIT_HEADERS, LEDGER_HEADERS: LEDGER_HEADERS, EXPENSE_HEADERS: EXPENSE_HEADERS, SCHEDULE_E: SCHEDULE_E, L: L,
    dueDate: dueDate, settleRow: settleRow, startMonthLogic: startMonthLogic, monthSummary: monthSummary, reminderPlan: reminderPlan,
    scheduleE: scheduleE, ownerStatements: ownerStatements, statementText: statementText, readUnits: readUnits,
    normalizeMonth: normalizeMonth, prevMonth: prevMonth, addDays: addDays,
  };
}

// ===== Sample.js =====
/**
 * Rent Ledger: made-up units, tenants, owners and expenses for the demo. No real people or addresses.
 */

var SAMPLE_UNITS = [
  ['12 Elm #1', '12 Elm St', 'Pat Owner', 'pat@example.com', 'Alex Kim', 'alex@example.com', 1450, 1, 5, 75, 8, '2027-06-30'],
  ['12 Elm #2', '12 Elm St', 'Pat Owner', 'pat@example.com', 'Sam Diaz', 'sam@example.com', 1300, 1, 5, 75, 8, '2027-02-28'],
  ['40 Bay Cottage', '40 Bay Rd', 'River Trust', 'trust@example.com', 'Jo Park', 'jo@example.com', 1850, 5, 3, 90, 10, '2026-12-31'],
  ['40 Bay Studio', '40 Bay Rd', 'River Trust', 'trust@example.com', '', '', 1100, 1, 5, 75, 10, ''],
];

// November: Alex paid, Sam paid half, Jo paid. December has been started; Alex and Jo paid.
var SAMPLE_LEDGER = [
  ['2026-11', '12 Elm #1', 'Alex Kim', 0, 1450, 0, 1450, 1450, '2026-11-01', 'Zelle', 0, 'Paid', ''],
  ['2026-11', '12 Elm #2', 'Sam Diaz', 0, 1300, 75, 1375, 700, '2026-11-09', 'Check', 675, 'Partly paid, late', 'Rest promised Dec 1'],
  ['2026-11', '40 Bay Cottage', 'Jo Park', 0, 1850, 0, 1850, 1850, '2026-11-04', 'ACH', 0, 'Paid', ''],
  ['2026-12', '12 Elm #1', 'Alex Kim', 0, 1450, 0, 1450, 1450, '2026-12-01', 'Zelle', 0, 'Paid', ''],
  ['2026-12', '12 Elm #2', 'Sam Diaz', 675, 1300, 0, 1975, 0, '', '', 1975, 'Due', ''],
  ['2026-12', '40 Bay Cottage', 'Jo Park', 0, 1850, 0, 1850, 1850, '2026-12-02', 'ACH', 0, 'Paid', ''],
];

var SAMPLE_EXPENSES = [
  ['2026-11-14', '12 Elm St', '12 Elm #2', 'Repairs', 'Coast Plumbing', 240, 'Kitchen faucet'],
  ['2026-11-20', '40 Bay Rd', '', 'Cleaning and maintenance', 'Green Yard Co.', 120, 'Gutters'],
  ['2026-12-01', '12 Elm St', '', 'Insurance', 'Redwood Mutual', 410, 'Quarterly'],
  ['2026-12-02', '40 Bay Rd', '40 Bay Studio', 'Advertising', 'Craigslist', 5, 'Studio listing'],
  ['2026-12-02', '40 Bay Rd', '', 'Utilities', 'City water', 96, ''],
];

if (typeof module !== 'undefined') {
  module.exports = { SAMPLE_UNITS: SAMPLE_UNITS, SAMPLE_LEDGER: SAMPLE_LEDGER, SAMPLE_EXPENSES: SAMPLE_EXPENSES };
}

// ===== Sheet.js =====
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
