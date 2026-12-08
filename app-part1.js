/* DevSpace Notes - app shell. All data stays local (localStorage). */
(function () {
"use strict";

/* ---------- constants & state ---------- */
var LS = {
  theme: "dsp.theme", palette: "dsp.palette", read: "dsp.readpos",
  studied: "dsp.studied", bm: "dsp.bookmarks", quiz: "dsp.quizbest",
  streak: "dsp.streak", lastvisit: "dsp.lastvisit", profile: "dsp.profile",
  xp: "dsp.xp", badges: "dsp.badges", goal: "dsp.goal", dlcnt: "dsp.dlcnt",
  reminders: "dsp.reminders",
  opens: "dsp.opens", activity: "dsp.activity", hist: "dsp.hist",
  settings: "dsp.settings", annSeen: "dsp.annseen", notes: "dsp.notes",
  recents: "dsp.recents", quizhist: "dsp.quizhist"
};
var S = {
  chapters: [], zips: {}, mcq: {}, aids: {}, announcements: [],
  view: "home", reader: null, quiz: null
};
var D = {}; // persisted stores

/* ---------- utils ---------- */
function $(id) { return document.getElementById(id); }
function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function load(key, dflt) {
  try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : dflt; }
  catch (e) { return dflt; }
}
function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function toast(msg) {
  var t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("show"); }, 2200);
}
function fmtKB(kb) { return kb >= 1024 ? (kb / 1024).toFixed(1) + " MB" : kb + " KB"; }
function chap(id) { for (var i = 0; i < S.chapters.length; i++) if (S.chapters[i].id === id) return S.chapters[i]; return null; }
function todayStr() { return new Date().toISOString().slice(0, 10); }

function isStudied(id) { return D.studied[id] === "done" || D.studied[id] === true; }
function statusOf(id) {
  var v = D.studied[id];
  if (v === "done" || v === true) return "done";
  if (v === "progress") return "progress";
  return "none";
}
function setStatus(id, st) {
  if (st === "none") delete D.studied[id]; else D.studied[id] = st;
  save(LS.studied, D.studied);
  if (st === "done") { bumpStreak(); logActivity("chapter"); awardXP(20, "Chapter completed +20 XP"); checkBadges(); }
}
function logActivity(kind) {
  var t = todayStr();
  D.activity = D.activity || {};
  var a = D.activity[t] = D.activity[t] || { min: 0, chapters: 0, quizzes: 0, downloads: 0 };
  if (kind === "chapter") a.chapters++;
  if (kind === "quiz") a.quizzes++;
  if (kind === "download") a.downloads++;
  save(LS.activity, D.activity);
}
function awardXP(n, msg) {
  D.xp = (D.xp || 0) + n; save(LS.xp, D.xp);
  if (msg) toast(msg);
}
var BADGES = [
  ["first-chapter", "First Chapter Completed", function () { return Object.keys(D.studied).some(function (k) { return isStudied(k); }); }],
  ["first-quiz", "First Quiz Attempted", function () { return (D.quizhist || []).length > 0; }],
  ["quiz-ace", "Quiz Ace (80%+)", function () {
    return Object.keys(D.quiz).some(function (id) {
      var tot = (S.mcq[id] || []).length; return tot && D.quiz[id] / tot >= 0.8;
    });
  }],
  ["streak-7", "7-Day Streak", function () { return streakDays() >= 7; }],
  ["science-explorer", "Science Explorer", function () {
    var sci = S.chapters.filter(function (c) { return c.subject === "Science"; });
    return sci.length > 0 && sci.every(function (c) { return isStudied(c.id); });
  }],
  ["maths-master", "Maths Master", function () {
    var m = S.chapters.filter(function (c) { return c.subject === "Mathematics"; });
    return m.length > 0 && m.every(function (c) { return isStudied(c.id); });
  }],
  ["xp-100", "100 XP Earned", function () { return (D.xp || 0) >= 100; }]
];
function checkBadges() {
  D.badges = D.badges || {};
  BADGES.forEach(function (b) {
    if (!D.badges[b[0]]) {
      var earned = false;
      try { earned = b[2](); } catch (e) {}
      if (earned) {
        D.badges[b[0]] = todayStr(); save(LS.badges, D.badges);
        toast("Badge unlocked: " + b[1]);
      }
    }
  });
}
function countDownload(id) {
  D.dlcnt = D.dlcnt || {}; D.dlcnt[id] = (D.dlcnt[id] || 0) + 1; save(LS.dlcnt, D.dlcnt);
  logActivity("download");
}
function countOpen(id) {
  D.opens = D.opens || {}; D.opens[id] = (D.opens[id] || 0) + 1; save(LS.opens, D.opens);
  D.hist = D.hist || [];
  D.hist = D.hist.filter(function (h) { return h.id !== id; });
  D.hist.unshift({ id: id, ts: Date.now() });
  D.hist = D.hist.slice(0, 30); save(LS.hist, D.hist);
}
function progressPct() {
  if (!S.chapters.length) return 0;
  var n = 0; S.chapters.forEach(function (c) { if (isStudied(c.id)) n++; });
  return Math.round(100 * n / S.chapters.length);
}
function streakDays() {
  var st = D.streak || { last: null, count: 0 };
  return st.count || 0;
}
function bumpStreak() {
  var t = todayStr(), st = D.streak || { last: null, count: 0 };
  if (st.last === t) return;
  var y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  st.count = (st.last === y) ? st.count + 1 : 1;
  st.last = t; D.streak = st; save(LS.streak, st);
}
function addRecent(id) {
  var r = D.recents.filter(function (x) { return x !== id; });
  r.unshift(id); D.recents = r.slice(0, 8); save(LS.recents, D.recents);
}

/* ---------- theming ---------- */
function applyTheme() {
  document.documentElement.setAttribute("data-theme", D.theme || "dark");
  document.documentElement.setAttribute("data-palette", D.palette || "charcoal-orange");
}
var PALETTES = [
  ["charcoal-orange", "Charcoal + Orange"], ["midnight-purple", "Midnight Purple"],
  ["forest-mint", "Forest Green + Mint"], ["midnight-blue", "Midnight Blue + Cyan"],
  ["cream-chocolate", "Cream + Chocolate + Gold"]
];

/* ---------- router ---------- */
var ROUTES = ["home", "classes", "library", "quiz", "progress", "bookmarks",
  "downloads", "profile", "study", "search", "aids", "announcements", "reminders"];
function route() {
  var h = (location.hash || "#/home").replace(/^#\//, "");
  var v = h.split("?")[0] || "home";
  if (ROUTES.indexOf(v) < 0) v = "home";
  S.view = v;
  render();
  document.querySelectorAll("[data-nav]").forEach(function (b) {
    b.classList.toggle("active", b.getAttribute("data-nav") === v);
  });
  closeSheet();
}
function go(v) { location.hash = "#/" + v; }
window.addEventListener("hashchange", route);

/* ---------- chapter card ---------- */
function isNew(c) {
  var t = new Date(c.added + "T00:00:00").getTime();
  return t && (Date.now() - t) < 14 * 864e5;
}
function shareChapter(c) {
  var text = "Class " + c.cls + " " + c.subject + " Ch " + c.ch + ": " + c.title + " - free PDF notes on DevSpace with Prashant";
  if (navigator.share) navigator.share({ title: c.title, text: text, url: c.url }).catch(function () {});
  else if (navigator.clipboard) navigator.clipboard.writeText(c.url).then(function () { toast("Link copied"); });
}
function card(c, opts) {
  opts = opts || {};
  var d = el("div", "card");
  var top = el("div", "card-top");
  var badge = el("span", "badge", "Class " + c.cls + " · " + c.subject);
  top.appendChild(badge);
  if (isNew(c)) top.appendChild(el("span", "badge new", "NEW"));
  var bmBtn = el("button", "bm-star" + (D.bm[c.id] ? " on" : ""), "★");
  bmBtn.title = "Bookmark"; bmBtn.type = "button";
  bmBtn.onclick = function () { toggleBookmark(c.id); bmBtn.classList.toggle("on", !!D.bm[c.id]); };
  top.appendChild(bmBtn);
  d.appendChild(top);
  d.appendChild(el("h3", null, "Ch " + c.ch + ": " + c.title));
  var meta = [];
  if (c.pages) meta.push(c.pages + " pages");
  meta.push(fmtKB(c.size_kb));
  meta.push("Added " + c.added);
  if (c.updated && c.updated !== c.added) meta.push("Updated " + c.updated);
  d.appendChild(el("div", "meta", meta.join(" · ")));
  var stNames = { none: "Not started", progress: "In progress", done: "Completed" };
  var stLine = el("div", "status-line status-" + statusOf(c.id), stNames[statusOf(c.id)]);
  d.appendChild(stLine);
  var btns = el("div", "btns");
  var read = el("button", "btn", "Read");
  read.type = "button"; read.onclick = function () { openReader(c.id); };
  var dl = el("a", "btn ghost", "Download");
  dl.href = c.url; dl.setAttribute("download", "");
  dl.onclick = function () { countDownload(c.id); };
  var quizB = el("button", "btn ghost", "Quiz");
  quizB.type = "button"; quizB.onclick = function () { startQuiz(c.id); };
  var sh = el("button", "btn ghost", "Share");
  sh.type = "button"; sh.onclick = function () { shareChapter(c); };
  var nb = el("button", "btn ghost" + ((D.notes || {})[c.id] ? " sel" : ""), (D.notes || {})[c.id] ? "Notes ✓" : "Notes");
  nb.type = "button"; nb.onclick = function () { openNoteEditor(c.id); };
  btns.appendChild(read); btns.appendChild(dl); btns.appendChild(quizB); btns.appendChild(sh); btns.appendChild(nb);
  d.appendChild(btns);
  if (!opts.noStudy) {
    var stSel = el("select", "sel status-sel");
    stSel.innerHTML = '<option value="none">Not started</option><option value="progress">In progress</option><option value="done">Completed</option>';
    stSel.value = statusOf(c.id);
    stSel.setAttribute("aria-label", "Study status");
    stSel.onchange = function () { setStatus(c.id, stSel.value); render(); };
    d.appendChild(stSel);
  }
  return d;
}
function openNoteEditor(id) {
  var c = chap(id); if (!c) return;
  var old = $("noteModal"); if (old) old.remove();
  var m = el("div", "note-modal"); m.id = "noteModal";
  var box = el("div", "note-box");
  box.appendChild(el("h3", null, "My notes - Ch " + c.ch + " " + c.title));
  var ta = el("textarea", "note-ta");
  ta.rows = 8; ta.placeholder = "Apne personal study notes yahan likho... (saved only on this device)";
  ta.value = (D.notes || {})[id] || "";
  box.appendChild(ta);
  var row = el("div", "btns wrap");
  var saveB = el("button", "btn", "Save note"); saveB.type = "button";
  saveB.onclick = function () {
    D.notes = D.notes || {};
    if (ta.value.trim()) D.notes[id] = ta.value; else delete D.notes[id];
    save(LS.notes, D.notes);
    toast("Note saved"); m.remove(); render();
  };
  var del = el("button", "btn ghost", "Delete"); del.type = "button";
  del.onclick = function () { D.notes = D.notes || {}; delete D.notes[id]; save(LS.notes, D.notes); m.remove(); render(); };
  var close = el("button", "btn ghost", "Close"); close.type = "button";
  close.onclick = function () { m.remove(); };
  row.appendChild(saveB); row.appendChild(del); row.appendChild(close);
  box.appendChild(row);
  m.appendChild(box);
  m.onclick = function (e) { if (e.target === m) m.remove(); };
  document.body.appendChild(m);
}
function toggleBookmark(id) {
  if (D.bm[id]) delete D.bm[id]; else D.bm[id] = todayStr();
  save(LS.bm, D.bm);
  toast(D.bm[id] ? "Bookmarked" : "Bookmark removed");
}

/* ---------- views ---------- */
var V = $("view");
function clearView() { V.innerHTML = ""; }

function viewHome() {
  clearView();
  if (D.profile && D.profile.name) {
    V.appendChild(el("p", "welcome", "Welcome back, " + D.profile.name + "!"));
  }
  var hero = el("section", "hero");
  var img = el("img"); img.src = "assets/mascot.png"; img.alt = "DevSpace mascot";
  hero.appendChild(img);
  hero.appendChild(el("h1", null, "DevSpace with Prashant"));
  hero.appendChild(el("p", "tagline", "Learn Smart. Practice Better. Achieve More."));
  hero.appendChild(el("p", "sub", "Class Notes · Free chapter-wise PDF notes for Class 8, 9 & 10 · Science & Mathematics"));
  V.appendChild(hero);

  // continue reading
  var cont = null;
  Object.keys(D.read).forEach(function (id) {
    var c = chap(id);
    if (c && D.read[id].page > 1 && (!cont || D.read[id].ts > D.read[cont.id].ts)) cont = c;
  });
  if (cont) {
    var banner = el("div", "continue-banner");
    banner.appendChild(el("span", null, "Continue: Ch " + cont.ch + " " + cont.title + " (page " + D.read[cont.id].page + ")"));
    var b = el("button", "btn", "Resume"); b.type = "button";
    b.onclick = function () { openReader(cont.id); };
    banner.appendChild(b); V.appendChild(banner);
  }

  // quick search
  var qs = el("input", "search-inp home-search");
  qs.type = "search"; qs.placeholder = "Quick search: chapter, subject, class…";
  qs.setAttribute("aria-label", "Quick search");
  qs.onkeydown = function (e) {
    if (e.key === "Enter") { S.q = qs.value; go("library"); }
  };
  V.appendChild(qs);

  // daily goal
  var goalN = D.goal || 1;
  var doneToday = ((D.activity || {})[todayStr()] || {}).chapters || 0;
  var gw = el("div", "goal-widget");
  gw.appendChild(el("span", null, "Daily goal: " + Math.min(doneToday, goalN) + "/" + goalN + " chapters"));
  var gb = el("div", "progressbar"); var gf = el("div", "fill");
  gf.style.width = Math.min(100, Math.round(100 * doneToday / goalN)) + "%";
  gb.appendChild(gf); gw.appendChild(gb);
  if (doneToday >= goalN) gw.appendChild(el("span", "goal-met", "Goal met - great work!"));
  V.appendChild(gw);

  // due revision reminders
  var due = (D.reminders || []).filter(function (r) { return !r.done && r.date <= todayStr(); });
  if (due.length) {
    var rb = el("div", "reminder-banner");
    rb.appendChild(el("b", null, "Revision reminders due (" + due.length + ")"));
    due.forEach(function (r) {
      var c = chap(r.chapId);
      var line = el("div", "rem-line");
      line.appendChild(el("span", null, (c ? "Ch " + c.ch + " " + c.title : "Chapter") + (r.note ? " - " + r.note : "")));
      var row2 = el("span", "btns");
      var rev = el("button", "btn small", "Revise"); rev.type = "button";
      rev.onclick = function () { if (c) openReader(c.id); };
      var doneB = el("button", "btn ghost small", "Done"); doneB.type = "button";
      doneB.onclick = function () { r.done = true; save(LS.reminders, D.reminders); render(); };
      row2.appendChild(rev); row2.appendChild(doneB);
      line.appendChild(row2);
      rb.appendChild(line);
    });
    V.appendChild(rb);
  }

  // stats strip
  var stats = el("div", "stats");
  [["Chapters", S.chapters.length], ["Progress", progressPct() + "%"],
   ["Day streak", streakDays()], ["Bookmarks", Object.keys(D.bm).length],
   ["XP", D.xp || 0], ["Badges", Object.keys(D.badges || {}).length]].forEach(function (p) {
    var s = el("div", "stat"); s.appendChild(el("b", null, String(p[1]))); s.appendChild(el("span", null, p[0]));
    stats.appendChild(s);
  });
  V.appendChild(stats);

  // latest announcement
  if (S.announcements.length) {
    var a = S.announcements[0];
    var an = el("div", "announce");
    an.appendChild(el("b", null, a.title));
    an.appendChild(el("p", null, a.body));
    V.appendChild(an);
  }

  sectionTitle("Recently opened");
  var rec = S.chapters.filter(function (c) { return D.recents.indexOf(c.id) >= 0; })
    .sort(function (a, b) { return D.recents.indexOf(a.id) - D.recents.indexOf(b.id); }).slice(0, 4);
  if (rec.length) V.appendChild(gridOf(rec)); else V.appendChild(emptyNote("Open a chapter and it will show up here."));

  sectionTitle("Latest notes");
  var latest = S.chapters.slice().sort(function (a, b) { return a.added < b.added ? 1 : -1; }).slice(0, 4);
  V.appendChild(gridOf(latest));

  // popular / most downloaded (this device)
  function topBy(map) {
    return S.chapters.filter(function (c) { return map[c.id]; })
      .sort(function (a, b) { return (map[b.id] || 0) - (map[a.id] || 0); }).slice(0, 4);
  }
  var pop = topBy(D.opens || {});
  if (pop.length) { sectionTitle("Popular chapters (this device)"); V.appendChild(gridOf(pop)); }
  var topDl = topBy(D.dlcnt || {});
  if (topDl.length) { sectionTitle("Most downloaded (this device)"); V.appendChild(gridOf(topDl)); }

  // random picks
  var rr = el("div", "btns wrap rand-row");
  var rc = el("button", "btn ghost", "Surprise me: random chapter"); rc.type = "button";
  rc.onclick = function () {
    var c = S.chapters[Math.floor(Math.random() * S.chapters.length)];
    if (c) openReader(c.id);
  };
  var rq = el("button", "btn ghost", "Random quiz challenge"); rq.type = "button";
  rq.onclick = function () { startExam(); };
  rr.appendChild(rc); rr.appendChild(rq);
  V.appendChild(rr);

  sectionTitle("Browse by class");
  var cls = el("div", "classrow");
  [10, 9, 8].forEach(function (n) {
    var chip = el("button", "chip big", "Class " + n);
    chip.type = "button";
    chip.onclick = function () { S.filterClass = n; go("library"); };
    cls.appendChild(chip);
  });
  V.appendChild(cls);

  var quote = S.aids.quotes && S.aids.quotes.length ?
    S.aids.quotes[Math.floor(Math.random() * S.aids.quotes.length)] : null;
  if (quote) { var q = el("div", "quote"); q.textContent = "“" + quote + "”"; V.appendChild(q); }
}

function sectionTitle(t) { V.appendChild(el("h2", "section-title", t)); }
function gridOf(list) {
  var g = el("div", "grid");
  list.forEach(function (c) { g.appendChild(card(c)); });
  return g;
}
function emptyNote(t) { return el("p", "empty", t); }
