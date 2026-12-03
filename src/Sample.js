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
