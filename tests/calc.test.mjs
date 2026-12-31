import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as calc from "../js/calc.js";
import { buildImport, budgetId } from "../js/importer.js";
import { toCents, donutSegments, daysBetween } from "../js/util.js";
import { buildCsvImport, parseCsv, transactionsCsv } from "../js/csv.js";
import { mergeData } from "../js/merge.js";
import { COLLECTIONS } from "../js/db.js";

const backup = JSON.parse(readFileSync(new URL("./fixture-backup.json", import.meta.url), "utf8"));
const empty = Object.fromEntries(COLLECTIONS.map((n) => [n, []]));
const { changes, summary } = buildImport(backup, empty);
assert.equal(summary.transactions, 400); assert.equal(summary.cards, 3); assert.equal(summary.loans, 1); assert.equal(summary.stocks, 2);
const data = changes; // live arrays

// --- debt (compare with Decimal results)
const debt = calc.debtData(data);
const bal = Object.fromEntries(debt.cards.map((c) => [c.card.name, c.balance]));
assert.deepEqual(bal, { "Capital One": 721119, "Chase": 53163, "Discover": 780153 });
assert.equal(debt.totalUsed, 1554435);
assert.equal(debt.utilization.toFixed(1), "68.0");
assert.equal(debt.utilizationLevel, "high");
assert.equal(debt.loans[0].balance, 2776302);
assert.equal(debt.loans[0].paidPct.toFixed(1), "0.8");
assert.equal(debt.totalDebt, 1554435 + 2776302);
assert.equal(data.loans[0].aprMilli, 9640);

// --- loan payment allocation
const loan = data.loans[0];
const r = calc.allocateLoanPayment(loan, data.loanPayments, { date: "2026-10-31", totalCents: 50003, interestFrom: "", interestCents: null, feesCents: 0 }, "2026-11-01");
assert.ok(r.ok, JSON.stringify(r));
assert.equal(r.days, 31); assert.equal(r.interest, 22731); assert.equal(r.principal, 50003 - 22731); assert.equal(r.remaining, 2776302 - (50003 - 22731));
assert.equal(calc.allocateLoanPayment(loan, data.loanPayments, { date: "2026-09-29", totalCents: 50003, interestCents: null, feesCents: 0 }, "2026-11-01").ok, false);
assert.match(calc.allocateLoanPayment(loan, data.loanPayments, { date: "2026-10-31", totalCents: 100, interestCents: null, feesCents: 0 }, "2026-11-01").errors[0], /does not cover interest/);
assert.match(calc.allocateLoanPayment(loan, data.loanPayments, { date: "2026-12-31", totalCents: 50003, interestCents: null, feesCents: 0 }, "2026-11-01").errors[0], /today or an earlier/);
const firstLoan = { ...loan, id: "L2" };
assert.match(calc.allocateLoanPayment(firstLoan, [], { date: "2026-10-01", totalCents: 50003, interestFrom: "", interestCents: null, feesCents: 0 }, "2026-11-01").errors[0], /interest starts/i);
const fr = calc.allocateLoanPayment(firstLoan, [], { date: "2026-10-13", totalCents: 50003, interestFrom: "2026-09-13", interestCents: 28815, feesCents: 0 }, "2026-11-01");
assert.equal(fr.principal, 21188); assert.equal(fr.estimated, false);
// half-up rounding exactness
assert.equal(calc.estimateInterest(36500, 1000, 1), 1);   // 365.00*1%/365 = 0.01
assert.equal(calc.estimateInterest(18250, 1000, 1), 1);   // 0.005 -> 0.01 (half up)
assert.equal(calc.estimateInterest(18249, 1000, 1), 0);

// --- portfolio
const folio = calc.portfolio(data, Date.parse(backup.exported_at) + 1000);
assert.equal(folio.totalInvested, 15752); assert.equal(folio.pricedValue, 15777); assert.equal(folio.totalValue, 17027);
assert.equal(folio.gainLoss, 25); assert.equal(folio.cashBalance, 1250);
assert.equal(calc.portfolio(data, Date.parse(backup.exported_at) + 16 * 60000).needsRefresh, true);

// --- card summary
const s = calc.monthlyCardSummary(calc.filterCardActivity(data.cardActivity, {}));
assert.deepEqual(s.map((x) => [x.month, x.charges, x.payments, x.net]), [["2026-10", 3053, 0, 3053], ["2026-09", 41226, 51829, -10603]]);

// --- dashboard
const d = calc.dashboard(data, "2026-10", "2026-10-28");
const octTotal = data.transactions.filter((t) => t.date.startsWith("2026-10")).reduce((a, t) => a + t.amountCents, 0);
assert.equal(d.monthTotal, octTotal);
assert.equal(d.categoryTotals.reduce((a, r) => a + r.spent, 0), octTotal);
assert.equal(d.trend.length, 12); assert.equal(d.trend[11].month, "2026-10"); assert.equal(d.trend[0].month, "2025-11");
for (const row of d.categoryTotals) assert.equal(row.monthlyRows.reduce((a, x) => a + x.total, 0), row.spent);
assert.equal(d.netWorth, 0 + 17027 - (1554435 + 2776302));
assert.equal(d.recent.length, 6);
assert.ok(d.monthOptions[0] >= "2026-10" && d.monthOptions.at(-1) === "2025-09");
assert.equal(d.budget, null);
// donut segments cover 100%
assert.ok(Math.abs(d.donut.reduce((a, x) => a + x.share, 0) - 100) < 1e-6);
assert.equal(donutSegments([{ label: "a", value: 5, color: "#000" }], 5)[0].path.split("M").length, 3); // full ring = 2 arcs

// --- budget (port of budget_summary)
const food = data.categories.find((c) => c.name === "Food");
const budgets = [
  { id: budgetId("2026-10", ""), month: "2026-10", name: "", amountCents: 300000 },
  { id: budgetId("2026-10", "Food"), month: "2026-10", name: "Food", amountCents: 50000 },
  { id: budgetId("2026-10", "Netflix, Haircut"), month: "2026-10", name: "Netflix, Haircut", amountCents: 3000 },
  { id: budgetId("2026-10", "Walmart"), month: "2026-10", name: "Walmart", amountCents: 1000 },
  { id: budgetId("2026-10", "Nonexistent"), month: "2026-10", name: "Nonexistent", amountCents: 1000 },
];
const bd = { ...data, budgets };
const b = calc.budgetSummary(bd, "2026-10", d.categoryTotals, d.monthTotal, "2026-10-28");
const foodSpent = data.transactions.filter((t) => t.date.startsWith("2026-10") && t.categoryId === food.id).reduce((a, t) => a + t.amountCents, 0);
assert.equal(b.rows.find((x) => x.name === "Food").spent, foodSpent);
assert.deepEqual(b.rows.find((x) => x.name === "Food").how, ["category"]);
assert.ok(b.rows.find((x) => x.name === "Netflix, Haircut").how.every((h) => h === "subcategory"));
assert.equal(b.rows.find((x) => x.name === "Nonexistent").matched, 0);
assert.equal(b.overall, 300000); assert.equal(b.inProgress, true); assert.equal(b.daysLeft, 4);
assert.equal(b.elapsedPct.toFixed(4), (28 / 31 * 100).toFixed(4));
for (let i = 1; i < b.rows.length; i++) assert.ok(b.rows[i - 1].pct >= b.rows[i].pct);
assert.equal(calc.levelFor(86, 100), "mid"); assert.equal(calc.levelFor(101, 100), "high"); assert.equal(calc.levelFor(5, 0), "high");
assert.equal(calc.previousBudgetMonth(budgets, "2026-12"), "2026-10");
const past = calc.budgetSummary(bd, "2026-10", d.categoryTotals, d.monthTotal, "2026-11-05");
assert.equal(past.inProgress, false); assert.equal(past.elapsedPct, 100);

// --- transactions list
const filtered = calc.filterTransactions(data.transactions, { q: "walmart", category: "", from: "2026-01-01", to: "2026-12-31" });
assert.ok(filtered.every((t) => /walmart/i.test(t.notes + t.description) && t.date >= "2026-01-01"));
const groups = calc.groupTransactions(calc.sortTransactions(data.transactions, "date_desc").slice(0, 30), "date_desc", "2026-10-28");
assert.ok(groups[0].title.includes(","));
assert.equal(calc.groupTransactions(data.transactions.slice(0, 5), "amount_desc", "2026-10-28").length, 1);
const sorted = calc.sortTransactions(data.transactions, "amount_desc");
for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i - 1].amountCents >= sorted[i].amountCents);

// --- CSV round trip
const names = { category: (id) => data.categories.find((c) => c.id === id)?.name || "", subcategory: (id) => data.subcategories.find((x) => x.id === id)?.name || "", account: (id) => data.accounts.find((a) => a.id === id)?.name || "" };
const csv = transactionsCsv(data.transactions, names);
assert.equal(parseCsv(csv).length, 401);
let n = 0; const ci = buildCsvImport(csv, empty, { skipDuplicates: true, newId: () => "n" + n++ });
assert.deepEqual(ci.errors, []);
assert.equal(ci.changes.transactions.reduce((a, t) => a + t.amountCents, 0), data.transactions.reduce((a, t) => a + t.amountCents, 0));
const ci2 = buildCsvImport(csv, data, { skipDuplicates: true, newId: () => "m" + n++ });
assert.equal(ci2.created, 0);
assert.ok(ci.changes.transactions.some((t) => t.notes === 'note with "quotes" & <tags>'));
assert.match(transactionsCsv([{ date: "2026-01-01", description: "=HYPERLINK()", amountCents: 100, notes: "" }], names), /'=HYPERLINK/);

// --- sync keeps unknown collections; v1-only remote merges with v2 local
const local = { ...empty, cards: data.cards };
const remote = { transactions: [], futureThing: [{ id: "x" }] };
const m = mergeData(local, remote, COLLECTIONS);
assert.equal(m.remoteChanged, true); assert.equal(m.merged.cards.length, 3);

// --- import twice is idempotent; restore format round trip
assert.deepEqual(buildImport(backup, empty), buildImport(backup, empty));
const restore = buildImport({ format: "finance-drive-export", data: changes }, empty);
assert.equal(restore.changes.loans.length, 1); assert.equal(restore.summary.kind, "restore");
assert.equal(calc.toMilli("9.64"), 9640); assert.equal(calc.toMilli("6.499"), 6499); assert.equal(calc.toMilli("x"), null);
assert.equal(daysBetween("2026-09-30", "2026-10-31"), 31); assert.equal(daysBetween("2026-03-07", "2026-03-09"), 2);
assert.equal(toCents("-50"), -5000);
console.log("calc/import/csv unit tests passed");

// ---- buying more of a stock you already hold
{
    const { combinePurchase } = await import("../js/calc.js");
    const a = combinePurchase(2, 25, 2, 27);
    assert.deepEqual(a, { shares: 4, averageCost: 26 });
    const b = combinePurchase(4, 26, 1, 31);
    assert.deepEqual(b, { shares: 5, averageCost: 27 });
    const c = combinePurchase(0.5, 100, 0.25, 130);
    assert.equal(c.shares, 0.75);
    assert.equal(c.averageCost, 110);
    console.log("combinePurchase ✓");
}

// ---- cash assets linked to bank accounts
{
    const { linkedBalance, liveAssets, depositsOf } = await import("../js/calc.js");
    const asset = { id: "a1", kind: "cash", name: "CSB", valueCents: 100000, valueDate: "2026-10-10", valueSetAt: "2026-10-10T12:00:00.000Z", accountIds: ["csb"] };
    const data = {
        assets: [asset],
        transactions: [
            { id: "t0", date: "2026-10-09", accountId: "csb", amountCents: 999, description: "before" },
            { id: "t1", date: "2026-10-10", accountId: "csb", amountCents: 500, description: "same day, earlier", createdAt: "2026-10-10T08:00:00.000Z" },
            { id: "t2", date: "2026-10-10", accountId: "csb", amountCents: 1500, description: "same day, later", createdAt: "2026-10-10T13:00:00.000Z" },
            { id: "t3", date: "2026-10-12", accountId: "csb", amountCents: 2500, description: "after" },
            { id: "t4", date: "2026-10-12", accountId: "chase-credit", amountCents: 7777, description: "other account" },
        ],
        earnings: [
            { id: "e1", date: "2026-10-15", accountId: "csb", amountCents: 200000, description: "pay" },
            { id: "e2", date: "2026-10-30", accountId: "csb", amountCents: 250000, splits: [{ accountId: "csb", amountCents: 200000 }, { accountId: "chase", amountCents: 50000 }], description: "split pay" },
        ],
    };
    const f = linkedBalance(asset, data);
    assert.equal(f.spent, 4000);           // t2 + t3
    assert.equal(f.deposited, 400000);     // e1 + csb part of e2
    assert.equal(f.valueCents, 100000 - 4000 + 400000);
    assert.equal(liveAssets(data)[0].valueCents, 496000);
    assert.equal(linkedBalance({ ...asset, accountIds: [] }, data), null);
    assert.deepEqual(depositsOf({ accountId: "x", amountCents: 5 }), [{ accountId: "x", amountCents: 5 }]);
    console.log("linked cash balances ✓");
}

// ---- budget lines: card payments and "Mark paid"
{
    const { budgetSummary } = await import("../js/calc.js");
    const data = {
        budgets: [
            { id: "b1", month: "2026-11", name: "AMEX", amountCents: 5200 },
            { id: "b2", month: "2026-11", name: "BoA", amountCents: 5000 },
            { id: "b3", month: "2026-11", name: "Netflix", amountCents: 700, paid: true },
            { id: "b4", month: "2026-11", name: "Groceries", amountCents: 50000 },
        ],
        cards: [{ id: "c1", name: "AMEX" }, { id: "c2", name: "Bank of America" }],
        cardActivity: [
            { id: "p1", cardId: "c1", date: "2026-10-30", budgetMonth: "2026-11", description: "Payment", changeCents: -5200 },
            { id: "p2", cardId: "c2", date: "2026-10-30", description: "Payment", changeCents: -5000 },      // counts in October
            { id: "p3", cardId: "c1", date: "2026-11-03", description: "New charge / purchase", changeCents: 900 },
        ],
        transactions: [{ id: "t1", date: "2026-11-02", categoryId: "food", description: "Groceries", amountCents: 12000 }],
        categories: [], subcategories: [],
    };
    const b = budgetSummary(data, "2026-11", [], 12000, "2026-11-05");
    const row = (n) => b.rows.find((r) => r.name === n);
    assert.equal(row("AMEX").spent, 5200);
    assert.equal(row("BoA").spent, 0);
    assert.equal(row("Netflix").spent, 700);
    assert.equal(row("Groceries").spent, 12000);
    assert.equal(b.spent, 12000 + 5200 + 700);
    console.log("budget card payments + paid ✓");
}

// ---- crypto holdings and portfolio history
{
    const { portfolio, quoteKey, historySnapshot, historySeries } = await import("../js/calc.js");
    const data = {
        stocks: [
            { id: "s1", symbol: "AAPL", shares: 2, averageCost: 100 },
            { id: "c1", assetType: "crypto", coinId: "bitcoin", symbol: "BTC", shares: 0.01, averageCost: 50000 },
        ],
        quotes: [
            { id: "q-AAPL", price: 150, checkedAt: Date.now() },
            { id: "q-cg-bitcoin", price: 60000, checkedAt: Date.now() },
        ],
        prefs: [{ id: "investment-cash", balanceCents: 1000 }],
    };
    assert.equal(quoteKey(data.stocks[1]), "q-cg-bitcoin");
    const f = portfolio(data);
    assert.equal(f.stocks.value, 30000);
    assert.equal(f.crypto.value, 60000);
    assert.equal(f.totalValue, 30000 + 60000 + 1000);
    // snapshot: first save, then unchanged within 10 minutes -> null
    const t = Date.UTC(2026, 10, 5, 15);
    const s1 = historySnapshot(f, null, "2026-11-05", t);
    assert.equal(s1.valueCents, 91000);
    assert.equal(s1.costCents, 20000 + 50000 + 1000);
    assert.equal(historySnapshot(f, s1, "2026-11-05", t + 60000), null);
    const s2 = historySnapshot(f, s1, "2026-11-05", t + 11 * 60000);
    assert.equal(s2.points.length, 2);
    // incomplete prices -> no snapshot
    assert.equal(historySnapshot(portfolio({ ...data, quotes: [] }), null, "2026-11-05", t), null);
    // series
    const recs = ["2026-09-30", "2026-10-10", "2026-10-20", "2026-11-04", "2026-11-05"].map((d, i) => ({ date: d, valueCents: 1000 * (i + 1) }));
    recs[4].points = [[t, 5000], [t + 600000, 5100]];
    const m = historySeries(recs, "1M", "2026-11-05");
    assert.deepEqual(m.map((p) => p.day), ["2026-09-30", "2026-10-10", "2026-10-20", "2026-11-04", "2026-11-05"]); // includes the day before the range
    const d1 = historySeries(recs, "1D", "2026-11-05");
    assert.equal(d1[0].v, 4000); // yesterday's close first
    assert.equal(d1.length, 3);
    const w = historySeries(recs, "1W", "2026-11-05");
    assert.deepEqual(w.map((p) => p.day), ["2026-10-20", "2026-11-04", "2026-11-05"]);
    console.log("crypto + portfolio history ✓");
}

// ---- selling and investment history export
{
    const { sellFromHolding, investmentHistory, portfolio, combinePurchase } = await import("../js/calc.js");
    const { investmentsCsv } = await import("../js/csv.js");
    // 4 @ $26 avg; sell 1 @ $30 with $1 fee -> proceeds 29, basis 26, gain 3
    const r = sellFromHolding({ shares: 4, averageCost: 26 }, 1, 30, 100);
    assert.deepEqual(r, { shares: 3, proceedsCents: 2900, costBasisCents: 2600, gainCents: 300 });
    const all = sellFromHolding({ shares: 0.3, averageCost: 100 }, 0.3, 90);
    assert.equal(all.shares, 0);
    assert.equal(all.gainCents, -300);
    const jets = { id: "s1", symbol: "JETS", shares: 3, averageCost: 26, purchases: [
        { date: "2026-10-01", shares: 2, price: 25, kind: "start" },
        { date: "2026-10-15", shares: 2, price: 27, kind: "buy" },
        { date: "2026-11-02", shares: 1, price: 30, kind: "sell", feesCents: 100, proceedsCents: 2900, costBasisCents: 2600, gainCents: 300 },
    ] };
    const gone = { id: "s2", symbol: "OLD", shares: 0, averageCost: 10, purchases: [{ date: "2026-09-01", shares: 5, price: 10, kind: "start" }, { date: "2026-09-20", shares: 5, price: 12, kind: "sell", proceedsCents: 6000, costBasisCents: 5000, gainCents: 1000 }] };
    const data = { stocks: [jets, gone], quotes: [{ id: "q-JETS", price: 28, date: "2026-11-05", checkedAt: Date.now() }], prefs: [] };
    const f = portfolio(data);
    assert.equal(f.holdings.length, 1);                 // sold-out holding hidden
    assert.equal(f.realizedCents, 1300);
    const rows = investmentHistory(data);
    assert.deepEqual(rows.map((x) => x.action), ["Added", "Sold", "Added", "Bought", "Sold", "Current value"]);
    const sold = rows.find((x) => x.symbol === "JETS" && x.action === "Sold");
    assert.equal(sold.sharesAfter, 3); assert.equal(sold.avgAfter, 26);
    const cur = rows[rows.length - 1];
    assert.equal(cur.amountCents, 8400); assert.equal(cur.gainCents, 600); assert.ok(cur.unrealized);
    const csv = investmentsCsv(rows);
    assert.ok(csv.includes("2026-11-02,Stock/ETF,JETS,,Sold,1,30,29.00,1.00,26.00,3.00,Realized,3,26"));
    assert.ok(csv.includes("Current value,3,28,84.00,,78.00,6.00,Unrealized"));
    console.log("selling + investment export ✓");
}

// ---- "Paid with" on card and loan payments
{
    const { linkedBalance, accountPayments, cardFlow, earningsSummary } = await import("../js/calc.js");
    const asset = { id: "a1", kind: "cash", name: "Bank", valueCents: 100000, valueDate: "2026-10-10", accountIds: ["bank"] };
    const base = {
        assets: [asset], earnings: [], accounts: [{ id: "bank", kind: "debit" }],
        cards: [{ id: "c1", name: "Amex" }], loans: [{ id: "l1", name: "Car" }],
        transactions: [
            { id: "t1", date: "2026-10-14", accountId: "bank", amountCents: 7000, description: "Amex bill, also logged as spending" },
            { id: "t2", date: "2026-10-20", accountId: "other", amountCents: 5000, description: "same amount, other account" },
        ],
        cardActivity: [
            { id: "p1", cardId: "c1", date: "2026-10-15", description: "Payment", changeCents: -7000, accountId: "bank" },     // matches t1
            { id: "p2", cardId: "c1", date: "2026-10-16", description: "Payment", changeCents: -7000, accountId: "bank" },     // t1 is used up
            { id: "p3", cardId: "c1", date: "2026-10-20", description: "Payment", changeCents: -5000, accountId: "bank" },
            { id: "p4", cardId: "c1", date: "2026-10-05", description: "Payment", changeCents: -900, accountId: "bank" },      // before the balance was set
            { id: "p5", cardId: "c1", date: "2026-10-21", description: "Payment", changeCents: -1100 },                        // no account
            { id: "p6", cardId: "c1", date: "2026-10-21", description: "Refund", changeCents: -1300, accountId: "bank" },      // not a payment
        ],
        loanPayments: [{ id: "lp1", loanId: "l1", date: "2026-10-22", totalCents: 20000, accountId: "bank" }],
    };
    assert.deepEqual(accountPayments(base).payments.map((p) => p.id), ["p2", "p3", "p4", "lp1"]);
    const f = linkedBalance(asset, base);
    assert.equal(f.spent, 7000);
    assert.equal(f.paid, 7000 + 5000 + 20000);
    assert.equal(f.valueCents, 100000 - 7000 - 32000);
    assert.ok(f.items.some((i) => i.label === "Payment to Car" && i.amountCents === -20000));
    // The account a payment came from never changes what counts as spending.
    const without = { ...base, cardActivity: base.cardActivity.map(({ accountId, ...a }) => a), loanPayments: base.loanPayments.map(({ accountId, ...p }) => p) };
    assert.deepEqual(cardFlow(base, "2026-10"), cardFlow(without, "2026-10"));
    assert.equal(earningsSummary(base, "2026-10", "2026-10-31").spent, earningsSummary(without, "2026-10", "2026-10-31").spent);
    // Same account, amount and week, but about something else: both count.
    const pair = (t, extra = {}) => accountPayments({
        ...base, loanPayments: [], cards: [...base.cards, { id: "c2", name: "Bank of America" }], categories: [{ id: "g", name: "Gifts" }],
        cardActivity: [{ id: "p", cardId: "c2", date: "2026-10-31", description: "Payment", changeCents: -10000, accountId: "bank" }],
        transactions: [{ id: "t", date: "2026-11-01", accountId: "bank", amountCents: 10000, categoryId: "g", ...t }], ...extra,
    });
    assert.equal(pair({ description: "Birthday present" }).payments.length, 1);
    assert.equal(pair({ description: "Amex bill" }).payments.length, 1);          // another card
    assert.equal(pair({ description: "BoA bill" }).payments.length, 0);
    assert.equal(pair({ description: "Bank of America" }).payments.length, 0);
    assert.equal(pair({ description: "Credit card payment" }).payments.length, 0);
    const loanPair = { cardActivity: [], loanPayments: [{ id: "p", loanId: "l1", date: "2026-10-31", totalCents: 10000, accountId: "bank" }] };
    assert.equal(pair({ description: "Birthday present" }, loanPair).payments.length, 1);
    assert.deepEqual([...pair({ description: "Car payment" }, loanPair).logged], ["t"]);
    console.log("paid with ✓");
}

// ---- notebook: restored from a backup, absent from older ones
{
    const note = { id: "note-2026-12", updatedAt: 5, month: "2026-12", text: "500 car\n500 groceries" };
    const restore = (data) => buildImport({ format: "finance-drive-export", version: 2, data }, empty).changes.notebook;
    assert.deepEqual(restore({ notebook: [note] }), [note]);
    assert.deepEqual(restore({ budgets: [] }), []);
    console.log("notebook backup ✓");
}
