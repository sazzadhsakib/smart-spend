// Drives design/prototype/capture-flow.html headless and asserts the behaviour
// it claims. A prototype is a claim about how the product works; these are the
// claims that would be embarrassing to get wrong in front of someone.
// Run: npm run design:verify
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const page = readFileSync(join(here, "capture-flow.html"), "utf8");
const src = page.match(/<script>([\s\S]*)<\/script>/)[1];

let html = "";
const listeners = {};
const el = (id) => ({
  id,
  set innerHTML(v) { html = v; }, get innerHTML() { return html; },
  addEventListener: (ev, fn) => { listeners[id + ":" + ev] = fn; },
  setAttribute() {}, getAttribute: () => "false", textContent: "",
  value: ({ bud: "30000", amt: "1640", catname: "Chā & snacks" })[id] ?? "",
  querySelector: () => null, closest: () => null,
});
globalThis.document = { getElementById: el };
globalThis.window = globalThis;

const timers = [];
globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
globalThis.clearTimeout = () => {};
const drain = (max = 9e9) => {
  for (let n = 0; n < 400; n++) {
    const i = timers.findIndex((t) => t.ms <= max);
    if (i < 0) return;
    timers.splice(i, 1)[0].fn();
  }
};

new Function(src)();

const fire = (attrs) => {
  const node = {
    getAttribute: (k) => attrs[k] ?? null,
    hasAttribute: (k) => k in attrs,
    querySelector: () => null,
  };
  listeners["screen:click"]({ target: { closest: () => node }, stopPropagation() {} });
};

const has = (s) => html.includes(s);
const fails = [];
const check = (name, cond, extra = "") => { console.log(`  ${cond ? "ok  " : "FAIL"}  ${name}${cond ? "" : "  " + extra}`); if (!cond) fails.push(name); };

console.log("=== initial ledger ===");
check("header shows the reconciled total 12,847", has("12,847"), html.match(/class="total n">[^<]*/)?.[0]);
check("trend renders 31 day slots", (html.match(/class="tday/g) || []).length === 31);
check("flag count present", has("1 to check"));

console.log("\n=== capture must not obscure the money column ===");
check("capture control is in the nav bar", has('class="nav__cap"'));
check("no floating button over the list", !has('class="fab"'));
check("settings reachable from the header", has('data-act="open-settings"'));

console.log("\n=== tabs ===");
fire({ "data-tab": "budget" });
check("budget renders", has("By category") && has("of "));
check("budget bar has an unconfirmed segment", has('class="u"'));
check("unconfirmed note names the rule", has("doesn't trigger the alert"));
fire({ "data-act": "open-settings" });
check("settings renders", has("App lock") && has("Delete my account"));
check("retention values shown", has("7 days") && has("180 days"));

console.log("\n=== settings interactions ===");
fire({ "data-act": "lock" });
check("app lock toggles", has('aria-checked="false"'));
fire({ "data-sheet": "audio-keep" });
check("retention sheet opens", has("Keep recordings for"));
fire({ "data-act": "set-audio", "data-val": "30 days" });
check("retention value changed", has("30 days") && !has("7 days"));
fire({ "data-sheet": "export" });
check("export sheet opens", has("Export your spends"));
fire({ "data-act": "do-export" });
drain();
check("export closes to a toast", !has("Export your spends"));

console.log("\n=== camera path ===");
fire({ "data-tab": "ledger" });
fire({ "data-act": "open-capture" });
check("capture opens armed in voice mode", has('class="mic"') && has("Say what you spent"));
fire({ "data-act": "mode-photo" });
check("photo mode shows viewfinder + shutter", has('class="shutter"') && has('class="crop"'));
check("library pick present (CAP-3)", has("Pick from your photos"));
fire({ "data-act": "shutter" });
check("shot state offers use/retake", has("Use this") && has("Take another"));
fire({ "data-act": "use-shot" });
check("saved confirmation", has("Saved"));
drain(1000);
check("returns to the tab it came from", has('class="total n"'));
drain();
check("photo row resolved with evidence", has("Shwapno"));

console.log("\n=== confirm + budget coupling ===");
const before = html.match(/class="u" style="width:([\d.]+)%/);
fire({ "data-tab": "budget" });
const uBefore = html.match(/class="u" style="width:([\d.]+)%/)?.[1];
fire({ "data-tab": "ledger" });
const okId = html.match(/data-ok="(\d+)"/)?.[1];
check("a confirmable row exists", !!okId);
fire({ "data-ok": okId });
drain(200);
fire({ "data-tab": "budget" });
const uAfter = html.match(/class="u" style="width:([\d.]+)%/)?.[1];
check("confirming shrinks the hatched segment", parseFloat(uAfter) < parseFloat(uBefore), `${uBefore}% -> ${uAfter}%`);

console.log("\n=== transfer must not count as spending (PAR-8) ===");
fire({ "data-tab": "ledger" });
for (let i = 0; i < 2; i++) { fire({ "data-act": "open-capture" }); fire({ "data-act": "mode-photo" }); fire({ "data-act": "shutter" }); fire({ "data-act": "use-shot" }); drain(); }
check("bKash send-money arrived", has("bKash — send money"));
check("fee child row created", has("txn--child") && has("bKash charge"));
const totalTxt = html.match(/class="total n">.*?<\/div>/s)?.[0].replace(/<[^>]+>/g, "");
console.log("     header total after a 2,000 transfer + 37 fee:", totalTxt);
check("transfer principal excluded from the total", !/2,?000/.test(totalTxt || ""), totalTxt);

console.log("\n=== inline edit (SCR-10 / REV-3) ===");
fire({ "data-tab": "ledger" });
const rowId = html.match(/data-row="(\d+)"/)?.[1];
fire({ "data-row": rowId });
check("detail sheet opens", has("What we heard") || has("What we read"));
check("amount is editable", has('data-sheet="edit-amount"'));
check("category is editable", has('data-sheet="pick-cat"'));
fire({ "data-sheet": "edit-amount", "data-sheet-id": rowId });
check("amount sheet keeps the evidence visible", has("How much was it?") && has("We read"));
fire({ "data-act": "save-amount" });
check("edit is marked user-owned (SYN-3)", has("We won't overwrite it"), html.match(/editnote">[^<]*/)?.[0]);

console.log("\n=== categories (CFG-5) ===");
fire({ "data-sheet": "pick-cat", "data-sheet-id": rowId });
check("picker lists the user's own categories", has("Chā &amp; snacks") || has("Chā & snacks"));
check("New category is in the picker", has("New category"));
fire({ "data-act": "set-cat", "data-val": "mar-jonno", "data-row": rowId });
check("picking a category applies it", has("Ma'r jonno"));
check("correction memory is stated out loud (REV-7)", has("Next time we see"));
fire({ "data-sheet": "pick-cat", "data-sheet-id": rowId });
fire({ "data-act": "new-cat", "data-val": rowId });
check("new-category sheet offers 8 hues", (html.match(/class="swatch"/g) || []).length === 8);
check("it says colours may be reused", has("can share a colour"));
fire({ "data-act": "draft-hue", "data-val": "green" });
fire({ "data-act": "save-cat" });
drain();
check("new category created and applied to the row", has("Chā &amp; snacks") || has("Chā & snacks"));
fire({ "data-act": "open-settings" });
fire({ "data-act": "open-categories" });
check("category manager reachable from settings", has("Yours") && has("From SmartSpend"));
check("manager states nothing is deleted", has("only archived or merged"));

console.log("\n=== delete account ===");
fire({ "data-act": "open-settings" });
fire({ "data-act": "open-settings" });
fire({ "data-sheet": "delete" });
check("delete confirm warns there is no undo", has("can't be undone"));
fire({ "data-act": "do-delete" });
check("ledger is empty afterwards", has("Nothing here yet"));

console.log(fails.length ? `\ndesign:verify FAIL — ${fails.length} broken claim(s)` : "\ndesign:verify OK — prototype behaves as designed");
process.exit(fails.length ? 1 : 0);
