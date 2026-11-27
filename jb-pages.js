/* Shared helpers for the receipt, gift card and giveaway pages. */
(function () {
  var PB = 'https://pb.jakebitt3dprints.com';
  try {
    // local testing only: localStorage.jb_api = 'http://127.0.0.1:8090'
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('jb_api')) PB = localStorage.getItem('jb_api');
  } catch (e) {}

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: { 'Accept': 'application/json' }, cache: 'no-store' };
    if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(PB + path, init).then(function (res) {
      return res.text().then(function (t) {
        var data = {};
        try { data = t ? JSON.parse(t) : {}; } catch (e) { data = { message: t }; }
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function money(n) {
    n = Math.round(Number(n || 0) * 100) / 100;
    var neg = n < 0; n = Math.abs(n);
    return (neg ? '−$' : '$') + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmtDate(iso, withTime) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    var o = { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' };
    if (withTime) { o.hour = 'numeric'; o.minute = '2-digit'; }
    try { return d.toLocaleString('en-US', o); } catch (e) { return d.toDateString(); }
  }
  var ERR = {
    need_name: 'Please enter your name.',
    need_contact: 'Please enter your email or a phone number.',
    bad_email: "That email doesn't look right.",
    need_agree: "Please check the box to confirm you're 18 or older and agree to the rules.",
    code_used: 'That code was already used.',
    code_not_found: "We couldn't find that code. Check it and try again.",
    already_drawn: 'The winners were already drawn, so entries are closed.',
    giveaway_closed: 'This giveaway has ended.',
    giveaway_not_started: "Entries aren't open yet. Check back soon!",
    giveaway_not_found: "We couldn't find that giveaway.",
    already_entered: 'You already have a free entry in this giveaway.',
    already_entered_today: 'You already entered today. Come back tomorrow!',
    rate_limited: 'Too many tries. Please wait a few minutes and try again.',
    receipt_not_found: "We couldn't find that receipt.",
    email_not_configured: "Email receipts aren't turned on yet. Try saving it as an image instead.",
    email_failed: "The email couldn't be sent. Please try again in a minute.",
    voucher_not_found: "We couldn't find that code. Check it and try again."
  };
  function errText(r) {
    var m = (r && r.data && (r.data.code || r.data.message)) || '';
    var t = ERR[m] || (r && r.data && r.data.message && !/^[a-z_]+$/.test(r.data.message) ? r.data.message : '') ||
      (r && r.status === 0 ? "You're offline. Check your connection and try again." : 'Something went wrong. Please try again.');
    if (r && r.data && r.data.numbers_text) t += ' Your numbers: ' + r.data.numbers_text + '.';
    return t;
  }

  // theme: same localStorage key as the rest of the site
  function initTheme() {
    var root = document.documentElement;
    var btn = document.getElementById('themeToggle');
    var meta = document.getElementById('themeColor');
    function sync() {
      var dark = root.getAttribute('data-theme') === 'dark';
      if (btn) { btn.textContent = dark ? '☀️' : '🌙'; btn.setAttribute('aria-label', dark ? 'Light mode' : 'Dark mode'); }
      if (meta) meta.setAttribute('content', dark ? '#111827' : '#f5f5f5');
    }
    if (btn) btn.addEventListener('click', function () {
      var dark = root.getAttribute('data-theme') !== 'dark';
      if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
      try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) {}
      sync();
    });
    try {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
        var stored = null; try { stored = localStorage.getItem('theme'); } catch (x) {}
        if (stored) return;
        if (e.matches) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
        sync();
      });
    } catch (e) {}
    sync();
  }
  function cache(key, val) {
    try {
      if (val === undefined) { var v = localStorage.getItem(key); return v ? JSON.parse(v) : null; }
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
    try { navigator.serviceWorker.register('/receipt-sw.js').catch(function () {}); } catch (e) {}
  }
  // Safe, tiny markdown: headings, bold, italic, links, lists, paragraphs.
  function markdown(md) {
    var lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    var html = '', list = null, para = [];
    function inline(s) {
      s = esc(s);
      s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>');
      s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*|mailto:[^\s)]+)\)/g, function (m, t, u) {
        return '<a href="' + u.replace(/"/g, '%22') + '" rel="noopener">' + t + '</a>';
      });
      return s;
    }
    function flushPara() { if (para.length) { html += '<p>' + para.map(inline).join('<br>') + '</p>'; para = []; } }
    function flushList() { if (list) { html += '</' + list + '>'; list = null; } }
    lines.forEach(function (l) {
      var h = l.match(/^(#{1,4})\s+(.*)$/), ul = l.match(/^\s*[-*•]\s+(.*)$/), ol = l.match(/^\s*\d+[.)]\s+(.*)$/);
      if (h) { flushPara(); flushList(); var lv = Math.min(4, h[1].length + 1); html += '<h' + lv + '>' + inline(h[2]) + '</h' + lv + '>'; }
      else if (ul || ol) { flushPara(); var tag = ul ? 'ul' : 'ol'; if (list !== tag) { flushList(); html += '<' + tag + '>'; list = tag; } html += '<li>' + inline((ul || ol)[1]) + '</li>'; }
      else if (!l.trim()) { flushPara(); flushList(); }
      else { flushList(); para.push(l); }
    });
    flushPara(); flushList();
    return html;
  }
  window.JB = { PB: PB, api: api, esc: esc, money: money, fmtDate: fmtDate, errText: errText, initTheme: initTheme, cache: cache, registerSW: registerSW, markdown: markdown };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTheme); else initTheme();
})();
