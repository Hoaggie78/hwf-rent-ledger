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
