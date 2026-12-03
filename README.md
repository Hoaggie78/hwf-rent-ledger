# Rent Ledger

**See who's paid at a glance, carry balances forward automatically, get rent reminders drafted for you, and hand owners and your tax preparer clean numbers.**

A free Google Sheet for small landlords (1–20 units) and small property managers. One row per unit per month, balances that carry over by themselves, a 9 a.m. run that drafts friendly reminders and late notices in your Gmail, owner statements in one click, and expenses sorted by the lines on Schedule E.

*Made by [Hoagie Work Force](https://hoagieworkforce.com), hands-on AI and automation help for small businesses in Humboldt County, California. The units, tenants and owners in this guide are made up.*

---

## Contents

1. [The problem this fixes](#1-the-problem-this-fixes)
2. [What it does (and doesn't do)](#2-what-it-does-and-doesnt-do)
3. [What you'll see](#3-what-youll-see)
4. [Before you start](#4-before-you-start)
5. [Set it up, step by step](#5-set-it-up-step-by-step)
6. [Every month](#6-every-month)
7. [If something goes wrong](#7-if-something-goes-wrong)
8. [Questions people ask](#8-questions-people-ask)
9. [Safety, privacy and the legal line](#9-safety-privacy-and-the-legal-line)
10. [Ask Claude or ChatGPT for help](#10-ask-claude-or-chatgpt-for-help)
11. [Want it done for you?](#11-want-it-done-for-you)
12. [For builders](#12-for-builders)

---

## 1. The problem this fixes

- A landlord in a 2026 BiggerPockets thread said existing rent sheets have *"Missing columns, no summary formulas, no way to scan who's paid at a glance."* Replies asked for payment date, method, late fees, balance and a monthly collection percentage. ([BiggerPockets](https://www.biggerpockets.com/forums/52/topics/1277850-free-google-sheets-rent-payment-tracker-template-for-landlords))
- Another set up an automatic reminder *"on the 28th of each month that rent is due soon"*. Without it, rent kept arriving late. ([BiggerPockets](https://biggerpockets.com/forums/52/topics/171294-do-you-send-invoices-or-monthly-sms-email-reminders-to-tenants-see-my-method-for-small-time-landlords))
- A small property manager described month-end: *"Track rent + expenses in a spreadsheet," "Clean it up manually," "Format into a report," "Send to owners"*, adding *"it's honestly more time than it should be."* ([BiggerPockets](https://www.biggerpockets.com/posts/7272550))

**Rent Ledger gives you the right columns, does the balances, drafts the reminders, and builds the owner statements.**

---

## 2. What it does (and doesn't do)

**It does:**

- **Start a new month** in one click: a row for every unit with a tenant, with last month's unpaid balance (or credit) carried over as **Past due**.
- Work out **Total due, Balance and Status** (Due → Partly paid → Late → Paid → Paid with credit), respecting each unit's **grace days**.
- Show a **Summary**: this month's total due, collected, still owed, % collected, and who's late.
- **Every morning at 9:**
  - a **reminder 3 days before** each due date, to tenants who haven't paid. This works for rent due on the 1st too, even before you've started the new month.
  - a **late notice the day after the grace period**, to tenants who still owe.
  - **Saved in your Gmail Drafts** for you to check and send. You can switch to sending automatically, or turn it off.
- Optionally **add the late fee** from your Units list to the row, once.
- **Owner statements**: for each owner, rent billed and collected per unit, that month's expenses for their property or units, your management fee, and net to the owner. They go on a Statements tab and into Gmail Drafts addressed to each owner.
- **Expenses by Schedule E line**, per property, for the year, for your tax preparer.

**It doesn't:**

- Collect rent or connect to your bank. You type what came in.
- Send legal notices. See [section 9](#9-safety-privacy-and-the-legal-line).
- Do your taxes. It sorts expenses; your tax preparer decides what's deductible.
- Cost anything.

---

## 3. What you'll see

**Ledger** (sample, November):

| Month | Unit | Tenant | Past due | Rent | Late fee | Total due | Paid | Paid on | Method | Balance | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11 | 12 Elm #1 | Alex Kim | 0 | 1,450 | 0 | 1,450 | 1,450 | 11/1 | Zelle | 0 | Paid |
| 2026-11 | 12 Elm #2 | Sam Diaz | 0 | 1,300 | 75 | 1,375 | 700 | 11/9 | Check | 675 | **Partly paid, late** |
| 2026-11 | 40 Bay Cottage | Jo Park | 0 | 1,850 | 0 | 1,850 | 1,850 | 11/4 | ACH | 0 | Paid |

**Summary:** $4,675 due · $4,000 collected · $675 still owed · 86% collected · Late: 12 Elm #2.

**Owner statement** (Pat Owner, November): collected $2,150 · expenses $240 (kitchen faucet) · management fee $172 · **net to owner $1,738**.

**A reminder draft** (in Gmail):

> **Rent reminder: 12 Elm #1, due December 1**
> Hi Alex, a friendly reminder that rent for 12 Elm #1 ($1450.00) is due on December 1. If you've already paid, thank you, and please ignore this.

---

## 4. Before you start

- [ ] **A Google account** (the Gmail you use with tenants).
- [ ] **A computer** for setup.
- [ ] **Your units:** tenant name and email, rent, due day, grace days, late fee (only if it's in the lease), and for managers, the owner and your fee %.
- [ ] **About 20 minutes.**

No coding. Every step says exactly what to click.

---

## 5. Set it up, step by step

### Step 1: Make the sheet and add the script

1. Go to **[sheets.new](https://sheets.new)** and name it **Rent ledger**.
2. Click **Extensions → Apps Script**. Click in the code, press **Ctrl+A** (**⌘+A** on a Mac) and delete it.
3. Open **[RentLedger.gs](dist/RentLedger.gs)**, click **Copy raw file** (two squares, top right), paste it in, and click **Save**.
4. Close that tab and **reload the sheet**. A **Rent ledger** menu appears next to **Help**.

### Step 2: Turn it on

1. Click **Rent ledger → Set up (first time)**.
2. **Authorisation required** → **OK** → pick your Google account.
3. **"Google hasn't verified this app"** → **Advanced** → **Go to … (unsafe)**. It's your own script; see [section 9](#9-safety-privacy-and-the-legal-line).
4. Tick **Select all**, click **Continue**, then **Rent ledger → Set up (first time)** again.

**Want to see it first?** Click **Rent ledger → Load sample data (demo)**.

### Step 3: Fill in Settings and Units

- **Settings:**
  - Your name or business (signs the emails).
  - **Reminders: Draft** (recommended to start), **Send** or **Off**.
  - **Add late fees automatically:** yes or no.
- **Units:** one row per unit, in these columns:

  | Column | Example |
  |---|---|
  | Unit | 12 Elm #2 |
  | Property | 12 Elm St (groups expenses and statements) |
  | Owner, Owner email | Only if you manage for owners |
  | Tenant, Tenant email | Sam Diaz, sam@… (leave Tenant blank for a vacant unit) |
  | Monthly rent | 1300 |
  | Due day | 1 (the 31st becomes the last day in short months) |
  | Grace days | 5 |
  | Late fee | 75, only if your lease says so |
  | Management fee % | 8 |
  | Lease ends | 2027-02-28 |

### Step 4: Start your first month

Click **Rent ledger → Start a new month**, type the month like `2026-12`, and click **OK**.

---

## 6. Every month

1. **On the 1st** (or whenever): **Start a new month**. Balances carry over by themselves.
2. **When rent comes in:** on that unit's row, type **Paid** (the amount), **Paid on** (date) and **Method**. Partial payments: type what came in; the balance shows what's left.
3. **Each morning:** check **Gmail → Drafts** for reminders and late notices, read them, and press **Send**. Or set Reminders to **Send** once you trust it.
4. **Log expenses** on **Expenses** as they happen, picking the **Category** from the dropdown.
5. **Month-end (managers):** **Rent ledger → Make owner statements**, type the month, check the Gmail drafts, and send.
6. **Tax time:** the **Summary** tab shows the year's expenses by property and Schedule E line. Send that to your tax preparer.

---

## 7. If something goes wrong

| What you see | What it means | What to do |
|---|---|---|
| No **Rent ledger** menu | Not reloaded, or script not saved. | Reload; check Extensions → Apps Script. |
| "Google hasn't verified this app" | Normal for your own script. | **Advanced → Go to … (unsafe)**, tick **Select all**, **Continue**. |
| Status still says Due after they paid | Balances refresh each morning. | **Rent ledger → Refresh balances and summary**. |
| "Every unit with a tenant already has a row for …" | That month is already started. | Nothing to do. |
| A unit wasn't added to the month | Tenant is blank on Units (vacant). | Fill in the tenant. |
| No reminder drafts | Reminders is Off; no tenant email; or it's not 3 days before the due date or the day after grace. | Check Settings and Units. Use **Make today's reminders now** to test. |
| A late fee wasn't added | **Add late fees automatically** is no, or Late fee is blank on Units. | Change Settings, or type the fee yourself. |
| Expense counted as **Other** | The category was typed by hand. | Pick from the dropdown. |

To see what happened on a morning run: **Extensions → Apps Script → Executions**.

Still stuck? Email **contact@hoagieworkforce.com** or call or text **(707) 502-2302**.

---

## 8. Questions people ask

**Does it cost anything?** No.

**Can tenants see it?** No. It's your private sheet. They only get the emails you send.

**Can I text reminders instead?** Not in this free version. Ask about the done-for-you version.

**A tenant is on a payment plan.** Set **Reminders** to **Off** while it runs, or delete their draft each morning. Note the plan in the row's **Note**.

**Two owners share a property?** Use one Owner name per unit (for example "Pat & Lee Owner").

**Can my bookkeeper use it?** Share as **Viewer** or **Editor**.

---

## 9. Safety, privacy and the legal line

- **The "late notice" is a friendly email, not a legal notice.** A formal notice, like California's 3-day notice to pay rent or quit, has strict rules about what it says, the amount and how it's delivered. **Don't use these emails as one.** Talk to your local landlord association, a landlord-tenant attorney or legal aid.
- **Late fees** must be in your lease and reasonable under your state and local law. Check before you turn on automatic late fees.
- **Reminders start as drafts** so nothing goes to a tenant until you've read it.
- **Tenant information stays in your Google account.** Hoagie Work Force can't see it. The script works on this sheet, writes Gmail drafts (or sends, if you choose), and runs once a morning. You can read every line in [`dist/RentLedger.gs`](dist/RentLedger.gs).
- **Why Google says "unverified":** Google only verifies apps published for the public. A script you paste into your own sheet never is.

---

## 10. Ask Claude or ChatGPT for help

Add the free **Rent Ledger helper** to Claude or ChatGPT. It **moves your old rent spreadsheet into Units and Ledger rows**, sorts a pile of expenses into Schedule E lines, and drafts respectful tenant emails (payment plans, renewals, move-out), plus setup help. It will always point you to a professional for legal notices. Two-minute instructions: **[ai/README.md](ai/README.md)**.

---

## 11. Want it done for you?

**Hoagie Work Force** can clean up your existing rent and expense records (with a list of every change), set this up for your units and owners, add text reminders and a payment link, and show you the month-end routine.

That's an **HWF-103 "Spreadsheet cleanup"** plus **HWF-101 "Take a chore off your plate"** job: fixed prices agreed in writing first, with 30 days of free fixes.

**[Book a free session](https://hoagieworkforce.com/#contact)** · call or text **(707) 502-2302** · **contact@hoagieworkforce.com**

---

## 12. For builders

| File | What it does |
|---|---|
| `src/Core.js` | Due dates (clamped), row settling, starting a month with carried balances, monthly summary, reminder and late-notice planning across month boundaries, Schedule E totals, owner statements. Unit-tested. |
| `src/Sheet.js` | Menu, tabs, dropdowns, the 9 a.m. trigger, Gmail drafts (or send), Statements tab. |
| `src/Sample.js` | Made-up units, ledger and expenses. |
| `dist/RentLedger.gs` | The one file to paste (`npm run bundle`). |
| `ai/` | Claude skill and ChatGPT GPT (`npm run build-ai`). |

```sh
npm test
```

Issues and pull requests are welcome.

## License

[MIT](LICENSE): free for anyone to use, change and share, including in a business.
