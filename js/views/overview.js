// Overview (the web app's dashboard.html).

import * as store from "../store.js";
import { dashboard, earningsSummary, ASSET_KINDS, label } from "../calc.js";
import {
    esc, money, signedMoney, pct, signedPct, cssPct, today, monthOf, isMonth, shiftMonth,
    fmtMonthLong, fmtMonthName, fmtMonthShort, fmtMonthYear, fmtDay, fmtDayNoYear, fmtMonthYearShort, initials, timeAgo, plural, newId,
} from "../util.js";
import { donutHtml, bindDonuts, openSheet, closeSheet, toast, cardMonthNavHtml } from "../ui.js";
import { navigate, refreshQuotesIfStale } from "../app.js";
import { notebookCard, bindNotebook } from "./notebook.js";
import * as quotes from "../quotes.js";

const pill = (level) => (level === "high" ? "loss" : level === "mid" ? "warn" : "gain");

export function overviewView({ el, query, rerender }) {
    const day = today();
    const month = isMonth(query.m) ? query.m : monthOf(day);
    const data = store.snapshot();
    const d = dashboard(data, month, day);
    const go = (m) => `#/?m=${m}`;
    const monthName = fmtMonthName(month);
    const debt = d.debt;
    const folio = d.portfolio;
    const firstRun = !data.transactions.length && !data.categories.length && !data.cards.length && !data.earnings.length;
    const flow = earningsSummary(data, month, day);
    // The notebook and budget cards can show another month than the rest of the page (‹ › on the card).
    const cardMonths = { nm: isMonth(query.nm) ? query.nm : month, bm: isMonth(query.bm) ? query.bm : month };
    const budgetMonth = cardMonths.bm;

    el.innerHTML = `
    <div class="page-head">
        <div>
            <h1>Overview</h1>
            <p class="muted">Here’s where your money stands.</p>
        </div>
        <div class="month-switch" aria-label="Choose month">
            <a href="${go(shiftMonth(month, -1))}" aria-label="Previous month"><svg width="18" height="18"><use href="#i-left"/></svg></a>
            <select class="month-select" aria-label="Jump to month" data-month-select>
                ${d.monthOptions.map((m) => `<option value="${m}" ${m === month ? "selected" : ""}>${esc(fmtMonthLong(m))}</option>`).join("")}
            </select>
            <a href="${go(shiftMonth(month, 1))}" aria-label="Next month"><svg width="18" height="18"><use href="#i-right"/></svg></a>
            ${d.isCurrentMonth ? "" : `<a href="#/" class="btn-small" style="width:auto;padding:0 10px" title="Back to this month">Today</a>`}
        </div>
    </div>

    ${firstRun ? `
    <section class="card empty-hero" style="margin-bottom:16px">
        <h2>Welcome to Finance 👋</h2>
        <p class="muted">Track spending, earnings, budgets, credit cards, loans and what you own. Everything stays on this device and, if you sign in, in a private folder in <em>your own</em> Google Drive.</p>
        <div class="form-actions">
            <button type="button" class="btn" data-starter>Start with starter categories</button>
            <a class="btn btn-secondary" href="#/settings">Sign in or import a backup</a>
        </div>
        <p class="faint small" style="margin-top:12px">Coming from the older Personal Finance web app? Settings → Import backup brings everything across.</p>
    </section>` : ""}

    <div class="grid grid-4">
        <section class="card stat">
            <div class="stat-label">Spent in ${esc(monthName)}</div>
            <div class="stat-value">${money(d.monthTotal)}</div>
            <div class="stat-sub">${d.changePct !== null
                ? `<span class="pill ${d.changePct > 0 ? "up" : "down"}">${signedPct(d.changePct, 0)}</span> vs ${esc(fmtMonthShort(d.previousMonth))}`
                : plural(d.monthCount, "transaction")}</div>
        </section>
        <section class="card stat">
            <div class="stat-label">Net worth</div>
            <div class="stat-value ${d.netWorth < 0 ? "bad" : ""}">${money(d.netWorth, 0)}</div>
            <div class="stat-sub">Assets − debt</div>
        </section>
        <section class="card stat">
            <div class="stat-label">Total debt</div>
            <div class="stat-value">${money(debt.totalDebt, 0)}</div>
            <div class="stat-sub">${debt.cards.length
                ? `<span class="pill ${pill(debt.utilizationLevel)}">${pct(debt.utilization, 0)}</span> card utilization`
                : "Cards &amp; loans"}</div>
        </section>
        <section class="card stat">
            <div class="stat-label">Assets</div>
            <div class="stat-value">${d.hasInvestments || d.assets.length ? money(d.totalAssets, 0) : "—"}</div>
            <div class="stat-sub">${d.assets.length ? `Property ${money(d.assetsValue, 0)} · Investments ${money(d.investmentsValue, 0)}`
                : folio.gainLoss !== null && folio.holdings.length ? `<span class="pill ${folio.gainLoss >= 0 ? "gain" : "loss"}">${signedPct(folio.gainPct)}</span> investments all-time`
                : d.hasInvestments ? "Awaiting prices" : "Not set up"}</div>
        </section>
    </div>

    <div class="grid grid-main" style="margin-top:16px">
        <div class="stack">
            <section class="card">
                <div class="card-head">
                    <h2>Spending by category</h2>
                    <a href="#/activity" data-see-all>See all</a>
                </div>
                ${d.monthTotal ? `
                <div class="donut-wrap">
                    ${donutHtml(d.donut, { centerValue: money(d.monthTotal, 0), centerLabel: `${d.monthCount} items`, label: "Spending by category", openPrefix: "cat:" })}
                    <div>
                        ${d.categoryTotals.filter((r) => r.spent).map((r) => `
                        <button type="button" class="row" style="display:block;padding:0" data-open="cat:${esc(r.category.id)}" aria-haspopup="dialog">
                            <div class="cat-row">
                                <span class="cat-name"><span class="swatch" style="background:${r.color}"></span><span>${esc(r.category.name)}</span></span>
                                <span class="num"><strong>${money(r.spent)}</strong> <span class="faint small">${pct(r.share, 0)}</span></span>
                                <div class="bar"><span style="width:${cssPct(d.largest ? (r.spent / d.largest) * 100 : 0)}%;background:${r.color}"></span></div>
                            </div>
                        </button>`).join("")}
                    </div>
                </div>
                <p class="faint small" style="margin:12px 0 0">Hover a slice to see the category; tap it (or a row) for subcategories and 12-month history.</p>
                ` : d.hasCategories
                    ? `<div class="empty"><strong>No spending in ${esc(fmtMonthLong(month))}</strong>Add a transaction to see it here.</div>`
                    : `<div class="empty"><strong>No categories yet</strong><a href="#/settings">Create your categories</a> to get started.</div>`}
            </section>

            <section class="card">
                <div class="card-head">
                    <h2>Monthly trend</h2>
                    <span class="muted small">12-month average ${money(d.averageMonth, 0)}</span>
                </div>
                <div class="trend" role="img" aria-label="Total spending for each of the last 12 months.">
                    ${d.trend.map((t) => `
                    <a href="${go(t.month)}" class="${t.selected ? "selected" : ""}" title="${esc(fmtMonthLong(t.month))}: ${esc(money(t.total))}">
                        <span class="col" style="height:${cssPct(t.height)}%"></span>
                        <span>${esc(fmtMonthShort(t.month)[0])}</span>
                    </a>`).join("")}
                </div>
            </section>

            ${notebookCard(cardMonths.nm, month)}

            ${budgetCard(budgetMonth === month ? d : dashboard(data, budgetMonth, day), budgetMonth, month)}
        </div>

        <div class="stack">
            <section class="card">
                <div class="card-head">
                    <h2>Cash flow · ${esc(monthName)}</h2>
                    <a href="#/earnings?m=${month}">Earnings</a>
                </div>
                ${flow.monthTotal || flow.spent ? `
                <div class="cashflow">
                    <div><span>Earned</span><strong class="good">${money(flow.monthTotal, 0)}</strong></div>
                    <div><span>Spent</span><strong>${money(flow.spent, 0)}</strong></div>
                    <div><span>${flow.saved >= 0 ? "Saved" : "Overspent"}</span><strong class="${flow.saved >= 0 ? "" : "bad"}">${money(Math.abs(flow.saved), 0)}</strong></div>
                </div>
                ${flow.savingsRate !== null ? `<div class="bar thick" style="margin:12px 0 4px"><span class="${flow.saved < 0 ? "high" : ""}" style="width:${cssPct(flow.monthTotal ? (flow.spent / flow.monthTotal) * 100 : 100)}%"></span></div>
                <p class="muted small" style="margin:0">${flow.saved >= 0 ? `You kept ${pct(flow.savingsRate, 0)} of what you earned.` : `Spending is ${pct(-flow.savingsRate, 0)} above earnings.`}</p>`
                : `<p class="muted small" style="margin:10px 0 0"><a href="#/earning/new">Add your earnings</a> to see how much you saved.</p>`}
                ${cardFlowHtml(flow)}
                ` : `<div class="empty"><strong>Nothing yet for ${esc(fmtMonthLong(month))}</strong><a href="#/earning/new">Add earnings</a> or <a href="#/add">spending</a>.</div>`}
            </section>

            <section class="card">
                <div class="card-head">
                    <h2>Recently added</h2>
                    <a href="#/activity">All activity</a>
                </div>
                <ul class="list">
                ${d.recent.map((t) => {
                    const category = store.get("categories", t.categoryId);
                    const sub = store.get("subcategories", t.subcategoryId);
                    return `
                    <li class="row">
                        <span class="dot" style="background:${d.colors.get(t.categoryId) || "var(--accent)"}" aria-hidden="true">${esc(initials(category?.name || "?"))}</span>
                        <div class="row-main">
                            <div class="row-title">${esc(t.description)}</div>
                            <div class="row-sub">${esc(fmtDayNoYear(t.date))} · ${esc(category?.name || "Uncategorized")}${sub ? ` / ${esc(sub.name)}` : ""}</div>
                        </div>
                        <div class="row-end row-amount">${money(t.amountCents)}</div>
                    </li>`;
                }).join("") || `<li class="empty"><strong>Nothing yet</strong><a href="#/add">Add your first transaction</a></li>`}
                </ul>
            </section>

            <section class="card">
                <div class="card-head">
                    <h2>Debt</h2>
                    <a href="#/cards">Manage</a>
                </div>
                ${debt.hasAccounts ? `
                    ${debt.cards.length ? `
                    <div class="row">
                        <div class="row-main">
                            <div class="row-title">Credit cards</div>
                            <div class="row-sub">${money(debt.totalAvailable, 0)} available of ${money(debt.totalLimit, 0)}</div>
                        </div>
                        <div class="row-end row-amount">${money(debt.totalUsed)}</div>
                    </div>
                    <div class="bar thick" style="margin:2px 0 8px"><span class="${debt.utilizationLevel}" style="width:${cssPct(debt.utilization)}%"></span></div>` : ""}
                    ${debt.loans.map((item) => `
                    <a class="row" href="#/loan/${encodeURIComponent(item.loan.id)}" style="color:inherit;text-decoration:none">
                        <div class="row-main">
                            <div class="row-title">${esc(item.loan.name)}</div>
                            <div class="row-sub">${pct(item.paidPct, 0)} paid off · ${(item.loan.aprMilli / 1000).toFixed(2)}% APR</div>
                        </div>
                        <div class="row-end row-amount">${money(item.balance)}</div>
                    </a>`).join("")}
                ` : `<div class="empty"><strong>No debt tracked</strong><a href="#/card/new">Add a card</a> or <a href="#/loan/new">a loan</a>.</div>`}
            </section>

            <section class="card">
                <div class="card-head">
                    <h2>Assets</h2>
                    <a href="#/assets">Details</a>
                </div>
                ${d.assets.map((a) => `
                    <div class="row">
                        <div class="row-main"><div class="row-title">${esc(a.name)}</div>
                            <div class="row-sub">${esc(label(ASSET_KINDS, a.kind))} · value as of ${esc(fmtDay(a.valueDate))}</div></div>
                        <div class="row-end row-amount">${money(a.valueCents)}</div>
                    </div>`).join("")}
                ${d.hasInvestments ? `
                    <div class="row">
                        <div class="row-main"><div class="row-title">Portfolio value</div>
                            <div class="row-sub">${folio.lastChecked ? `Prices updated ${esc(timeAgo(folio.lastChecked))}` : "Prices not loaded yet"}</div></div>
                        <div class="row-end row-amount">${money(d.investmentsValue)}</div>
                    </div>
                    ${folio.gainLoss !== null ? `
                    <div class="row">
                        <div class="row-main"><div class="row-title">Unrealized gain/loss</div></div>
                        <div class="row-end row-amount ${folio.gainLoss >= 0 ? "good" : "bad"}">${signedMoney(folio.gainLoss)}</div>
                    </div>` : ""}
                    ${folio.holdings.length && !quotes.apiKey() ? `<p class="notice small" style="margin:10px 0 0">Live prices are off. <a href="#/finnhub">Add your free Finnhub key</a>.</p>` : ""}
                ` : !d.assets.length ? `<div class="empty"><strong>No assets yet</strong><a href="#/asset/new">Add your car or home</a> or <a href="#/stock/new">a holding</a></div>` : ""}
            </section>
        </div>
    </div>`;

    el.querySelector("[data-month-select]").addEventListener("change", (e) => navigate(`/?m=${e.target.value}`));
    el.querySelector("[data-starter]")?.addEventListener("click", async () => {
        const { buildStarter } = await import("../importer.js");
        await store.mergeIn(buildStarter(newId));
        toast("Starter categories added — edit them any time in Settings.");
        navigate("/add");
    });
    el.querySelector("[data-see-all]").addEventListener("click", (e) => {
        e.preventDefault();
        import("./activity.js").then(({ setActivityFilters }) => {
            setActivityFilters({ from: `${month}-01`, to: d.monthEnd });
            navigate("/activity");
        });
    });
    el.querySelectorAll("[data-open^='cat:']").forEach((node) => node.addEventListener("click", () => {
        const row = d.categoryTotals.find((r) => r.category.id === node.dataset.open.slice(4));
        if (row) openCategory(row, month);
    }));
    bindDonuts(el);
    // Mark a budget line paid (or undo) right from the card.
    el.querySelectorAll("[data-paid]").forEach((b) => b.addEventListener("click", async () => {
        const line = store.get("budgets", b.dataset.paid);
        if (!line) return;
        await store.save("budgets", { ...line, paid: !line.paid });
        rerender();
    }));
    bindNotebook(el);
    // Change only one card's month, without jumping to the top of the page.
    el.querySelectorAll("[data-card-month]").forEach((b) => b.addEventListener("click", () => {
        const { cardMonth: key, step } = b.dataset;
        const params = new URLSearchParams({ m: month });
        for (const [k, m] of Object.entries({ ...cardMonths, [key]: b.dataset.month })) if (m !== month) params.set(k, m);
        history.replaceState(null, "", `#/?${params}`);
        rerender();
        (el.querySelector(`[data-card-month="${key}"][data-step="${step}"]`) || el.querySelector(`[data-card-month="${key}"]`))?.focus({ preventScroll: true });
    }));
    if (folio.needsRefresh) refreshQuotesIfStale();
}

function budgetCard(d, month, pageMonth) {
    const b = d.budget;
    const monthName = fmtMonthName(month);
    const editHref = `#/budget?m=${month}`;
    const nav = cardMonthNavHtml("bm", month, pageMonth, "budget");
    if (!b) {
        const others = [...new Set(store.all("budgets").map((x) => x.month))].filter((m) => m !== month).sort().reverse().slice(0, 6);
        return `
        <section class="card" id="budget">
            <div class="card-head budget-card-head"><h2>Budget</h2>${nav}<a href="${editHref}">Set budget</a></div>
            <div class="empty"><strong>No budget for ${esc(fmtMonthLong(month))}</strong>Set an overall limit and type the budget lines you care about.
                <a href="${editHref}">Set budget</a> · <a href="${editHref}&copy=1">copy last budget</a></div>
            ${others.length ? `<p class="muted small budget-other-months">Months with a budget: ${others.map((m) => `<button type="button" class="link" data-card-month="bm" data-step="go" data-month="${m}">${esc(fmtMonthYear(m))}</button>`).join(" · ")}</p>` : ""}
        </section>`;
    }
    return `
    <section class="card" id="budget">
        <div class="card-head budget-card-head"><h2>Budget</h2>${nav}<a href="${editHref}">Edit</a></div>
        <div class="budget-top">
            <div>
                <div class="stat-value ${b.level === "high" ? "bad" : ""}">${money(b.spent)}</div>
                <div class="muted small">of ${money(b.overall)}${b.overallIsSum ? " (sum of budget lines)" : ""}</div>
            </div>
            <div style="text-align:right">
                ${b.remaining >= 0
                    ? `<div class="row-amount good">${money(b.remaining)} left</div>
                       ${b.perDayLeft ? `<div class="muted small">≈ ${money(Math.round(b.perDayLeft))}/day for ${plural(b.daysLeft, "day")}</div>` : ""}`
                    : `<div class="row-amount bad">${signedMoney(b.remaining)} over</div>`}
            </div>
        </div>
        <div class="bar thick budget-bar" style="margin:12px 0 4px">
            <span class="${b.level}" style="width:${cssPct(b.pct)}%"></span>
            ${b.inProgress ? `<i class="pace" style="left:${cssPct(b.elapsedPct)}%" title="Where you'd be at an even pace"></i>` : ""}
        </div>
        <p class="muted small" style="margin:0 0 6px">
            ${pct(b.pct, 0)} used${b.inProgress ? ` · ${pct(b.elapsedPct, 0)} of the month gone ·
            ${b.ahead > 0 ? `<span class="bad">${money(Math.round(b.ahead), 0)} ahead of pace</span>` : `<span class="good">on track</span>`}` : ""}
        </p>
        ${b.rows.map((r) => `
        <div class="cat-row">
            <span class="cat-name"><span class="swatch" style="background:${r.color}"></span><span>${esc(r.name)}${r.note ? `<span class="budget-line-note">${esc(r.note)}</span>` : ""}</span></span>
            <span class="num budget-line-end">
                <span><strong class="${r.level === "high" && !r.paid ? "bad" : ""}">${money(r.spent, 0)}</strong> <span class="faint small">/ ${money(r.budget, 0)}</span></span>
                ${r.paid || r.spent < r.budget ? `<button type="button" class="paid-toggle ${r.paid ? "is-paid" : ""}" data-paid="${esc(r.id)}" aria-pressed="${r.paid}" title="${r.paid ? "Marked paid. Tap to undo" : "Count this line as paid"}">${r.paid ? "✓ Paid" : "Mark paid"}</button>` : ""}
            </span>
            <div class="bar"><span class="${r.paid ? "low" : r.level}" style="width:${cssPct(r.pct)}%"></span></div>
            ${r.cardPaid ? `<span class="faint small" style="grid-column:1/-1">Includes ${money(r.cardPaid)} paid to ${esc(r.card.name)}</span>`
                : !r.matched ? `<span class="faint small" style="grid-column:1/-1">${r.card ? `Payments to ${esc(r.card.name)} count here, or tap Mark paid` : `No transactions match “${esc(r.name)}” yet`}</span>` : ""}
        </div>`).join("")}
        ${b.rows.length && b.unbudgeted ? `<p class="faint small" style="margin:8px 0 0">${money(b.unbudgeted)} spent on things not in a budget line.</p>` : ""}
    </section>`;
}

function openCategory(row, month) {
    const c = row.category;
    // This month's transactions in the category, newest first.
    const items = store.all("transactions")
        .filter((t) => t.categoryId === c.id && monthOf(t.date) === month)
        .sort((x, y) => y.date.localeCompare(x.date) || (y.createdAt || "").localeCompare(x.createdAt || ""));
    const subName = (id) => store.get("subcategories", id)?.name || "";
    const accountName = (id) => store.get("accounts", id)?.name || "";
    openSheet(`<span class="swatch" style="background:${row.color}"></span> ${esc(c.name)}`, `
        <p class="muted">${esc(fmtMonthLong(month))} · ${money(row.spent)}</p>
        ${row.spent ? `
        <div class="donut-wrap" style="margin-bottom:16px">
            ${donutHtml(row.donut, { centerValue: money(row.spent, 0), centerLabel: "this month", label: c.name })}
            <div>
                ${row.monthlyRows.filter((r) => r.total).map((r) => `
                <div class="cat-row">
                    <span class="cat-name"><span class="swatch" style="background:${r.color}"></span><span>${esc(r.name)}</span></span>
                    <span class="num"><strong>${money(r.total)}</strong> <span class="faint small">${pct(r.share, 0)}</span></span>
                </div>`).join("")}
            </div>
        </div>` : ""}
        <h3 style="margin:4px 0 4px">${esc(c.name)} transactions in ${esc(fmtMonthYear(month))} <span class="faint small">· ${plural(items.length, "item")}</span></h3>
        ${items.length ? `<div class="sheet-tx-list">${items.map((t) => `
            <button type="button" class="row" data-open-tx="${esc(t.id)}">
                <span class="row-main">
                    <span class="row-title" style="display:block">${esc(t.description)}</span>
                    <span class="row-sub" style="display:block">${esc(fmtDayNoYear(t.date))}${t.subcategoryId ? ` · ${esc(subName(t.subcategoryId))}` : ""}${t.accountId ? ` · ${esc(accountName(t.accountId))}` : ""}${t.notes ? ` · ${esc(t.notes)}` : ""}</span>
                </span>
                <span class="row-end row-amount">${money(t.amountCents)}</span>
            </button>`).join("")}</div>` : `<p class="muted small">No transactions in this category this month.</p>`}
        <h3 style="margin:22px 0 8px">Last 12 months</h3>
        ${row.historyRows.map((r) => `
        <div class="hist-row">
            <span class="muted">${esc(fmtMonthYearShort(r.month))}</span>
            <div class="bar"><span style="width:${cssPct(row.historyMax ? (r.total / row.historyMax) * 100 : 0)}%;background:${row.color}"></span></div>
            <strong>${money(r.total)}</strong>
        </div>`).join("")}
        <div class="row" style="margin-top:6px"><strong class="row-main">12-month total</strong><strong class="num">${money(row.historyTotal)}</strong></div>
        <div class="form-actions">
            <button type="button" class="btn btn-secondary" data-view-tx>View All Transactions</button>
        </div>`, (body) => {
        body.querySelector("[data-view-tx]").addEventListener("click", () => {
            import("./activity.js").then(({ setActivityFilters }) => {
                setActivityFilters({ category: c.id });
                navigate("/activity");
            });
        });
        body.querySelectorAll("[data-open-tx]").forEach((b) => b.addEventListener("click", () => {
            closeSheet();
            navigate(`/tx/${encodeURIComponent(b.dataset.openTx)}?back=${encodeURIComponent(`/?m=${month}`)}`);
        }));
    });
}

// Card side of the cash flow card, in plain sentences: what "Spent" includes
// beyond the transactions list, card debt paid off, and what that left in the bank.
function cardFlowHtml(flow) {
    const c = flow.cards;
    if (!c.payments && !c.extraSpent && !c.paidDown) return "";
    const b = (cents) => `<strong>${money(cents, 0)}</strong>`;
    const parts = [];
    if (c.interest) parts.push(`${b(c.interest)} of card interest`);
    if (c.unlogged) parts.push(`${b(c.unlogged)} of card purchases you didn’t add as spending`);
    const lines = [];
    if (parts.length) lines.push(`Spent includes ${parts.join(" and ")}.`);
    if (c.paidDown > 0) lines.push(`You also paid ${b(c.paidDown)} off older card balances.`);
    else if (c.paidDown < 0) lines.push(`Your card balances grew by ${b(-c.paidDown)}, because you charged more than you paid off.`);
    lines.push(flow.cashLeft >= 0
        ? `So about <strong class="good">${money(flow.cashLeft, 0)}</strong> stayed in your bank.`
        : `So your bank balance went down by about <strong class="bad">${money(-flow.cashLeft, 0)}</strong>.`);
    return `<div class="flow-detail">${lines.map((l) => `<p>${l}</p>`).join("")}</div>`;
}
