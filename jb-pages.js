/* Shared helpers for the receipt, gift card and giveaway pages: API, icons, theme, events, saved receipts. */
(function () {
  var PB = 'https://pb.jakebitt3dprints.com';
  try {
    // local testing only: localStorage.jb_api = 'http://127.0.0.1:8090'
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('jb_api')) PB = localStorage.getItem('jb_api');
  } catch (e) {}

  /* ── icons (inline SVG, so they work offline and never depend on a CDN) ── */
  var P = {
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
    share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    tick: '<path d="M20 6 9 17l-5-5"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    calplus: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/>',
    pin: '<path d="M20 10c0 4.99-5.54 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.54 20.19 4 14.99 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    offline: '<path d="M12 20h.01M8.5 16.43a5 5 0 0 1 7 0M5 12.86a10 10 0 0 1 5.17-2.69M19 12.86a10 10 0 0 0-2.01-1.5M2 8.82a15 15 0 0 1 4.17-2.65M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="m2 2 20 20"/>',
    receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    nfc: '<rect width="9" height="14" x="2" y="5" rx="1.5"/><path d="M14 8.32a7.43 7.43 0 0 1 0 7.36M17.46 6.21a11.76 11.76 0 0 1 0 11.58M20.91 4.1a15.91 15.91 0 0 1 .01 15.8"/>',
    qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3M21 21v.01M12 7v3a2 2 0 0 1-2 2H7M3 12h.01M12 3h.01M12 16v.01M16 12h1M21 12v.01M12 21v-1"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
    sparkles: '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.13-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.13a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.13 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.13a.5.5 0 0 1-.96 0z"/><path d="M20 3v4M22 5h-4"/>',
    tag: '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.41l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/>',
    card: '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/>',
    cash: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
    phone: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
    instagram: '<rect width="20" height="20" x="2" y="2" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    youtube: '<path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/>',
    tiktok: '<path d="M16 3c.4 2.5 2 4 4.5 4.3v3.3c-1.7 0-3.2-.5-4.5-1.4v6.3a5.5 5.5 0 1 1-5.5-5.5c.3 0 .7 0 1 .1v3.4a2.2 2.2 0 1 0 1.5 2V3Z"/>'
  };
  function icon(name, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ic-' + name + '"/></svg>';
  }
  function injectSprite() {
    if (document.getElementById('jb-icons')) return;
    var s = '<svg id="jb-icons" xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">';
    for (var k in P) s += '<symbol id="ic-' + k + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + P[k] + '</symbol>';
    document.body.insertAdjacentHTML('afterbegin', s + '</svg>');
  }

  /* ── API ── */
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
  // PocketBase dates look like "2026-11-07 14:00:00.000Z"; older iOS Safari can't parse the space.
  function toDate(v) {
    if (!v) return null;
    if (v instanceof Date) return v;
    var d = new Date(String(v).replace(' ', 'T'));
    return isNaN(d) ? null : d;
  }
  function fmtDate(iso, withTime, opts) {
    var d = toDate(iso); if (!d) return '';
    var o = {}, src = opts || { month: 'short', day: 'numeric', year: 'numeric' };
    for (var k in src) o[k] = src[k];
    o.timeZone = 'America/New_York';
    if (withTime) { o.hour = 'numeric'; o.minute = '2-digit'; }
    try { return d.toLocaleString('en-US', o); } catch (e) { return d.toDateString(); }
  }
  var ERR = {
    need_name: 'Please enter your name.',
    need_contact: 'Please enter your email or a phone number.',
    bad_email: "That email doesn't look right.",
    need_agree: "Please check the box to confirm you're 18 or older and agree to the rules.",
    code_used: 'This receipt’s entries were already claimed.',
    code_not_found: 'This receipt doesn’t have giveaway entries.',
    already_drawn: 'The winners were already drawn, so entries are closed.',
    giveaway_closed: 'This giveaway has ended.',
    giveaway_not_started: "Entries aren't open yet. Check back soon!",
    giveaway_not_found: "We couldn't find that giveaway.",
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
    if (r && r.data && r.data.numbers_text) t += ' Numbers: ' + r.data.numbers_text + '.';
    return t;
  }

  /* ── theme: same localStorage key as the rest of the site ── */
  function initTheme() {
    var root = document.documentElement;
    var btn = document.getElementById('themeToggle');
    var meta = document.getElementById('themeColor');
    function sync() {
      var dark = root.getAttribute('data-theme') === 'dark';
      if (btn) { btn.innerHTML = icon(dark ? 'sun' : 'moon'); btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); }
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

  /* ── receipts saved on this phone ── */
  function rememberReceipt(token, r) {
    var list = cache('jb_receipts') || [];
    list = list.filter(function (x) { return x && x.t !== token; });
    var g = r.giveaway;
    list.unshift({ t: token, n: r.receipt_number || '', d: r.created_at || '', total: r.total, refunded: !!r.is_refunded,
      g: g ? g.slug : '', gt: g ? g.title : '', gs: g ? g.status : '', ge: g ? g.entries : 0, gn: g ? (g.numbers_text || '') : '',
      ga: g && g.all ? g.all.count : 0, gan: g && g.all ? g.all.numbers_text : '' });
    cache('jb_receipts', list.slice(0, 40));
  }
  function savedReceipts() { return (cache('jb_receipts') || []).filter(function (x) { return x && x.t; }); }

  /* ── upcoming events (public "events" collection, same as the Events page) ── */
  function nextEvents(limit) {
    var f = encodeURIComponent('(start >= @now || end >= @now)');
    return api('/api/collections/events/records?filter=' + f + '&sort=start&perPage=' + ((limit || 3) + 3) + '&skipTotal=1').then(function (r) {
      if (!r.ok) return [];
      return (r.data.items || []).filter(function (e) { return e.visible !== false && toDate(e.start); }).slice(0, limit || 3);
    }).catch(function () { return []; });
  }
  function eventWhen(ev) {
    var s = toDate(ev.start), e = toDate(ev.end);
    var dayOpts = { weekday: 'short', month: 'short', day: 'numeric' };
    var day = fmtDate(s, false, dayOpts);
    if (ev.all_day) {
      if (e) {
        var last = new Date(e.getTime() - 1); // all-day ends are exclusive
        if (fmtDate(last, false) !== fmtDate(s, false) && last > s) return day + ' – ' + fmtDate(last, false, dayOpts);
      }
      return day;
    }
    var t = function (d) { return fmtDate(d, false, { hour: 'numeric', minute: '2-digit' }); };
    return day + ' · ' + t(s) + (e && e > s ? '–' + t(e) : '');
  }
  function icsFor(ev) {
    function stamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
    function dateOnly(d) { var p = fmtDate(d, false, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/'); return p[2] + p[0] + p[1]; }
    function txt(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
    var s = toDate(ev.start), e = toDate(ev.end);
    if (!e || e <= s) e = new Date(s.getTime() + 3 * 3600 * 1000);
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JakeBitt3DPrints//Events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      'UID:' + ev.id + '@jakebitt3dprints.com', 'DTSTAMP:' + stamp(new Date())];
    if (ev.all_day) {
      var endD = toDate(ev.end) && toDate(ev.end) > s ? toDate(ev.end) : new Date(s.getTime() + 86400000);
      lines.push('DTSTART;VALUE=DATE:' + dateOnly(s), 'DTEND;VALUE=DATE:' + dateOnly(endD));
    } else lines.push('DTSTART:' + stamp(s), 'DTEND:' + stamp(e));
    lines.push('SUMMARY:' + txt(ev.title || 'JakeBitt3DPrints event'));
    if (ev.location) lines.push('LOCATION:' + txt(ev.location));
    lines.push('DESCRIPTION:' + txt((ev.description ? ev.description + '\n\n' : '') + 'https://jakebitt3dprints.com/calendar'), 'URL:https://jakebitt3dprints.com/calendar', 'END:VEVENT', 'END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }
  function addToCalendar(ev) {
    var blob = new Blob([icsFor(ev)], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = (String(ev.title || 'event').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event') + '.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }
  // Card listing the next event(s), with "Add to calendar" buttons. Empties itself when there are none.
  function eventsCard(el, opts) {
    opts = opts || {};
    if (!el) return;
    nextEvents(opts.limit || 2).then(function (list) {
      if (!list.length) { el.innerHTML = ''; return; }
      el.innerHTML = '<div class="card"><div class="card-head">' + icon('calendar') + '<span>' + esc(opts.title || 'Catch us at our next event') + '</span></div>' +
        list.map(function (ev, i) {
          var map = ev.location ? 'https://maps.apple.com/?q=' + encodeURIComponent(ev.location) : '';
          return '<div class="event"><div class="event-date"><span>' + esc(fmtDate(ev.start, false, { month: 'short' })) + '</span><b>' + esc(fmtDate(ev.start, false, { day: 'numeric' })) + '</b></div>' +
            '<div class="event-body"><div class="event-title">' + esc(ev.title || 'Event') + '</div>' +
            '<div class="event-meta">' + icon('clock', 'sm') + '<span>' + esc(eventWhen(ev)) + '</span></div>' +
            (ev.location ? '<a class="event-meta" href="' + esc(map) + '" target="_blank" rel="noopener">' + icon('pin', 'sm') + '<span>' + esc(ev.location) + '</span></a>' : '') +
            '<button class="chip-btn" type="button" data-ev="' + i + '">' + icon('calplus', 'sm') + 'Add to calendar</button></div></div>';
        }).join('') +
        '<a class="row-link" href="/calendar">' + icon('calendar', 'sm') + '<span>See all upcoming events</span>' + icon('chevron', 'sm end') + '</a></div>';
      Array.prototype.forEach.call(el.querySelectorAll('[data-ev]'), function (b) {
        b.onclick = function () { addToCalendar(list[+b.getAttribute('data-ev')]); };
      });
    });
  }
  function socialsHtml(title) {
    var s = [['facebook', 'https://www.facebook.com/61579251184929/', 'Facebook'], ['instagram', 'https://www.instagram.com/jakebitt3dprints/', 'Instagram'],
      ['tiktok', 'https://www.tiktok.com/@jakebitt3dprints', 'TikTok'], ['youtube', 'https://www.youtube.com/@JakeBitt3DPrints', 'YouTube']];
    return '<div class="card center"><div class="card-head center-head">' + icon('camera') + '<span>' + esc(title || 'Show off your print!') + '</span></div>' +
      '<p class="small muted">Tag <b>@jakebitt3dprints</b> so we can see it.</p><div class="socials">' +
      s.map(function (x) { return '<a class="social ' + x[0] + '" href="' + x[1] + '" target="_blank" rel="noopener" aria-label="' + x[2] + '">' + icon(x[0]) + '</a>'; }).join('') + '</div></div>';
  }
  // {d,h,m} until a date, or null once it has passed.
  function countdown(target) {
    var d = toDate(target); if (!d) return null;
    var ms = d.getTime() - Date.now(); if (ms <= 0) return null;
    var m = Math.floor(ms / 60000);
    return { d: Math.floor(m / 1440), h: Math.floor(m % 1440 / 60), m: m % 60 };
  }
  function relDays(target) {
    var c = countdown(target); if (!c) return '';
    if (c.d >= 2) return 'in ' + c.d + ' days';
    if (c.d === 1) return 'tomorrow';
    return c.h >= 1 ? 'in ' + c.h + (c.h === 1 ? ' hour' : ' hours') : 'in ' + Math.max(1, c.m) + ' min';
  }
  function copyText(text) {
    function fallback() {
      try {
        var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); ta.remove(); return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    return Promise.resolve(fallback());
  }
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('jbToast');
    if (!t) { t = document.createElement('div'); t.id = 'jbToast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = icon('tick', 'sm') + '<span>' + esc(msg) + '</span>'; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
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

  injectSprite();
  window.JB = { PB: PB, api: api, esc: esc, money: money, toDate: toDate, fmtDate: fmtDate, errText: errText, initTheme: initTheme, cache: cache,
    registerSW: registerSW, markdown: markdown, icon: icon, rememberReceipt: rememberReceipt, savedReceipts: savedReceipts,
    nextEvents: nextEvents, eventWhen: eventWhen, eventsCard: eventsCard, addToCalendar: addToCalendar, icsFor: icsFor, socialsHtml: socialsHtml,
    countdown: countdown, relDays: relDays, copyText: copyText, toast: toast };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTheme); else initTheme();
})();
