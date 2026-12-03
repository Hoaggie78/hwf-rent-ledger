const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/Core.js');
const S = require('../src/Sample.js');
const L = C.L;

test('due dates clamp to the end of short months', () => {
  assert.equal(C.dueDate('2027-02', 31), '2027-02-28');
  assert.equal(C.dueDate('2028-02', 30), '2028-02-29');
  assert.equal(C.dueDate('2026-12', 1), '2026-12-01');
  assert.equal(C.dueDate('2026-12', ''), '2026-12-01');
});

test('a row\'s total, balance and status as of today (grace period respected)', () => {
  const u = C.readUnits(S.SAMPLE_UNITS)[1]; // Sam: due the 1st, 5 days grace
  const row = S.SAMPLE_LEDGER[4]; // December: 675 past due + 1300 rent, nothing paid
  assert.deepEqual(C.settleRow(row, u, '2026-12-06').slice(L.total, L.status + 1).filter((x, i) => i !== 1 && i !== 2 && i !== 3), [1975, 1975, 'Due']);
  assert.equal(C.settleRow(row, u, '2026-12-07')[L.status], 'Late');
  const part = row.slice(); part[L.paid] = 1000;
  assert.equal(C.settleRow(part, u, '2026-12-07')[L.status], 'Partly paid, late');
  part[L.paid] = 2000;
  const over = C.settleRow(part, u, '2026-12-07');
  assert.deepEqual([over[L.balance], over[L.status]], [-25, 'Paid (credit)']);
});

test('starting a month carries last month\'s balance and skips empty units and existing rows', () => {
  const jan = C.startMonthLogic(S.SAMPLE_UNITS, S.SAMPLE_LEDGER, '2027-01', '2027-01-01');
  assert.deepEqual(jan.map((r) => [r[L.unit], r[L.pastDue], r[L.rent], r[L.total]]), [
    ['12 Elm #1', 0, 1450, 1450], ['12 Elm #2', 1975, 1300, 3275], ['40 Bay Cottage', 0, 1850, 1850],
  ]);
  assert.equal(C.startMonthLogic(S.SAMPLE_UNITS, S.SAMPLE_LEDGER, '2026-12', '2026-12-03').length, 0, 'December already started');
});

test('month summary: due, collected, owed, % and who\'s late', () => {
  const s = C.monthSummary(S.SAMPLE_LEDGER, '2026-11');
  assert.deepEqual([s.units, s.billed, s.due, s.paid, s.owed, s.collected], [3, 4675, 4675, 4000, 675, 0.856]);
  assert.deepEqual(s.late, [{ unit: '12 Elm #2', tenant: 'Sam Diaz', balance: 675 }]);
});

test('reminders 3 days before, even when the due date is in next month and its row isn\'t started yet', () => {
  const nov = S.SAMPLE_LEDGER.slice(0, 3);
  const plan = C.reminderPlan(S.SAMPLE_UNITS, nov, '2026-11-28', 'Sample Property Co.');
  assert.deepEqual(plan.map((p) => [p.type, p.unit, p.month]), [['Reminder', '12 Elm #1', '2026-12'], ['Reminder', '12 Elm #2', '2026-12']]);
  assert.match(plan[0].body, /^Hi Alex,\n\nA friendly reminder that rent for 12 Elm #1 \(\$1450\.00\) is due on December 1\./);
  assert.match(plan[1].body, /\$1975\.00/, 'includes November\'s unpaid balance');
  assert.match(plan[1].body, /Sample Property Co\.$/);
});

test('no reminder for tenants who already paid, or units with no email', () => {
  assert.deepEqual(C.reminderPlan(S.SAMPLE_UNITS, S.SAMPLE_LEDGER, '2026-11-28').map((p) => p.unit), ['12 Elm #2'], 'Alex already paid December');
  assert.deepEqual(C.reminderPlan(S.SAMPLE_UNITS, S.SAMPLE_LEDGER, '2026-12-02'), [], 'Jo paid early');
});

test('late notice the day after the grace period, with the late fee, only once', () => {
  const plan = C.reminderPlan(S.SAMPLE_UNITS, S.SAMPLE_LEDGER, '2026-12-07');
  assert.equal(plan.length, 1);
  assert.deepEqual([plan[0].type, plan[0].unit, plan[0].addLateFee, plan[0].lateFee], ['Late notice', '12 Elm #2', true, 75]);
  assert.match(plan[0].body, /balance is \$1975\.00, and a late fee of \$75\.00 applies under your lease, for a total of \$2050\.00/);
  const withFee = S.SAMPLE_LEDGER.map((r) => r.slice()); withFee[4][L.lateFee] = 75;
  assert.deepEqual(C.reminderPlan(S.SAMPLE_UNITS, withFee, '2026-12-07'), [], 'the fee is already on the row');
});

test('expenses by Schedule E line, per property, for a year', () => {
  const se = C.scheduleE(S.SAMPLE_EXPENSES.concat([['2026-12-03', '40 Bay Rd', '', 'Pizza', 'Party', 30, ''], ['2025-12-01', '40 Bay Rd', '', 'Repairs', 'Old', 999, '']]), 2026);
  assert.deepEqual(se.totals['12 Elm St'], { Repairs: 240, Insurance: 410 });
  assert.deepEqual(se.totals['40 Bay Rd'], { 'Cleaning and maintenance': 120, Advertising: 5, Utilities: 96, Other: 30 });
  assert.match(se.problems[0], /"Pizza" isn't a Schedule E category/);
});

test('owner statements: rent collected, expenses, management fee, net', () => {
  const sts = C.ownerStatements(S.SAMPLE_UNITS, S.SAMPLE_LEDGER, S.SAMPLE_EXPENSES, '2026-11');
  assert.deepEqual(sts.map((s) => [s.owner, s.collected, s.spent, s.fee, s.net]), [
    ['Pat Owner', 2150, 240, 172, 1738],
    ['River Trust', 1850, 120, 185, 1545],
  ]);
  const text = C.statementText(sts[0], 'Sample Property Co.');
  assert.match(text, /^Sample Property Co\.: owner statement for 2026-11\nOwner: Pat Owner/);
  assert.match(text, /12 Elm #2 \(Sam Diaz\): billed \$1375\.00, collected \$700\.00, Partly paid, late/);
  assert.match(text, /Net to owner: \$1738\.00$/);
});
