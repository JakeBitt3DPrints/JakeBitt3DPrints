/// <reference path="../pb_data/types.d.ts" />
// JakeBitt3DPrints – shared code for receipts, giveaway claims, gift cards and emails.
// Loaded with require() from the jb_*.pb.js files. PocketBase v0.23 or newer.
// This file is NOT auto-loaded by PocketBase (it doesn't end in .pb.js).

var VERSION = "2026.11.27-4";

// ───────────────────────── config ─────────────────────────
// Every value can be overridden with a PocketBase environment variable, or (easier on
// TrueNAS) in pb_hooks/jb_secrets.json, which the installer writes for you.
var _secrets = null;
function secrets() {
  if (_secrets) return _secrets;
  _secrets = {};
  try {
    var raw = toString($os.readFile(__hooks + "/jb_secrets.json"));
    var s = JSON.parse(raw);
    if (s && typeof s === "object") _secrets = s;
  } catch (err) {}
  return _secrets;
}
// Settings saved from the admin dashboard (superuser-only "jb_settings" collection).
function dbSetting(name) {
  try { var r = $app.findFirstRecordByFilter("jb_settings", "key = {:k}", { k: name }); return r.getString("value") || ""; }
  catch (err) { return ""; }
}
function envSource(name) {
  try { if ($os.getenv(name)) return "env"; } catch (err) {}
  if (secrets()[name] != null && String(secrets()[name])) return "file";
  if (dbSetting(name)) return "server";
  return "";
}
function env(name, fallback) {
  var v = "";
  try { v = $os.getenv(name) || ""; } catch (err) {}
  if (!v) { var s = secrets(); if (s[name] != null) v = String(s[name]); }
  if (!v) v = dbSetting(name);
  return v || (fallback == null ? "" : fallback);
}
function saveSetting(app, name, value) {
  var rec = null;
  try { rec = app.findFirstRecordByFilter("jb_settings", "key = {:k}", { k: name }); } catch (err) {}
  if (!value) { if (rec) app.delete(rec); return; }
  if (!rec) { rec = new Record(app.findCollectionByNameOrId("jb_settings")); rec.set("key", name); }
  rec.set("value", value);
  app.save(rec);
}

var CFG = {
  SITE_URL: function () { return env("SITE_URL", "https://jakebitt3dprints.com").replace(/\/+$/, ""); },
  RULES_URL: function () { return CFG.SITE_URL() + "/giveaway-rules"; },
  LOGO_URL: "https://jakebitt3dprints.com/jbprintslogotransparentsmall.png",
  FROM: function () { return env("RECEIPT_FROM", "JakeBitt3DPrints <receipts@receipts.jakebitt3dprints.com>"); },
  REPLY_TO: function () { return env("RECEIPT_REPLY_TO", ""); },
  RESEND_KEY: function () { return env("RESEND_API_KEY", ""); },
  TOKEN_ALPHABET: "abcdefghjkmnpqrstuvwxyz23456789",
  C: {
    sales: "sales", customers: "customers", products: "products",
    giveaways: "giveaways", codes: "giveaway_codes", entries: "giveaway_entries",
    winners: "giveaway_winners", vouchers: "vouchers"
  }
};

// ───────────────────────── small helpers ─────────────────────────
function str(v) { return v == null ? "" : String(v); }
function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
function round2(n) { return Math.round(num(n) * 100) / 100; }
function money(n) {
  n = round2(n);
  var neg = n < 0; n = Math.abs(n);
  var s = n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "−$" : "$") + s;
}
function esc(s) {
  return str(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function nowIso() { return new Date().toISOString(); }
function isoPlus(seconds) { return new Date(Date.now() + seconds * 1000).toISOString(); }
// PocketBase date strings look like "2026-11-27 03:52:00.000Z"
function parseDate(v) {
  var s = str(v).trim();
  if (!s) return null;
  var d = new Date(s.replace(" ", "T"));
  return isNaN(d.getTime()) ? null : d;
}
function lowerEmail(v) { return str(v).trim().toLowerCase(); }
function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(str(v).trim()) && str(v).length <= 200; }
function phoneDigits(v) {
  var d = str(v).replace(/\D/g, "");
  if (d.length === 11 && d.charAt(0) === "1") d = d.substring(1);
  return d;
}
function firstName(name) { return str(name).trim().split(/\s+/)[0] || ""; }
function publicName(name) {
  var p = str(name).trim().split(/\s+/);
  if (!p[0]) return "";
  return p.length > 1 ? p[0] + " " + p[p.length - 1].charAt(0).toUpperCase() + "." : p[0];
}
function uuidv4() {
  var h = $security.randomStringWithAlphabet(32, "0123456789abcdef");
  var variant = "89ab".charAt(Math.floor(Math.random() * 4));
  return h.substr(0, 8) + "-" + h.substr(8, 4) + "-4" + h.substr(13, 3) + "-" + variant + h.substr(17, 3) + "-" + h.substr(20, 12);
}
function cleanText(v, max, keepLines) {
  var t = str(v).replace(/\r\n?/g, "\n");
  t = keepLines ? t.replace(/[\u0000-\u0009\u000b-\u001f]/g, " ") : t.replace(/[\u0000-\u001f]/g, " ");
  return t.trim().substring(0, max || 200);
}
function thanksWith(thanks, first) {
  thanks = str(thanks) || "Thank you!";
  return first ? thanks.replace(/[\s!.]+$/, "") + ", " + first + "!" : thanks;
}

// Read a field that might not exist / might be JSON / might be a JSON string.
function getStr(rec, name) {
  try { var v = rec.get(name); if (v == null) return ""; } catch (err) { return ""; }
  try { return rec.getString(name) || ""; } catch (err) { return ""; }
}
function getNum(rec, name) { try { return num(rec.get(name)); } catch (err) { return 0; } }
function getBool(rec, name) { try { return !!rec.getBool(name); } catch (err) { return false; } }
function getJSON(rec, name, fallback) {
  var s = getStr(rec, name);
  if (!s) return fallback;
  try { var v = JSON.parse(s); return v == null ? fallback : v; } catch (err) { return fallback; }
}
function firstOf(rec, names) {
  for (var i = 0; i < names.length; i++) { var v = getStr(rec, names[i]); if (v) return v; }
  return "";
}
function hasField(app, collName, field) {
  try { return !!app.findCollectionByNameOrId(collName).fields.getByName(field); } catch (err) { return false; }
}
function fieldType(app, collName, field) {
  try { var f = app.findCollectionByNameOrId(collName).fields.getByName(field); return f ? f.type() : ""; } catch (err) { return ""; }
}
function setIfField(app, rec, collName, field, value) {
  if (hasField(app, collName, field)) rec.set(field, value);
}
function findOne(app, coll, filter, params) {
  try { return app.findFirstRecordByFilter(coll, filter, params || {}); } catch (err) { return null; }
}
function findMany(app, coll, filter, sort, limit, params) {
  try { return app.findRecordsByFilter(coll, filter, sort || "", limit || 0, 0, params || {}); } catch (err) { return []; }
}
function findById(app, coll, id) {
  if (!id) return null;
  try { return app.findRecordById(coll, id); } catch (err) { return null; }
}

// ───────────────────────── request helpers ─────────────────────────
function clientIP(e) {
  var h = "";
  try { h = e.request.header.get("CF-Connecting-IP") || e.request.header.get("X-Real-IP") || ""; } catch (err) {}
  if (!h) { try { h = e.realIP(); } catch (err) {} }
  return str(h).split(",")[0].trim() || "unknown";
}
function body(e) {
  try { var b = e.requestInfo().body; return b && typeof b === "object" ? b : {}; } catch (err) { return {}; }
}
function query(e, name) { try { return str(e.request.url.query().get(name)); } catch (err) { return ""; } }
function isSuperuser(e) {
  try { if (e.hasSuperuserAuth()) return true; } catch (err) {}
  try { return !!(e.auth && e.auth.isSuperuser && e.auth.isSuperuser()); } catch (err) { return false; }
}
function fail(e, status, code, extra) {
  var out = { status: status, message: code, code: code, data: {} };
  if (extra) for (var k in extra) out[k] = extra[k];
  return e.json(status, out);
}
function noStore(e) {
  try { e.response.header().set("Cache-Control", "no-store"); } catch (err) {}
}

// Rate limit kept in PocketBase's shared in-memory store: "count|resetMs".
function rateLimit(key, max, windowSec) {
  var store = $app.store();
  var k = "jbrl:" + key;
  var now = Date.now();
  var count = 0, reset = now + windowSec * 1000;
  var v = store.get(k);
  if (v) {
    var p = str(v).split("|");
    if (num(p[1]) > now) { count = num(p[0]); reset = num(p[1]); }
  }
  count++;
  store.set(k, count + "|" + reset);
  return count <= max;
}
// Anti-guessing: an IP that asks for 20 receipt codes that don't exist within an hour is blocked for the hour.
function countMiss(ip) { rateLimit("miss:" + ip, 1000000, 3600); }
function underMissLimit(ip) {
  var v = $app.store().get("jbrl:miss:" + ip);
  if (!v) return true;
  var p = str(v).split("|");
  return num(p[1]) < Date.now() || num(p[0]) < 20;
}
function pruneRateLimits() {
  var store = $app.store();
  var all = store.getAll();
  var now = Date.now();
  for (var k in all) {
    if (k.indexOf("jbrl:") !== 0) continue;
    var p = str(all[k]).split("|");
    if (num(p[1]) < now) store.remove(k);
  }
}

// ───────────────────────── text / numbers ─────────────────────────
var ET_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var ET_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
// US Eastern time without Intl (goja has none). DST: 2nd Sun of March 2am → 1st Sun of Nov 2am.
function etDate(d) {
  var y = d.getUTCFullYear();
  function nthSunday(month, n) {
    var first = new Date(Date.UTC(y, month, 1));
    var day = 1 + ((7 - first.getUTCDay()) % 7) + (n - 1) * 7;
    return day;
  }
  var dstStart = Date.UTC(y, 2, nthSunday(2, 2), 7);  // 2am EST = 07:00 UTC
  var dstEnd = Date.UTC(y, 10, nthSunday(10, 1), 6);  // 2am EDT = 06:00 UTC
  var t = d.getTime();
  var offset = (t >= dstStart && t < dstEnd) ? -4 : -5;
  return new Date(t + offset * 3600 * 1000); // read with getUTC*
}
function fmtDay(v) {
  var d = v instanceof Date ? v : parseDate(v);
  if (!d) return "";
  var e = etDate(d);
  return ET_DAYS[e.getUTCDay()] + ", " + ET_MONTHS[e.getUTCMonth()] + " " + e.getUTCDate();
}
function fmtDateTime(v) {
  var d = v instanceof Date ? v : parseDate(v);
  if (!d) return "";
  var e = etDate(d);
  var h = e.getUTCHours(), m = e.getUTCMinutes();
  var ap = h >= 12 ? "PM" : "AM"; h = h % 12; if (h === 0) h = 12;
  return ET_MONTHS[e.getUTCMonth()] + " " + e.getUTCDate() + ", " + e.getUTCFullYear() + " · " + h + ":" + (m < 10 ? "0" : "") + m + " " + ap;
}
function pad4(n) { var s = String(n); while (s.length < 4) s = "0" + s; return "#" + s; }
function numbersText(nums) {
  nums = (nums || []).map(num).filter(function (n) { return n > 0; }).sort(function (a, b) { return a - b; });
  if (!nums.length) return "";
  var parts = [], start = nums[0], prev = nums[0];
  for (var i = 1; i <= nums.length; i++) {
    var n = nums[i];
    if (n === prev + 1) { prev = n; continue; }
    parts.push(start === prev ? pad4(start) : pad4(start) + "–" + pad4(prev));
    start = prev = n;
  }
  return parts.join(", ");
}
function entriesWord(n) { return num(n) === 1 ? "entry" : "entries"; }

var DEFAULT_TEXTS = {
  web_headline: "{title}",
  web_intro: "Win {prize}! Every purchase at our events comes with entries. The drawing is {draw}.",
  web_button: "Claim my {entries_word}",
  web_thanks: "You're in! Good luck in the {title}!",
  web_claim: "Claim my {entries_word}",
  web_receipt_thanks: "Thank you!",
  receipt_headline: "You earned giveaway entries!",
  receipt_entries: "Includes {entries} {entries_word} in the {title}",
  receipt_fine_print: "18+. Ends {ends}. See the official rules: {rules}"
};
function fillText(tpl, vars) {
  return str(tpl).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? String(vars[k]) : m; });
}

// ───────────────────────── giveaways ─────────────────────────
function giveawayInfo(app, g) {
  var rules = getJSON(g, "entry_rules", {}) || {};
  if (typeof rules !== "object") rules = {};
  var texts = rules.texts && typeof rules.texts === "object" ? rules.texts : {};
  var prizes = getJSON(g, "prizes", []);
  if (!Array.isArray(prizes)) prizes = [];
  prizes = prizes.map(function (p, i) {
    if (typeof p === "string") return { name: p, rank: i + 1, quantity: 1 };
    var q = Math.floor(num(p && (p.quantity || p.qty || p.count || p.winners)));
    return { name: str(p && (p.name || p.title || p.prize)).trim(), rank: num(p && (p.rank || p.prize_rank)) || i + 1, value: num(p && p.value) || 0, quantity: q > 0 ? Math.min(q, 999) : 1 };
  }).filter(function (p) { return p.name; });
  // Same prize listed several times in a row (e.g. five "$10 gift card") → one prize with quantity 5.
  prizes = prizes.reduce(function (out, p) {
    var last = out[out.length - 1];
    if (last && last.name.toLowerCase() === p.name.toLowerCase()) last.quantity += p.quantity;
    else out.push(p);
    return out;
  }, []);
  var prize = firstOf(g, ["prize", "prize_name", "grand_prize"]) || (prizes[0] ? prizes[0].name : "");
  var starts = parseDate(firstOf(g, ["starts_at", "start_at", "starts", "start_date", "start"]));
  var ends = parseDate(firstOf(g, ["ends_at", "end_at", "ends", "end_date", "end"]));
  var draw = parseDate(firstOf(g, ["draw_at", "draw_date", "drawing_at", "draws_at"])) || ends;
  var status = getStr(g, "status").toLowerCase();
  var hasActive = hasField(app, CFG.C.giveaways, "active") || hasField(app, CFG.C.giveaways, "is_active");
  var active = hasActive ? (getBool(g, "active") || getBool(g, "is_active")) : true;
  var drawn = status === "drawn" || status === "complete" || status === "completed" || hasWinners(app, g.id);
  var now = new Date();
  var closedStatus = ["draft", "closed", "drawn", "ended", "cancelled", "canceled", "archived", "complete", "completed", "paused"].indexOf(status) >= 0;
  var open = !drawn && active && !closedStatus && (!starts || now >= starts) && (!ends || now <= ends);
  var state = drawn ? "drawn" : open ? "open" : (starts && now < starts && !closedStatus && active) ? "upcoming" : (status === "draft" ? "draft" : "closed");
  var slug = getStr(g, "slug") || g.id;
  var vars = {
    title: getStr(g, "title") || getStr(g, "name") || "Giveaway",
    prize: prize || "a prize",
    ends: ends ? fmtDay(ends) : "",
    draw: draw ? fmtDay(draw) : "",
    rules: CFG.RULES_URL() + (slug ? "?g=" + encodeURIComponent(slug) : "")
  };
  var allTexts = {};
  for (var k in DEFAULT_TEXTS) allTexts[k] = DEFAULT_TEXTS[k];
  for (var t in texts) if (texts[t] != null && str(texts[t]).trim() !== "") allTexts[t] = str(texts[t]);
  return {
    id: g.id, slug: slug, title: vars.title, prize: vars.prize, prizes: prizes,
    description: getStr(g, "description"),
    starts_at: starts ? starts.toISOString() : "", ends_at: ends ? ends.toISOString() : "",
    draw_at: draw ? draw.toISOString() : "",
    state: state, open: open, drawn: drawn,
    vars: vars, texts: allTexts, rules_md: firstOf(g, ["rules", "rules_md", "rules_markdown", "rules_text"])
  };
}
function renderTexts(info, entries, numbers) {
  var vars = {};
  for (var k in info.vars) vars[k] = info.vars[k];
  if (entries != null) { vars.entries = entries; vars.entries_word = entriesWord(entries); }
  else { vars.entries = ""; vars.entries_word = "entries"; }
  vars.numbers = numbersText(numbers || []);
  var out = {};
  for (var t in info.texts) out[t] = fillText(info.texts[t], vars);
  return out;
}
function hasWinners(app, giveawayId) {
  if (!giveawayId || !hasField(app, CFG.C.winners, "giveaway")) return false;
  var w = findOne(app, CFG.C.winners, "giveaway = {:g}", { g: giveawayId });
  return !!w;
}
function findGiveaway(app, slugOrId) {
  var s = str(slugOrId).trim();
  if (!s) return null;
  var g = null;
  if (hasField(app, CFG.C.giveaways, "slug")) g = findOne(app, CFG.C.giveaways, "slug = {:s}", { s: s });
  if (!g && /^[a-z0-9]{15}$/.test(s)) g = findById(app, CFG.C.giveaways, s);
  return g;
}
// The giveaway to show on /giveaway: open ones first (ending soonest), else the latest one.
function currentGiveaway(app) {
  var all = findMany(app, CFG.C.giveaways, "", "-created", 50);
  if (!all.length) all = findMany(app, CFG.C.giveaways, "", "", 50);
  var best = null, bestInfo = null;
  for (var i = 0; i < all.length; i++) {
    var info = giveawayInfo(app, all[i]);
    if (info.state === "draft") continue;
    if (info.open) {
      if (!bestInfo || !bestInfo.open || (info.ends_at && (!bestInfo.ends_at || info.ends_at < bestInfo.ends_at))) { best = all[i]; bestInfo = info; }
    } else if (!bestInfo) { best = all[i]; bestInfo = info; }
    else if (!bestInfo.open && info.state === "upcoming" && bestInfo.state !== "upcoming") { best = all[i]; bestInfo = info; }
  }
  return best;
}
function publicWinners(app, g) {
  if (!hasField(app, CFG.C.winners, "giveaway")) return [];
  var list = findMany(app, CFG.C.winners, "giveaway = {:g}", "prize_rank", 50, { g: g.id });
  return list.filter(function (w) { return getStr(w, "status") !== "forfeited"; }).map(function (w) {
    return { name: publicName(getStr(w, "name")), prize: getStr(w, "prize"), rank: getNum(w, "prize_rank") };
  });
}

function findCode(app, code) {
  var c = str(code).trim();
  if (!c) return null;
  var rec = null;
  if (/^[A-Za-z0-9]{15}$/.test(c)) rec = findById(app, CFG.C.codes, c) || findById(app, CFG.C.codes, c.toLowerCase());
  if (!rec && hasField(app, CFG.C.codes, "code")) rec = findOne(app, CFG.C.codes, "code = {:c}", { c: c });
  return rec;
}
function codeKey(rec) { return getStr(rec, "code") || rec.id; }
function entriesForCode(app, codeRec) {
  var keys = [codeRec.id];
  var alt = getStr(codeRec, "code"); if (alt && alt !== codeRec.id) keys.push(alt);
  var out = [];
  for (var i = 0; i < keys.length; i++) {
    out = out.concat(findMany(app, CFG.C.entries, "code = {:c}", "created", 20, { c: keys[i] }));
    if (hasField(app, CFG.C.entries, "giveaway_code")) out = out.concat(findMany(app, CFG.C.entries, "giveaway_code = {:c}", "created", 20, { c: keys[i] }));
  }
  return out;
}
function entryNumbers(rec) {
  var nums = getJSON(rec, "numbers", null);
  if (Array.isArray(nums) && nums.length) return nums.map(num).filter(function (n) { return n > 0; });
  var a = getNum(rec, "first_number"), b = getNum(rec, "last_number");
  if (a > 0) { var out = []; for (var n = a; n <= (b >= a ? b : a); n++) out.push(n); return out; }
  var one = getNum(rec, "number");
  return one > 0 ? [one] : [];
}
// Highest entry number already handed out in this giveaway (looks at every format the app understands).
function maxNumber(txApp, giveawayId) {
  var max = 0;
  var list = findMany(txApp, CFG.C.entries, "giveaway = {:g}", "", 0, { g: giveawayId });
  for (var i = 0; i < list.length; i++) {
    var nums = entryNumbers(list[i]);
    for (var j = 0; j < nums.length; j++) if (nums[j] > max) max = nums[j];
  }
  return max;
}

// Core: create one giveaway_entries record with the next N numbers. Returns {numbers, entry} or {error}.
// opts: {giveaway (record), name, email, phone, source, code (giveaway_codes record or null),
//        entries, event, note, customerId, allowClosed (bool)}
function enter(app, opts) {
  var result = null;
  app.runInTransaction(function (txApp) {
    var g = findById(txApp, CFG.C.giveaways, opts.giveaway.id);
    if (!g) { result = { status: 404, error: "giveaway_not_found" }; return; }
    var info = giveawayInfo(txApp, g);
    if (info.drawn) { result = { status: 409, error: "already_drawn" }; return; }
    if (!info.open && !opts.allowClosed) { result = { status: 409, error: info.state === "upcoming" ? "giveaway_not_started" : "giveaway_closed" }; return; }

    var count = Math.floor(num(opts.entries));
    var codeRec = null;
    if (opts.code) {
      codeRec = findById(txApp, CFG.C.codes, opts.code.id);
      if (!codeRec) { result = { status: 404, error: "code_not_found" }; return; }
      var cg = getStr(codeRec, "giveaway");
      if (cg && cg !== g.id) { result = { status: 404, error: "code_not_found" }; return; }
      var used = entriesForCode(txApp, codeRec);
      if (used.length) {
        var prev = [];
        used.forEach(function (u) { prev = prev.concat(entryNumbers(u)); });
        result = { status: 409, error: "code_used", numbers: prev, numbers_text: numbersText(prev) };
        return;
      }
      if (!count) count = Math.floor(getNum(codeRec, "entries"));
    }
    if (count < 1) count = 1;
    if (count > 500) count = 500;

    var start = maxNumber(txApp, g.id) + 1;
    var nums = [];
    for (var n = 0; n < count; n++) nums.push(start + n);

    var coll = txApp.findCollectionByNameOrId(CFG.C.entries);
    var rec = new Record(coll);
    rec.set("giveaway", g.id);
    rec.set("name", cleanText(opts.name, 120));
    rec.set("email", lowerEmail(opts.email));
    rec.set("phone", cleanText(opts.phone, 40));
    rec.set("source", opts.source || "web");
    rec.set("code", codeRec ? codeKey(codeRec) : "");
    setIfField(txApp, rec, CFG.C.entries, "event", cleanText(opts.event, 120));
    setIfField(txApp, rec, CFG.C.entries, "note", cleanText(opts.note, 500));
    setIfField(txApp, rec, CFG.C.entries, "entries", count);
    setIfField(txApp, rec, CFG.C.entries, "first_number", nums[0]);
    setIfField(txApp, rec, CFG.C.entries, "last_number", nums[nums.length - 1]);
    setIfField(txApp, rec, CFG.C.entries, "disqualified", false);
    if (opts.customerId) setIfField(txApp, rec, CFG.C.entries, "customer", opts.customerId);
    var ft = fieldType(txApp, CFG.C.entries, "numbers");
    rec.set("numbers", ft === "json" ? nums : JSON.stringify(nums));
    txApp.save(rec);
    result = { status: 200, numbers: nums, numbers_text: numbersText(nums), entry: rec, info: info };
  });
  return result;
}

// Every (not disqualified) entry the same person has in a giveaway: same customer, email or phone as `who`.
// `who` is a giveaway_entries record or {customer, email, phone}.
function personEntries(app, giveawayId, who) {
  var cust = who.get ? getStr(who, "customer") : str(who.customer);
  var email = lowerEmail(who.get ? getStr(who, "email") : who.email);
  var phone = phoneDigits(who.get ? getStr(who, "phone") : who.phone);
  var list = findMany(app, CFG.C.entries, "giveaway = {:g}", "created", 0, { g: giveawayId });
  var mine = list.filter(function (e) {
    if (getBool(e, "disqualified")) return false;
    if (cust && getStr(e, "customer") === cust) return true;
    if (email && lowerEmail(getStr(e, "email")) === email) return true;
    if (phone.length >= 10 && phoneDigits(getStr(e, "phone")) === phone) return true;
    return false;
  });
  var nums = [];
  var groups = mine.map(function (e) {
    var n = entryNumbers(e); nums = nums.concat(n);
    var created = parseDate(getStr(e, "created"));
    return { count: n.length, numbers_text: numbersText(n), date: created ? fmtDay(created) : "" };
  });
  return { count: nums.length, numbers: nums.sort(function (a, b) { return a - b; }), numbers_text: numbersText(nums), groups: groups };
}

// ───────────────────────── customers ─────────────────────────
// Find (by lowercased email, else phone digits) or create. Never matches on name alone.
function findCustomer(app, email, phone) {
  var C = CFG.C.customers;
  var e = lowerEmail(email);
  if (e && validEmail(e)) {
    var r = findOne(app, C, "email = {:e}", { e: e });
    if (r) return r;
    // older records may have mixed-case emails
    var cands = findMany(app, C, "email ~ {:e}", "", 20, { e: e });
    for (var i = 0; i < cands.length; i++) if (lowerEmail(getStr(cands[i], "email")) === e) return cands[i];
  }
  var p = phoneDigits(phone);
  if (p.length >= 7) {
    var last4 = p.substring(p.length - 4);
    var list = findMany(app, C, "phone ~ {:p}", "", 200, { p: last4 });
    for (var j = 0; j < list.length; j++) if (phoneDigits(getStr(list[j], "phone")) === p) return list[j];
  }
  return null;
}
function findOrCreateCustomer(app, name, email, phone, note) {
  try {
    var e = validEmail(email) ? lowerEmail(email) : "";
    var p = phoneDigits(phone).length >= 7 ? cleanText(phone, 40) : "";
    if (!e && !p) return null;
    var rec = findCustomer(app, e, p);
    var C = CFG.C.customers;
    if (rec) {
      var changed = false;
      if (!getStr(rec, "name") && name) { rec.set("name", cleanText(name, 120)); changed = true; }
      if (!getStr(rec, "email") && e) { rec.set("email", e); changed = true; }
      if (!getStr(rec, "phone") && p) { rec.set("phone", p); changed = true; }
      if (changed) app.save(rec);
      return rec;
    }
    var coll = app.findCollectionByNameOrId(C);
    rec = new Record(coll);
    setIfField(app, rec, C, "local_id", uuidv4());
    rec.set("name", cleanText(name, 120));
    rec.set("email", e);
    rec.set("phone", p);
    setIfField(app, rec, C, "notes", note || "Saved a receipt online");
    app.save(rec);
    return rec;
  } catch (err) {
    console.log("[jb] customer save failed: " + err);
    return null;
  }
}
function linkSaleCustomer(app, sale, customer) {
  if (!sale || !customer) return;
  try {
    if (hasField(app, CFG.C.sales, "customer") && !getStr(sale, "customer")) { sale.set("customer", customer.id); app.save(sale); }
  } catch (err) { console.log("[jb] link sale customer failed: " + err); }
}
function markClaimed(app, sale) {
  try {
    if (hasField(app, CFG.C.sales, "receipt_claimed_at") && !getStr(sale, "receipt_claimed_at")) {
      sale.set("receipt_claimed_at", nowIso());
      app.save(sale);
    }
  } catch (err) { console.log("[jb] mark claimed failed: " + err); }
}

// ───────────────────────── receipts ─────────────────────────
function normToken(t) {
  t = str(t).trim().toLowerCase();
  var re = /^[abcdefghjkmnpqrstuvwxyz23456789]{15}$/;
  return re.test(t) ? t : "";
}
function findSaleByToken(app, token) {
  token = normToken(token);
  if (!token) return null;
  return findOne(app, CFG.C.sales, "receipt_token = {:t}", { t: token });
}
function maskCode(code) {
  var c = str(code).replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (!c) return "";
  var tail = c.substring(c.length - 2);
  return "•••••-•••" + tail;
}
function normVoucherCode(c) { return str(c).replace(/[^A-Za-z0-9]/g, "").toUpperCase(); }
function prettyVoucherCode(c) { c = normVoucherCode(c); return c.length === 10 ? c.substring(0, 5) + "-" + c.substring(5) : c; }

function parseItems(sale) {
  var items = [];
  var raw = getStr(sale, "items");
  if (raw) { try { items = JSON.parse(raw); } catch (err) { items = []; } }
  if (typeof items === "string") { try { items = JSON.parse(items); } catch (err) { items = []; } }
  return Array.isArray(items) ? items : [];
}
// Turns the app's items into display lines. Never exposes raw "jb:" strings or full gift card codes.
function receiptLines(sale) {
  var items = parseItems(sale);
  var lines = [], adjustments = [], giveaway = null;
  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var name = cleanText(it.productName || it.name || "Item", 200);
    var qty = num(it.quantity != null ? it.quantity : 1) || 1;
    var unit = num(it.unitPrice != null ? it.unitPrice : it.price);
    var amount = round2(unit * qty);
    var cd = str(it.customDetails);
    if (cd.indexOf("jb:") === 0) {
      var parts = cd.split("|");
      var kind = parts[0];
      if (kind === "jb:surcharge") { adjustments.push({ kind: "fee", label: "Card fee", amount: amount }); continue; }
      if (kind === "jb:exchange") {
        adjustments.push({ kind: "exchange", label: "Exchange credit", amount: -Math.abs(amount) });
        continue;
      }
      if (kind === "jb:giftcard") { adjustments.push({ kind: "giftcard", label: "Gift card " + maskCode(parts[1]), amount: -Math.abs(amount) }); continue; }
      if (kind === "jb:voucher") { adjustments.push({ kind: "voucher", label: "Voucher used", amount: null }); continue; }
      if (kind === "jb:giftsale") {
        var gc = prettyVoucherCode(parts[1]);
        lines.push({ kind: "giftsale", name: (name && !/^item$/i.test(name)) ? name : "Gift card", details: "", qty: qty, unit: unit, amount: amount, link: gc ? "/v/" + gc : "" });
        continue;
      }
      if (kind === "jb:giveaway") { giveaway = { entries: num(parts[1]), code: str(parts[2]) }; continue; }
      // unknown jb: line – show the product name only
      lines.push({ kind: "item", name: name, details: "", qty: qty, unit: unit, amount: amount });
      continue;
    }
    lines.push({ kind: "item", name: name, details: cleanText(cd, 500, true), qty: qty, unit: unit, amount: amount });
  }
  return { lines: lines, adjustments: adjustments, giveawayLine: giveaway };
}

// Giveaway block for a sale (used by the page, the email and the claim route).
function saleGiveaway(app, sale, parsed) {
  parsed = parsed || receiptLines(sale);
  var codeId = getStr(sale, "giveaway_code") || (parsed.giveawayLine ? parsed.giveawayLine.code : "");
  if (!codeId) return null;
  if (getBool(sale, "is_refunded")) return null;
  var codeRec = findCode(app, codeId);
  if (!codeRec) return null;
  var gid = getStr(codeRec, "giveaway");
  var g = gid ? findById(app, CFG.C.giveaways, gid) : null;
  if (!g) return null;
  var info = giveawayInfo(app, g);
  var count = getNum(codeRec, "entries") || (parsed.giveawayLine ? parsed.giveawayLine.entries : 0) || 1;
  var used = entriesForCode(app, codeRec);
  var nums = [];
  used.forEach(function (u) { nums = nums.concat(entryNumbers(u)); });
  var status = used.length ? "claimed" : info.open ? "claimable" : (info.state === "upcoming" ? "upcoming" : "closed");
  var all = used.length ? personEntries(app, g.id, used[0]) : null;
  return {
    all: all, claimedBy: used.length ? firstName(getStr(used[0], "name")) : "",
    status: status, entries: count, numbers: nums, numbers_text: numbersText(nums),
    giveaway: { slug: info.slug, title: info.title, prize: info.prize, ends_at: info.ends_at, draw_at: info.draw_at, state: info.state },
    texts: renderTexts(info, count, nums),
    codeRec: codeRec, g: g, info: info
  };
}

function publicReceipt(app, sale) {
  var parsed = receiptLines(sale);
  var gw = saleGiveaway(app, sale, parsed);
  var created = parseDate(getStr(sale, "created_at")) || parseDate(getStr(sale, "created"));
  var cur = currentGiveaway(app);
  var curInfo = cur ? giveawayInfo(app, cur) : null;
  var thanks = DEFAULT_TEXTS.web_receipt_thanks;
  var src = gw ? gw.info : curInfo;
  if (src) thanks = renderTexts(src, gw ? gw.entries : null, gw ? gw.numbers : null).web_receipt_thanks || thanks;
  var out = {
    receipt_number: getStr(sale, "receipt_number"),
    created_at: created ? created.toISOString() : "",
    date_text: created ? fmtDateTime(created) : "",
    first_name: firstName(getStr(sale, "customer_name")),
    lines: parsed.lines,
    adjustments: parsed.adjustments,
    subtotal: round2(getNum(sale, "subtotal")),
    discount_amount: round2(getNum(sale, "discount_amount")),
    discount_percent: round2(getNum(sale, "discount_percent")),
    tip: round2(getNum(sale, "tip")),
    total: round2(getNum(sale, "total")),
    payment_method: getStr(sale, "payment_method"),
    is_refunded: getBool(sale, "is_refunded"),
    is_exchanged: getBool(sale, "is_exchanged"),
    saved: !!getStr(sale, "receipt_claimed_at"),
    emailed: !!getStr(sale, "receipt_emailed_at"),
    thanks: thanks,
    wallet: false,
    giveaway: null
  };
  if (gw) {
    out.giveaway = {
      status: gw.status, entries: gw.entries, numbers: gw.numbers, numbers_text: gw.numbers_text,
      slug: gw.giveaway.slug, title: gw.giveaway.title, prize: gw.giveaway.prize,
      ends_at: gw.giveaway.ends_at, draw_at: gw.giveaway.draw_at,
      headline: gw.texts.receipt_headline, line: gw.texts.receipt_entries,
      fine_print: gw.texts.receipt_fine_print, claim_button: gw.texts.web_claim, thanks: gw.texts.web_thanks,
      claimed_by: gw.claimedBy || "", all: gw.all || null
    };
  }
  return out;
}

// ───────────────────────── email ─────────────────────────
function receiptEmail(app, sale, token) {
  var r = publicReceipt(app, sale);
  var url = CFG.SITE_URL() + "/r/" + token;
  var rows = "";
  r.lines.forEach(function (l) {
    rows += '<tr><td style="padding:8px 0;border-bottom:1px solid #eee;vertical-align:top">' +
      '<div style="font-weight:600;color:#111">' + esc(l.name) + (l.qty !== 1 ? ' <span style="color:#666;font-weight:400">× ' + esc(l.qty) + '</span>' : '') + '</div>' +
      (l.details ? '<div style="color:#666;font-size:13px;white-space:pre-line">' + esc(l.details) + '</div>' : '') +
      (l.link ? '<div style="font-size:13px"><a href="' + esc(CFG.SITE_URL() + l.link) + '" style="color:#2563eb">View your gift card</a></div>' : '') +
      '</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;vertical-align:top;white-space:nowrap;color:#111">' + esc(money(l.amount)) + '</td></tr>';
  });
  function sumRow(label, value, bold) {
    return '<tr><td style="padding:4px 0;color:' + (bold ? '#111' : '#555') + ';' + (bold ? 'font-weight:700;font-size:17px' : '') + '">' + esc(label) + '</td>' +
      '<td style="padding:4px 0;text-align:right;white-space:nowrap;color:#111;' + (bold ? 'font-weight:700;font-size:17px' : '') + '">' + esc(value) + '</td></tr>';
  }
  var sums = "";
  var text = [];
  text.push("JakeBitt3DPrints receipt " + r.receipt_number);
  text.push(r.date_text);
  if (r.is_refunded) text.push("REFUNDED");
  if (r.is_exchanged) text.push("EXCHANGED");
  text.push("");
  r.lines.forEach(function (l) { text.push(l.name + (l.qty !== 1 ? " x" + l.qty : "") + "  " + money(l.amount)); if (l.details) text.push("   " + l.details); });
  text.push("");
  if (r.subtotal) { sums += sumRow("Subtotal", money(r.subtotal)); text.push("Subtotal: " + money(r.subtotal)); }
  if (r.discount_amount) {
    var dl = "Discount" + (r.discount_percent ? " (" + r.discount_percent + "%)" : "");
    sums += sumRow(dl, money(-Math.abs(r.discount_amount))); text.push(dl + ": " + money(-Math.abs(r.discount_amount)));
  }
  r.adjustments.forEach(function (a) {
    var v = a.amount == null ? "✓" : money(a.amount);
    sums += sumRow(a.label, v); text.push(a.label + ": " + v);
  });
  if (r.tip) { sums += sumRow("Tip", money(r.tip)); text.push("Tip: " + money(r.tip)); }
  sums += sumRow("Total", money(r.total), true); text.push("Total: " + money(r.total));
  if (r.payment_method) { sums += sumRow("Paid with", r.payment_method); text.push("Paid with: " + r.payment_method); }

  var gwHtml = "";
  if (r.giveaway && r.giveaway.status === "claimable") {
    gwHtml = '<div style="margin:20px 0;padding:16px;border-radius:14px;background:#ecfdf5;border:1px solid #a7f3d0">' +
      '<div style="font-weight:700;color:#065f46;font-size:16px">' + esc(r.giveaway.headline) + '</div>' +
      '<div style="color:#065f46;margin:4px 0 12px">' + esc(r.giveaway.line) + '</div>' +
      '<a href="' + esc(url) + '#claim" style="display:inline-block;background:#059669;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700">' + esc(r.giveaway.claim_button) + '</a>' +
      '<div style="color:#047857;font-size:12px;margin-top:10px">' + esc(r.giveaway.fine_print) + '</div></div>';
    text.push(""); text.push(r.giveaway.line); text.push(r.giveaway.claim_button + ": " + url + "#claim");
  } else if (r.giveaway && r.giveaway.status === "claimed") {
    var al = r.giveaway.all, more = al && al.count > (r.giveaway.numbers || []).length;
    gwHtml = '<div style="margin:20px 0;padding:14px 16px;border-radius:14px;background:#ecfdf5;color:#065f46">Giveaway entries on this receipt: <b>' + esc(r.giveaway.numbers_text) + '</b>' +
      (more ? '<br>All your entries in the ' + esc(r.giveaway.title) + ': <b>' + al.count + '</b> (' + esc(al.numbers_text) + ')' : '') + '</div>';
    text.push(""); text.push("Giveaway entries on this receipt: " + r.giveaway.numbers_text);
    if (more) text.push("All your entries in the " + r.giveaway.title + ": " + al.count + " (" + al.numbers_text + ")");
  }
  text.push(""); text.push("View or save your receipt: " + url);

  var badge = r.is_refunded ? '<div style="display:inline-block;background:#fee2e2;color:#991b1b;border-radius:999px;padding:4px 12px;font-weight:700;font-size:13px;margin-top:8px">Refunded</div>' :
    r.is_exchanged ? '<div style="display:inline-block;background:#fef3c7;color:#92400e;border-radius:999px;padding:4px 12px;font-weight:700;font-size:13px;margin-top:8px">Exchanged</div>' : '';
  var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"></head>' +
    '<body style="margin:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#111">' +
    '<div style="max-width:520px;margin:0 auto;padding:24px 14px">' +
    '<div style="background:#fff;border-radius:20px;padding:26px 22px;box-shadow:0 10px 25px rgba(15,23,42,.08)">' +
    '<div style="text-align:center"><img src="' + CFG.LOGO_URL + '" alt="JakeBitt3DPrints" width="96" style="width:96px;height:auto"></div>' +
    '<h1 style="text-align:center;font-family:Georgia,serif;font-weight:400;font-size:28px;margin:10px 0 4px">' + esc(thanksWith(r.thanks, r.first_name)) + '</h1>' +
    '<p style="text-align:center;color:#555;margin:0">' + esc(r.date_text) + '<br>Receipt ' + esc(r.receipt_number) + '</p>' +
    '<div style="text-align:center">' + badge + '</div>' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:18px;border-collapse:collapse;font-size:15px">' + rows + '</table>' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:10px;border-collapse:collapse;font-size:15px">' + sums + '</table>' +
    gwHtml +
    '<div style="text-align:center;margin-top:22px"><a href="' + esc(url) + '" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:14px 24px;border-radius:12px;font-weight:700;font-size:16px">View or save your receipt</a></div>' +
    '</div>' +
    '<p style="text-align:center;color:#888;font-size:12px;margin-top:16px">JakeBitt3DPrints · <a href="' + esc(CFG.SITE_URL()) + '" style="color:#888">jakebitt3dprints.com</a></p>' +
    '</div></body></html>';
  return { html: html, text: text.join("\n"), subject: "Your JakeBitt3DPrints receipt" + (r.receipt_number ? " (" + r.receipt_number + ")" : "") };
}
function sendResend(to, msg) {
  var key = CFG.RESEND_KEY();
  if (!key) return { ok: false, status: 404, error: "email_not_configured" };
  var payload = { from: CFG.FROM(), to: [to], subject: msg.subject, html: msg.html, text: msg.text };
  var rt = CFG.REPLY_TO(); if (rt) payload.reply_to = rt;
  try {
    var res = $http.send({
      url: env("RESEND_API_URL", "https://api.resend.com/emails"), method: "POST", timeout: 20,
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (res.statusCode >= 200 && res.statusCode < 300) return { ok: true, id: res.json && res.json.id };
    var m = "";
    try { m = res.json && (res.json.message || res.json.error); } catch (err) {}
    console.log("[jb] Resend error " + res.statusCode + ": " + m);
    return { ok: false, status: 502, error: "email_failed", detail: str(m) };
  } catch (err) {
    console.log("[jb] Resend request failed: " + err);
    return { ok: false, status: 502, error: "email_failed" };
  }
}

function emailReceipt(app, sale, email) {
  var token = getStr(sale, "receipt_token");
  var sent = sendResend(email, receiptEmail(app, sale, token));
  if (sent.ok) {
    try { if (hasField(app, CFG.C.sales, "receipt_emailed_at")) { sale.set("receipt_emailed_at", nowIso()); app.save(sale); } }
    catch (err) { console.log("[jb] mark emailed failed: " + err); }
  }
  return sent;
}

// ───────────────────────── vouchers ─────────────────────────
function findVoucher(app, code) {
  var c = normVoucherCode(code);
  if (c.length < 6 || c.length > 20) return null;
  var r = findOne(app, CFG.C.vouchers, "code = {:a} || code = {:b}", { a: prettyVoucherCode(c), b: c });
  if (r) return r;
  // codes saved in another case or spacing
  var list = findMany(app, CFG.C.vouchers, "code ~ {:t}", "", 50, { t: c.substring(c.length - 4) });
  for (var i = 0; i < list.length; i++) if (normVoucherCode(getStr(list[i], "code")) === c) return list[i];
  return null;
}
function publicVoucher(rec) {
  var kind = getStr(rec, "kind") || "voucher";
  var isGift = /gift/i.test(kind);
  var expires = parseDate(getStr(rec, "expires_at"));
  var status = getStr(rec, "status").toLowerCase();
  var balance = round2(getNum(rec, "balance"));
  var computed = status || "active";
  if (expires && expires < new Date() && computed !== "used" && computed !== "void") computed = "expired";
  if (isGift && balance <= 0 && computed === "active" && getStr(rec, "balance") !== "") computed = "used";
  return {
    kind: isGift ? "gift_card" : "voucher",
    title: getStr(rec, "title"),
    amount: round2(getNum(rec, "amount")),
    percent: round2(getNum(rec, "percent")),
    balance: balance,
    min_spend: round2(getNum(rec, "min_spend")),
    expires_at: expires ? expires.toISOString() : "",
    status: computed
  };
}

// ───────────────────────── schema setup ─────────────────────────
// Adds missing collections/fields only. Never changes or removes anything that exists.
function ensureSchema(app) {
  var log = [];
  function coll(name) { try { return app.findCollectionByNameOrId(name); } catch (err) { return null; } }
  function addFields(c, defs) {
    var changed = false;
    defs.forEach(function (d) {
      if (c.fields.getByName(d.name)) return;
      var f;
      if (d.type === "text") f = new TextField({ name: d.name, max: d.max || 0 });
      else if (d.type === "number") f = new NumberField({ name: d.name });
      else if (d.type === "bool") f = new BoolField({ name: d.name });
      else if (d.type === "date") f = new DateField({ name: d.name });
      else if (d.type === "json") f = new JSONField({ name: d.name, maxSize: 2000000 });
      else if (d.type === "editor") f = new EditorField({ name: d.name, maxSize: 2000000 });
      else if (d.type === "relation") {
        var target = coll(d.to);
        if (!target) { log.push("skip " + c.name + "." + d.name + " (no " + d.to + ")"); return; }
        f = new RelationField({ name: d.name, collectionId: target.id, maxSelect: 1, cascadeDelete: false });
      } else if (d.type === "autodate") f = new AutodateField({ name: d.name, onCreate: true, onUpdate: !!d.onUpdate });
      if (f) { c.fields.add(f); changed = true; log.push("added " + c.name + "." + d.name); }
    });
    return changed;
  }
  function ensure(name, defs) {
    var c = coll(name);
    var created = false;
    if (!c) {
      c = new Collection({ type: "base", name: name, listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null });
      created = true;
    }
    var changed = addFields(c, defs);
    if (created) { addFields(c, [{ name: "created", type: "autodate" }, { name: "updated", type: "autodate", onUpdate: true }]); }
    if (created || changed) {
      try { app.save(c); if (created) log.push("created collection " + name); }
      catch (err) { log.push("FAILED saving " + name + ": " + err); console.log("[jb] schema: failed saving " + name + ": " + err); }
    }
    return coll(name);
  }

  ensure("customers", [
    { name: "local_id", type: "text" }, { name: "name", type: "text" }, { name: "email", type: "text" },
    { name: "phone", type: "text" }, { name: "notes", type: "text" }
  ]);
  ensure("giveaways", [
    { name: "title", type: "text" }, { name: "slug", type: "text" }, { name: "status", type: "text" },
    { name: "description", type: "text" }, { name: "prize", type: "text" }, { name: "prizes", type: "json" },
    { name: "starts_at", type: "date" }, { name: "ends_at", type: "date" }, { name: "draw_at", type: "date" },
    { name: "rules", type: "text", max: 100000 }, { name: "entry_rules", type: "json" }
  ]);
  ensure("giveaway_codes", [
    { name: "entries", type: "number" }, { name: "channel", type: "text" }, { name: "giveaway", type: "relation", to: "giveaways" },
    { name: "batch", type: "text" }, { name: "sale_ref", type: "text" }, { name: "issued_at", type: "date" },
    { name: "issued_event", type: "text" }, { name: "issued_note", type: "text" }
  ]);
  ensure("giveaway_entries", [
    { name: "giveaway", type: "relation", to: "giveaways" }, { name: "name", type: "text" }, { name: "email", type: "text" },
    { name: "phone", type: "text" }, { name: "source", type: "text" }, { name: "code", type: "text" },
    { name: "event", type: "text" }, { name: "numbers", type: "json" }, { name: "entries", type: "number" },
    { name: "disqualified", type: "bool" }, { name: "note", type: "text" }, { name: "customer", type: "relation", to: "customers" }
  ]);
  ensure("giveaway_winners", [
    { name: "giveaway", type: "relation", to: "giveaways" }, { name: "entry", type: "relation", to: "giveaway_entries" },
    { name: "prize", type: "text" }, { name: "prize_rank", type: "number" }, { name: "name", type: "text" },
    { name: "email", type: "text" }, { name: "phone", type: "text" }, { name: "status", type: "text" },
    { name: "drawn_at", type: "date" }, { name: "contacted_at", type: "date" }, { name: "claimed_at", type: "date" },
    { name: "notes", type: "text" }
  ]);
  ensure("vouchers", [
    { name: "code", type: "text" }, { name: "kind", type: "text" }, { name: "title", type: "text" },
    { name: "amount", type: "number" }, { name: "percent", type: "number" }, { name: "balance", type: "number" },
    { name: "min_spend", type: "number" }, { name: "expires_at", type: "date" }, { name: "status", type: "text" },
    { name: "issued_to", type: "text" }, { name: "note", type: "text" }, { name: "last_receipt", type: "text" }
  ]);
  var settings = ensure("jb_settings", [{ name: "key", type: "text" }, { name: "value", type: "text", max: 5000 }]);
  if (settings && (settings.indexes || []).join(" ").indexOf("idx_jb_settings_key") < 0) {
    try { settings.addIndex("idx_jb_settings_key", true, "key", ""); app.save(settings); } catch (err) { log.push("settings index: " + err); }
  }
  var sales = coll("sales");
  if (sales) {
    var ch = addFields(sales, [
      { name: "receipt_emailed_at", type: "date" },
      { name: "receipt_token", type: "text" }, { name: "receipt_on_table_until", type: "date" },
      { name: "giveaway_code", type: "relation", to: "giveaway_codes" }, { name: "customer", type: "relation", to: "customers" },
      { name: "receipt_claimed_at", type: "date" }
    ]);
    var idx = (sales.indexes || []).join(" ");
    if (idx.indexOf("receipt_token") < 0) {
      try { sales.addIndex("idx_sales_receipt_token", true, "receipt_token", "receipt_token != ''"); ch = true; log.push("added unique index sales.receipt_token"); }
      catch (err) { log.push("index add failed: " + err); }
    }
    if (ch) {
      try { app.save(sales); }
      catch (err) {
        // most likely duplicate tokens – save the fields without the index
        log.push("FAILED saving sales (" + err + "), retrying without the unique index");
        try {
          sales = coll("sales");
          addFields(sales, [
            { name: "receipt_token", type: "text" }, { name: "receipt_on_table_until", type: "date" },
            { name: "giveaway_code", type: "relation", to: "giveaway_codes" }, { name: "customer", type: "relation", to: "customers" },
            { name: "receipt_claimed_at", type: "date" }
          ]);
          app.save(sales);
        } catch (err2) { log.push("FAILED saving sales: " + err2); }
      }
    }
  } else log.push("no 'sales' collection yet – skipped");
  var products = coll("products");
  if (products && addFields(products, [{ name: "giveaway_entries", type: "number" }])) {
    try { app.save(products); } catch (err) { log.push("FAILED saving products: " + err); }
  }
  // Warn (don't change) if private collections are publicly readable.
  ["sales", "customers", "giveaway_entries", "giveaway_codes", "giveaway_winners", "vouchers"].forEach(function (n) {
    var c = coll(n);
    if (c && (c.listRule != null || c.viewRule != null)) log.push("WARNING: " + n + " has a public list/view rule – set them to superuser-only (locked)");
  });
  log.forEach(function (l) { console.log("[jb] schema: " + l); });
  return log;
}

module.exports = {
  VERSION: VERSION, CFG: CFG, env: env, envSource: envSource, saveSetting: saveSetting, emailReceipt: emailReceipt,
  str: str, num: num, thanksWith: thanksWith, money: money, esc: esc, nowIso: nowIso, isoPlus: isoPlus, parseDate: parseDate,
  lowerEmail: lowerEmail, validEmail: validEmail, phoneDigits: phoneDigits, firstName: firstName, cleanText: cleanText,
  getStr: getStr, getNum: getNum, getBool: getBool, getJSON: getJSON, hasField: hasField, findOne: findOne, findMany: findMany, findById: findById,
  clientIP: clientIP, body: body, query: query, isSuperuser: isSuperuser, fail: fail, noStore: noStore,
  rateLimit: rateLimit, pruneRateLimits: pruneRateLimits, countMiss: countMiss, underMissLimit: underMissLimit,
  numbersText: numbersText, giveawayInfo: giveawayInfo, renderTexts: renderTexts, findGiveaway: findGiveaway,
  currentGiveaway: currentGiveaway, personEntries: personEntries, publicWinners: publicWinners, findCode: findCode, enter: enter,
  findCustomer: findCustomer, findOrCreateCustomer: findOrCreateCustomer, linkSaleCustomer: linkSaleCustomer, markClaimed: markClaimed,
  normToken: normToken, findSaleByToken: findSaleByToken, publicReceipt: publicReceipt, saleGiveaway: saleGiveaway,
  receiptEmail: receiptEmail, sendResend: sendResend,
  findVoucher: findVoucher, publicVoucher: publicVoucher, ensureSchema: ensureSchema
};
