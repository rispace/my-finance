// Monthly notebook card on Overview: free text, one note per month.
//
// Notes save on their own shortly after you stop typing. Text that isn't
// stored yet lives in `drafts`, so redrawing the screen never loses it.

import * as store from "../store.js";
import { esc, fmtMonthLong } from "../util.js";
import { cardMonthNavHtml, toast } from "../ui.js";

const SAVE_DELAY_MS = 600;
const MAX_LENGTH = 20000;
const DRAFTS_KEY = "fd_note_drafts";
const drafts = new Map(readKeptDrafts()); // month -> text still to be saved
const timers = new Map();

// A page that closes mid-save can lose the write, so unsaved text is also kept
// in localStorage (written at once) and saved the next time Overview opens.
function readKeptDrafts() {
    try { return JSON.parse(localStorage.getItem(DRAFTS_KEY)) || []; } catch { return []; }
}
function keepDrafts() {
    try {
        if (drafts.size) localStorage.setItem(DRAFTS_KEY, JSON.stringify([...drafts]));
        else localStorage.removeItem(DRAFTS_KEY);
    } catch { /* storage full or blocked: the normal save still runs */ }
}

/** One record per month, so two devices never make two notes for a month. */
export const noteId = (month) => `note-${month}`;
const savedText = (month) => store.get("notebook", noteId(month))?.text || "";
const field = () => document.querySelector("[data-notebook]");

export function notebookCard(month, pageMonth) {
    const text = drafts.get(month) ?? savedText(month);
    return `
    <section class="card" id="notebook">
        <div class="card-head notebook-head"><h2>Notebook</h2>${cardMonthNavHtml("nm", month, pageMonth, "notes")}</div>
        <textarea class="notebook-text" data-notebook="${month}" rows="6" maxlength="${MAX_LENGTH}" aria-label="Notes for ${esc(fmtMonthLong(month))}"
            placeholder="Plan ${esc(fmtMonthLong(month))} in your own words, e.g. 500 for the car, 500 for groceries">${esc(text)}</textarea>
        <p class="faint small notebook-status" data-notebook-status role="status">${text ? "Saved" : "Saves as you type"}</p>
    </section>`;
}

function showStatus(month, text) {
    const box = document.querySelector("[data-notebook-status]");
    if (box && field()?.dataset.notebook === month) box.textContent = text;
}

async function saveDraft(month) {
    clearTimeout(timers.get(month));
    timers.delete(month);
    if (!drafts.has(month)) return;
    const text = drafts.get(month);
    try {
        if (text !== savedText(month)) {
            const id = noteId(month);
            await store.save("notebook", text.trim() ? { id, month, text } : { id, deleted: true });
        }
        if (drafts.get(month) !== text) return; // typed more meanwhile: its own save follows
        drafts.delete(month);
        keepDrafts();
        showStatus(month, "Saved");
    } catch (error) {
        console.error(error);
        showStatus(month, "Not saved");
        toast("Your note couldn’t be saved on this device. Copy it somewhere safe and try again.", "error");
    }
}

const saveAll = () => { for (const month of [...drafts.keys()]) saveDraft(month); };

export function bindNotebook(el) {
    const box = el.querySelector("[data-notebook]");
    const month = box.dataset.notebook;
    const fit = () => {
        box.style.height = "auto";
        box.style.height = `${box.scrollHeight + 2}px`;
    };
    fit();
    for (const m of drafts.keys()) if (!timers.has(m)) saveDraft(m); // left over from last time
    box.addEventListener("input", () => {
        fit();
        drafts.set(month, box.value);
        keepDrafts();
        showStatus(month, "Saving…");
        clearTimeout(timers.get(month));
        timers.set(month, setTimeout(() => saveDraft(month), SAVE_DELAY_MS));
    });
    box.addEventListener("change", () => saveDraft(month));
}

/** Is someone typing a note? Background updates then must not redraw the page. */
export const isWritingNote = () => !!document.activeElement?.matches?.("[data-notebook]");

/** A sync brought a newer copy of the note on screen: show it, unless there are unsaved edits. */
export function refreshNote() {
    const box = field();
    if (!box || drafts.has(box.dataset.notebook)) return;
    const text = savedText(box.dataset.notebook);
    if (box.value !== text) box.value = text;
}

// Closing or leaving the app right after typing still saves.
if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveAll(); });
    window.addEventListener("pagehide", saveAll);
}
