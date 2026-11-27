/// <reference path="../pb_data/types.d.ts" />
// JakeBitt3DPrints – digital receipts, giveaway claims, gift card balance and receipt emails.
// Needs jb_lib.js in the same folder. PocketBase v0.23+.
// Every handler require()s the lib itself: PocketBase runs each handler in its own sandbox.

// ── setup: add any missing collections / fields when PocketBase starts ──
onBootstrap(function (e) {
  e.next();
  try {
    var jb = require(__hooks + "/jb_lib.js");
    jb.ensureSchema(e.app);
    console.log("[jb] receipts/giveaway hooks ready (v" + jb.VERSION + ")" + (jb.CFG.RESEND_KEY() ? "" : " – RESEND_API_KEY not set, /api/receipt/email will answer 404"));
  } catch (err) { console.log("[jb] setup error: " + err); }
});

cronAdd("jb_rate_limit_prune", "*/30 * * * *", function () {
  try { require(__hooks + "/jb_lib.js").pruneRateLimits(); } catch (err) {}
});

// ── health check ──
routerAdd("GET", "/api/jb/ping", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  return e.json(200, { ok: true, version: jb.VERSION, email: !!jb.CFG.RESEND_KEY() });
});
routerAdd("GET", "/api/jb/status", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  return e.json(200, { ok: true, version: jb.VERSION, email: !!jb.CFG.RESEND_KEY(), from: jb.CFG.FROM(), site: jb.CFG.SITE_URL(), schema: jb.ensureSchema($app) });
}, $apis.requireSuperuserAuth());

// Admin dashboard: save the Resend key etc. on the server (never sent back out).
routerAdd("GET", "/api/jb/settings", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  var key = jb.CFG.RESEND_KEY();
  return e.json(200, { email: !!key, key_hint: key ? key.substring(0, 3) + "…" + key.substring(key.length - 4) : "",
    key_source: jb.envSource("RESEND_API_KEY"), from: jb.CFG.FROM(), reply_to: jb.CFG.REPLY_TO(), version: jb.VERSION });
}, $apis.requireSuperuserAuth());
routerAdd("POST", "/api/jb/settings", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  var b = jb.body(e);
  if (b.resend_api_key != null) {
    var k = jb.str(b.resend_api_key).trim();
    if (k && !/^re_[A-Za-z0-9_\-]{8,200}$/.test(k)) return jb.fail(e, 400, "That doesn't look like a Resend API key (it starts with re_).");
    jb.saveSetting($app, "RESEND_API_KEY", k);
  }
  if (b.receipt_from != null) {
    var f = jb.str(b.receipt_from).trim();
    if (f && !/@/.test(f)) return jb.fail(e, 400, "The From address needs an email in it.");
    jb.saveSetting($app, "RECEIPT_FROM", f);
  }
  if (b.receipt_reply_to != null) {
    var rt = jb.str(b.receipt_reply_to).trim();
    if (rt && !jb.validEmail(rt)) return jb.fail(e, 400, "Reply-to isn't a valid email.");
    jb.saveSetting($app, "RECEIPT_REPLY_TO", rt);
  }
  var key = jb.CFG.RESEND_KEY();
  return e.json(200, { ok: true, email: !!key, key_source: jb.envSource("RESEND_API_KEY"), from: jb.CFG.FROM() });
}, $apis.requireSuperuserAuth());
routerAdd("POST", "/api/jb/test-email", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  var to = jb.lowerEmail(jb.body(e).to);
  if (!jb.validEmail(to)) return jb.fail(e, 400, "Enter a valid email to send the test to.");
  var r = jb.sendResend(to, { subject: "Test from your JakeBitt3DPrints receipts", html: "<p>Email receipts are working. 🎉</p>", text: "Email receipts are working." });
  if (!r.ok) return jb.fail(e, r.status || 502, r.detail ? "Resend said: " + r.detail : (r.error || "email_failed"));
  return e.json(200, { ok: true });
}, $apis.requireSuperuserAuth());

// ════════════════════════ RECEIPTS ════════════════════════

// NFC tap pad on the table: newest sale whose receipt is "on the table".
routerAdd("GET", "/api/receipt/now", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  jb.noStore(e);
  if (!jb.rateLimit("now:" + jb.clientIP(e), 40, 60)) return jb.fail(e, 429, "rate_limited");
  var sale = null;
  try {
    var list = $app.findRecordsByFilter("sales", "receipt_on_table_until > @now && receipt_token != ''", "-receipt_on_table_until", 1, 0, {});
    if (list && list.length) sale = list[0];
  } catch (err) { sale = null; }
  if (!sale) return jb.fail(e, 404, "no_receipt_on_table");
  var token = jb.getStr(sale, "receipt_token");
  try {
    // keep it on the table a little longer for this phone only; the next person in line won't get it
    var until = jb.parseDate(jb.getStr(sale, "receipt_on_table_until"));
    var short = new Date(Date.now() + 20000);
    if (!until || until > short) { sale.set("receipt_on_table_until", short.toISOString()); $app.save(sale); }
  } catch (err) { console.log("[jb] now: " + err); }
  return e.json(200, { token: token });
});

routerAdd("GET", "/api/receipt/{token}", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  jb.noStore(e);
  if (!jb.rateLimit("rcpt:" + jb.clientIP(e), 120, 600)) return jb.fail(e, 429, "rate_limited");
  var ip = jb.clientIP(e);
  if (!jb.underMissLimit(ip)) return jb.fail(e, 429, "rate_limited");
  var sale = jb.findSaleByToken($app, e.request.pathValue("token"));
  if (!sale) { jb.countMiss(ip); return jb.fail(e, 404, "receipt_not_found"); }
  return e.json(200, jb.publicReceipt($app, sale));
});

// First save as image / PDF / share → remember that the customer kept it.
routerAdd("POST", "/api/receipt/{token}/saved", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  if (!jb.rateLimit("saved:" + jb.clientIP(e), 30, 600)) return jb.fail(e, 429, "rate_limited");
  if (!jb.underMissLimit(jb.clientIP(e))) return jb.fail(e, 429, "rate_limited");
  var sale = jb.findSaleByToken($app, e.request.pathValue("token"));
  if (!sale) { jb.countMiss(jb.clientIP(e)); return jb.fail(e, 404, "receipt_not_found"); }
  jb.markClaimed($app, sale);
  return e.json(200, { ok: true });
});

// Wallet pass slot (phase 2). Answers 501 until a Pass Type ID certificate is set up.
routerAdd("GET", "/api/receipt/{token}/pass", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  return jb.fail(e, 501, "wallet_not_ready");
});

// Email a receipt. Public (receipt page) and from the app with a superuser token.
routerAdd("POST", "/api/receipt/email", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  var b = jb.body(e);
  var admin = jb.isSuperuser(e);
  var token = jb.normToken(b.token);
  var email = jb.lowerEmail(b.email);
  if (!jb.validEmail(email)) return jb.fail(e, 400, "Please enter a valid email address.");
  if (!token) return jb.fail(e, 404, "receipt_not_found");
  if (!admin) {
    var ip = jb.clientIP(e);
    if (!jb.rateLimit("mailip:" + ip, 20, 3600)) return jb.fail(e, 429, "Too many emails. Try again in a bit.");
    if (!jb.rateLimit("mailtok:" + token, 3, 3600)) return jb.fail(e, 429, "This receipt was emailed a few times already. Try again in an hour.");
  }
  if (!admin && !jb.underMissLimit(jb.clientIP(e))) return jb.fail(e, 429, "rate_limited");
  var sale = jb.findSaleByToken($app, token);
  if (!sale) { if (!admin) jb.countMiss(jb.clientIP(e)); return jb.fail(e, 404, "receipt_not_found"); }
  if (!jb.CFG.RESEND_KEY()) return jb.fail(e, 404, "email_not_configured");
  var sent = jb.emailReceipt($app, sale, email);
  if (!sent.ok) return jb.fail(e, sent.status || 502, sent.error || "email_failed");
  if (!admin) {
    var cust = jb.findOrCreateCustomer($app, jb.getStr(sale, "customer_name"), email, "", "Saved a receipt online");
    if (cust) jb.linkSaleCustomer($app, sale, cust);
    jb.markClaimed($app, sale);
  }
  return e.json(200, { ok: true });
});

// Claim the giveaway entries that came with a purchase.
routerAdd("POST", "/api/receipt/{token}/claim", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  var ip = jb.clientIP(e);
  if (!jb.rateLimit("claim:" + ip, 15, 3600) || !jb.underMissLimit(ip)) return jb.fail(e, 429, "rate_limited");
  var b = jb.body(e);
  var sale = jb.findSaleByToken($app, e.request.pathValue("token"));
  if (!sale) { jb.countMiss(ip); return jb.fail(e, 404, "receipt_not_found"); }
  var name = jb.cleanText(b.name, 120);
  var email = jb.lowerEmail(b.email);
  var phone = jb.cleanText(b.phone, 40);
  if (!name) return jb.fail(e, 400, "need_name");
  if (email && !jb.validEmail(email)) return jb.fail(e, 400, "bad_email");
  if (!email && jb.phoneDigits(phone).length < 10) return jb.fail(e, 400, "need_contact");
  if (b.agree !== true && b.agree !== "true" && b.agree !== 1) return jb.fail(e, 400, "need_agree");
  var gw = jb.saleGiveaway($app, sale);
  if (!gw) return jb.fail(e, 404, "code_not_found");
  if (gw.status === "claimed") return jb.fail(e, 409, "code_used", { numbers: gw.numbers, numbers_text: gw.numbers_text, all: gw.all });
  var cust = jb.findOrCreateCustomer($app, name, email, phone, "Claimed giveaway entries online");
  var r = jb.enter($app, {
    giveaway: gw.g, code: gw.codeRec, name: name, email: email, phone: phone, source: "receipt",
    customerId: cust ? cust.id : "", event: ""
  });
  if (r.error) return jb.fail(e, r.status, r.error, r.numbers ? { numbers: r.numbers, numbers_text: r.numbers_text } : null);
  if (cust) jb.linkSaleCustomer($app, sale, cust);
  jb.markClaimed($app, sale);
  var texts = jb.renderTexts(r.info, r.numbers.length, r.numbers);
  var all = jb.personEntries($app, gw.g.id, r.entry);
  // Email the receipt too (checkbox on by default), unless it was already emailed.
  var emailed = false, emailError = "";
  var wantEmail = b.send_receipt !== false && b.send_receipt !== "false" && b.send_receipt !== 0;
  if (wantEmail && email && !jb.getStr(sale, "receipt_emailed_at")) {
    if (!jb.CFG.RESEND_KEY()) emailError = "email_not_configured";
    else if (!jb.rateLimit("mailtok:" + jb.getStr(sale, "receipt_token"), 3, 3600)) emailError = "rate_limited";
    else {
      var fresh = jb.findById($app, "sales", sale.id) || sale;
      var sent = jb.emailReceipt($app, fresh, email);
      emailed = !!sent.ok; if (!sent.ok) emailError = sent.error || "email_failed";
    }
  }
  return e.json(200, { ok: true, numbers: r.numbers, numbers_text: r.numbers_text, message: texts.web_thanks, all: all, emailed: emailed, email_error: emailError });
});

// ════════════════════════ GIVEAWAY ════════════════════════

// App → server: enter a stall slip / manual entry. Superuser only.
routerAdd("POST", "/api/giveaway/admin/enter", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  var b = jb.body(e);
  var codeRec = null, g = null;
  if (jb.str(b.code).trim()) {
    codeRec = jb.findCode($app, b.code);
    if (!codeRec) return jb.fail(e, 404, "code_not_found");
    var cg = jb.getStr(codeRec, "giveaway");
    if (cg) g = jb.findById($app, "giveaways", cg);
  }
  if (b.giveaway) {
    var g2 = jb.findGiveaway($app, b.giveaway);
    if (!g2) return jb.fail(e, 404, "giveaway_not_found");
    if (g && g.id !== g2.id) return jb.fail(e, 404, "code_not_found");
    g = g2;
  }
  if (!g) g = jb.currentGiveaway($app);
  if (!g) return jb.fail(e, 404, "giveaway_not_found");
  var email = jb.validEmail(b.email) ? jb.lowerEmail(b.email) : "";
  var phone = jb.cleanText(b.phone, 40);
  var cust = jb.findCustomer($app, email, phone);
  var r = jb.enter($app, {
    giveaway: g, code: codeRec, name: b.name, email: email, phone: phone,
    source: jb.str(b.source) || "admin", event: b.event, note: b.note,
    entries: codeRec ? 0 : (jb.num(b.entries) || 1), customerId: cust ? cust.id : "", allowClosed: true
  });
  if (r.error) return jb.fail(e, r.status, r.error, r.numbers ? { numbers: r.numbers, numbers_text: r.numbers_text } : null);
  return e.json(200, { ok: true, numbers: r.numbers, numbers_text: r.numbers_text, entry: r.entry.id });
}, $apis.requireSuperuserAuth());

// The giveaway to show on /giveaway right now.
routerAdd("GET", "/api/giveaway/current", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  jb.noStore(e);
  var g = jb.currentGiveaway($app);
  if (!g) return jb.fail(e, 404, "giveaway_not_found");
  var info = jb.giveawayInfo($app, g);
  var t = jb.renderTexts(info, null, null);
  return e.json(200, { slug: info.slug, title: info.title, prize: info.prize, prizes: info.prizes, description: info.description,
    starts_at: info.starts_at, ends_at: info.ends_at, draw_at: info.draw_at, state: info.state, open: info.open,
    texts: t, winners: info.drawn ? jb.publicWinners($app, g) : [] });
});

routerAdd("GET", "/api/giveaway/{slug}/rules", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  jb.noStore(e);
  var g = jb.findGiveaway($app, e.request.pathValue("slug"));
  if (!g) return jb.fail(e, 404, "giveaway_not_found");
  var info = jb.giveawayInfo($app, g);
  var md = jb.str(info.rules_md);
  var vars = {}; for (var k in info.vars) vars[k] = info.vars[k];
  vars.entries = ""; vars.entries_word = "entries"; vars.numbers = "";
  md = md.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? String(vars[k]) : m; });
  return e.json(200, { markdown: md, title: info.title, slug: info.slug, starts_at: info.starts_at, ends_at: info.ends_at, draw_at: info.draw_at, prize: info.prize, prizes: info.prizes });
});

routerAdd("GET", "/api/giveaway/{slug}", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  jb.noStore(e);
  var g = jb.findGiveaway($app, e.request.pathValue("slug"));
  if (!g) return jb.fail(e, 404, "giveaway_not_found");
  var info = jb.giveawayInfo($app, g);
  if (info.state === "draft" && !jb.isSuperuser(e)) return jb.fail(e, 404, "giveaway_not_found");
  var t = jb.renderTexts(info, null, null);
  return e.json(200, { slug: info.slug, title: info.title, prize: info.prize, prizes: info.prizes, description: info.description,
    starts_at: info.starts_at, ends_at: info.ends_at, draw_at: info.draw_at, state: info.state, open: info.open,
    texts: t, winners: info.drawn ? jb.publicWinners($app, g) : [] });
});

// ════════════════════════ GIFT CARDS / VOUCHERS ════════════════════════
routerAdd("GET", "/api/voucher/{code}", function (e) {
  var jb = require(__hooks + "/jb_lib.js");
  jb.noStore(e);
  if (!jb.rateLimit("vch:" + jb.clientIP(e), 30, 600)) return jb.fail(e, 429, "rate_limited");
  var rec = jb.findVoucher($app, e.request.pathValue("code"));
  if (!rec) return jb.fail(e, 404, "voucher_not_found");
  return e.json(200, jb.publicVoucher(rec));
});
