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
  [11, 10, 9, 8].forEach(function (n) {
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

/* ---------- library / search / classes ---------- */
function filterBar() {
  var bar = el("div", "filterbar");
  var inp = el("input", "search-inp");
  inp.type = "search"; inp.placeholder = "Search chapters…"; inp.value = S.q || "";
  inp.setAttribute("aria-label", "Search chapters");
  inp.oninput = function () { S.q = inp.value; renderList(); };
  bar.appendChild(inp);
  var clsSel = el("select", "sel");
  clsSel.innerHTML = '<option value="">All classes</option><option>11</option><option>10</option><option>9</option><option>8</option>';
  clsSel.value = S.filterClass || "";
  clsSel.onchange = function () { S.filterClass = clsSel.value || null; renderList(); };
  bar.appendChild(clsSel);
  var subSel = el("select", "sel");
  subSel.innerHTML = '<option value="">All subjects</option><option>Physics</option><option>Science</option><option>Mathematics</option>';
  subSel.value = S.filterSub || "";
  subSel.onchange = function () { S.filterSub = subSel.value || null; renderList(); };
  bar.appendChild(subSel);
  var sort = el("select", "sel");
  sort.innerHTML = '<option value="ch">By chapter</option><option value="new">Newest</option>' +
    '<option value="az">A–Z</option><option value="size">Size</option><option value="pages">Pages</option>';
  sort.value = S.sort || "ch";
  sort.onchange = function () { S.sort = sort.value; renderList(); };
  bar.appendChild(sort);
  return bar;
}
function filteredChapters() {
  var list = S.chapters.slice();
  if (S.filterClass) list = list.filter(function (c) { return String(c.cls) === String(S.filterClass); });
  if (S.filterSub) list = list.filter(function (c) { return c.subject === S.filterSub; });
  if (S.q) {
    var q = S.q.toLowerCase();
    list = list.filter(function (c) {
      return (c.title + " " + c.subject + " class " + c.cls + " chapter " + c.ch).toLowerCase().indexOf(q) >= 0;
    });
  }
  var k = S.sort || "ch";
  if (k === "new") list.sort(function (a, b) { return a.added < b.added ? 1 : -1; });
  else if (k === "az") list.sort(function (a, b) { return a.title < b.title ? -1 : 1; });
  else if (k === "size") list.sort(function (a, b) { return b.size_kb - a.size_kb; });
  else if (k === "pages") list.sort(function (a, b) { return (b.pages || 0) - (a.pages || 0); });
  else list.sort(function (a, b) { return b.cls - a.cls || (a.subject < b.subject ? -1 : 1) || a.ch - b.ch; });
  return list;
}
function renderList() {
  var old = $("libList"); if (old) old.remove();
  var list = filteredChapters();
  var holder = el("div"); holder.id = "libList";
  holder.appendChild(list.length ? gridOf(list) : emptyNote("No chapters match."));
  V.appendChild(holder);
}
function viewLibrary() {
  clearView();
  sectionTitle("Notes Library");
  V.appendChild(filterBar());
  renderList();
  if (S.zips["all-notes"]) {
    var p = el("p", "ziprow");
    var a = el("a", "btn ghost", "Download all notes (ZIP)");
    a.href = S.zips["all-notes"]; a.setAttribute("download", "");
    p.appendChild(a); V.appendChild(p);
  }
}
function viewSearch() {
  clearView();
  sectionTitle("Search");
  V.appendChild(filterBar());
  renderList();
  var inp = V.querySelector(".search-inp"); if (inp) inp.focus();
}
function viewClasses() {
  clearView();
  sectionTitle("Classes");
  [11, 10, 9, 8].forEach(function (n) {
    var subs = {};
    S.chapters.forEach(function (c) { if (c.cls === n) subs[c.subject] = (subs[c.subject] || 0) + 1; });
    var box = el("div", "card classcard");
    box.appendChild(el("h3", null, "Class " + n));
    var keys = Object.keys(subs);
    box.appendChild(el("div", "meta", keys.length ?
      keys.map(function (s) { return s + ": " + subs[s] + " chapter" + (subs[s] > 1 ? "s" : ""); }).join(" · ") :
      "Notes coming soon"));
    var b = el("button", "btn", "Open");
    b.type = "button";
    b.onclick = function () { S.filterClass = n; S.filterSub = null; go("library"); };
    box.appendChild(b);
    V.appendChild(box);
  });
}

/* ---------- study aids ---------- */
function viewStudy() {
  clearView();
  sectionTitle("Study");
  var tiles = [
    ["Revision points", "aids", "Quick bullet revision per chapter"],
    ["Key points & definitions", "aids", "Must-know terms"],
    ["Important questions", "aids", "Sample questions for practice"],
    ["Formula sheet", "aids", "Class 10 Mathematics formulas"],
    ["Practice quiz", "quiz", "Sample MCQs with explanations"],
    ["Revision reminders", "reminders", "Plan what to revise and when"],
    ["Downloads", "downloads", "PDFs and ZIP bundles"]
  ];
  var g = el("div", "grid");
  tiles.forEach(function (t) {
    var c = el("button", "card tile");
    c.type = "button";
    c.appendChild(el("h3", null, t[0]));
    c.appendChild(el("div", "meta", t[2]));
    c.onclick = function () { S.aidTab = t[0]; go(t[1]); };
    g.appendChild(c);
  });
  V.appendChild(g);
}
function viewAids() {
  clearView();
  sectionTitle("Study Aids");
  var tabs = el("div", "tabs");
  ["Revision", "Key points", "Questions", "Formulas"].forEach(function (t) {
    var b = el("button", "tab" + (S.aidTab === t ? " active" : ""), t);
    b.type = "button";
    b.onclick = function () { S.aidTab = t; render(); };
    tabs.appendChild(b);
  });
  if (!S.aidTab || ["Revision", "Key points", "Questions", "Formulas"].indexOf(S.aidTab) < 0) S.aidTab = "Revision";
  V.appendChild(tabs);
  var note = el("p", "sample-note", "Sample study material prepared for practice.");
  V.appendChild(note);
  var box = el("div", "aidbox");

  if (S.aidTab === "Formulas") {
    var f = S.aids.formulas || [];
    if (!f.length) box.appendChild(emptyNote("Formula sheet coming soon."));
    f.forEach(function (grp) {
      box.appendChild(el("h3", null, grp.topic));
      var ul = el("ul", "aidlist");
      grp.items.forEach(function (it) { ul.appendChild(el("li", null, it)); });
      box.appendChild(ul);
    });
  } else {
    var key = S.aidTab === "Revision" ? "revision" : S.aidTab === "Key points" ? "keypoints" : "important";
    var any = false;
    S.chapters.forEach(function (c) {
      var aid = (S.aids.byChap || {})[c.id]; if (!aid || !aid[key] || !aid[key].length) return;
      any = true;
      box.appendChild(el("h3", null, "Ch " + c.ch + ": " + c.title));
      var ul = el("ul", "aidlist");
      aid[key].forEach(function (it) { ul.appendChild(el("li", null, it)); });
      box.appendChild(ul);
    });
    if (!any) box.appendChild(emptyNote("Coming soon for these chapters."));
  }
  V.appendChild(box);
}

/* ---------- revision reminders ---------- */
function viewReminders() {
  clearView();
  sectionTitle("Revision Reminders");
  V.appendChild(el("p", "sample-note", "Reminders are stored on this device and show on your home screen when due (no push notifications without a server)."));
  var form = el("div", "card");
  form.appendChild(el("h3", null, "New reminder"));
  var chapSel = el("select", "sel");
  S.chapters.forEach(function (c) {
    var o = el("option"); o.value = c.id; o.textContent = "Ch " + c.ch + " " + c.title;
    chapSel.appendChild(o);
  });
  var dateInp = el("input", "sel"); dateInp.type = "date";
  dateInp.value = todayStr();
  dateInp.setAttribute("aria-label", "Reminder date");
  var noteInp = el("input", "search-inp"); noteInp.type = "text";
  noteInp.placeholder = "Note (optional, e.g. revise equations)";
  noteInp.setAttribute("aria-label", "Reminder note");
  var add = el("button", "btn", "Add reminder"); add.type = "button";
  add.onclick = function () {
    if (!chapSel.value || !dateInp.value) { toast("Pick a chapter and date"); return; }
    D.reminders = D.reminders || [];
    D.reminders.push({ id: Date.now(), chapId: chapSel.value, date: dateInp.value, note: noteInp.value.trim(), done: false });
    save(LS.reminders, D.reminders);
    toast("Reminder added"); render();
  };
  form.appendChild(chapSel); form.appendChild(dateInp); form.appendChild(noteInp); form.appendChild(add);
  V.appendChild(form);
  var list = (D.reminders || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  sectionTitle("Upcoming");
  var up = list.filter(function (r) { return !r.done; });
  if (!up.length) V.appendChild(emptyNote("No pending reminders."));
  else {
    var ul = el("ul", "histlist");
    up.forEach(function (r) {
      var c = chap(r.chapId);
      var li = el("li");
      li.appendChild(el("span", null, r.date + " · " + (c ? "Ch " + c.ch + " " + c.title : "?") + (r.note ? " - " + r.note : "")));
      var row = el("span", "btns");
      var db = el("button", "btn ghost small", "Done"); db.type = "button";
      db.onclick = function () { r.done = true; save(LS.reminders, D.reminders); render(); };
      var xb = el("button", "btn ghost small", "Delete"); xb.type = "button";
      xb.onclick = function () {
        D.reminders = D.reminders.filter(function (x) { return x.id !== r.id; });
        save(LS.reminders, D.reminders); render();
      };
      row.appendChild(db); row.appendChild(xb);
      li.appendChild(row);
      ul.appendChild(li);
    });
    V.appendChild(ul);
  }
}

/* ---------- PDF reader (pdf.js) ---------- */
var pdfjsReady = null;
function ensurePdfjs() {
  if (pdfjsReady) return pdfjsReady;
  pdfjsReady = new Promise(function (res, rej) {
    var s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    s.onload = function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      res();
    };
    s.onerror = rej;
    document.head.appendChild(s);
  });
  return pdfjsReady;
}
function openReader(id) {
  var c = chap(id); if (!c) return;
  addRecent(id); bumpStreak(); countOpen(id);
  var R = { chap: c, doc: null, page: (D.read[id] && D.read[id].page) || 1, zoom: D.settings.zoom || 1.4, fit: null, task: null };
  S.reader = R;
  $("readerTitle").textContent = "Ch " + c.ch + ": " + c.title;
  $("readerModal").classList.add("open");
  document.body.classList.add("noscroll");
  ensurePdfjs().then(function () {
    return window.pdfjsLib.getDocument(c.file).promise;
  }).then(function (doc) {
    R.doc = doc;
    if (R.page > doc.numPages) R.page = doc.numPages;
    renderPage();
  }).catch(function () {
    toast("Could not load PDF - try Download instead.");
  });
}
function closeReader() {
  var R = S.reader;
  if (R && R.task) { try { R.task.cancel(); } catch (e) {} }
  if (R && R.doc) { try { R.doc.destroy(); } catch (e) {} }
  S.reader = null;
  $("readerModal").classList.remove("open");
  document.body.classList.remove("noscroll");
}
function renderPage() {
  var R = S.reader; if (!R || !R.doc) return;
  if (R.task) { try { R.task.cancel(); } catch (e) {} }
  R.doc.getPage(R.page).then(function (page) {
    var canvas = $("pdfCanvas");
    var base = page.getViewport({ scale: 1 });
    var scale = R.zoom;
    if (R.fit === "width") scale = (canvas.parentNode.clientWidth - 16) / base.width;
    if (R.fit === "page") scale = Math.min((canvas.parentNode.clientWidth - 16) / base.width,
      (window.innerHeight - 140) / base.height);
    var vp = page.getViewport({ scale: scale * (window.devicePixelRatio || 1) });
    canvas.width = vp.width; canvas.height = vp.height;
    canvas.style.width = (vp.width / (window.devicePixelRatio || 1)) + "px";
    var ctx = canvas.getContext("2d");
    R.task = page.render({ canvasContext: ctx, viewport: vp });
    return R.task.promise;
  }).then(function () {
    var R2 = S.reader; if (!R2) return;
    $("pageInfo").textContent = "Page " + R2.page + " / " + R2.doc.numPages;
    $("pageJump").value = R2.page;
    D.read[R2.chap.id] = { page: R2.page, ts: Date.now() };
    save(LS.read, D.read);
  }).catch(function (e) {
    if (e && e.name === "RenderingCancelledException") return;
  });
}
function bindReader() {
  $("readerClose").onclick = closeReader;
  $("prevPage").onclick = function () { var R = S.reader; if (R && R.page > 1) { R.page--; renderPage(); } };
  $("nextPage").onclick = function () { var R = S.reader; if (R && R.page < R.doc.numPages) { R.page++; renderPage(); } };
  $("zoomIn").onclick = function () { var R = S.reader; if (R) { R.fit = null; R.zoom = Math.min(4, R.zoom + 0.2); D.settings.zoom = R.zoom; save(LS.settings, D.settings); renderPage(); } };
  $("zoomOut").onclick = function () { var R = S.reader; if (R) { R.fit = null; R.zoom = Math.max(0.4, R.zoom - 0.2); D.settings.zoom = R.zoom; save(LS.settings, D.settings); renderPage(); } };
  $("fitWidth").onclick = function () { var R = S.reader; if (R) { R.fit = "width"; renderPage(); } };
  $("fitPage").onclick = function () { var R = S.reader; if (R) { R.fit = "page"; renderPage(); } };
  $("pageJump").onchange = function () {
    var R = S.reader; if (!R) return;
    var p = parseInt($("pageJump").value, 10);
    if (p >= 1 && p <= R.doc.numPages) { R.page = p; renderPage(); }
  };
  $("readerBookmark").onclick = function () { var R = S.reader; if (R) toggleBookmark(R.chap.id); };
  $("readerDownload").onclick = function () {
    var R = S.reader; if (!R) return;
    var a = el("a"); a.href = R.chap.url; a.setAttribute("download", "");
    document.body.appendChild(a); a.click(); a.remove();
  };
  $("readerShare").onclick = function () {
    var R = S.reader; if (!R) return;
    var text = "Class " + R.chap.cls + " " + R.chap.subject + " Ch " + R.chap.ch + ": " + R.chap.title + " (free PDF notes)";
    if (navigator.share) navigator.share({ title: R.chap.title, text: text, url: R.chap.url }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(R.chap.url).then(function () { toast("Link copied"); });
  };
  $("readerPrint").onclick = function () {
    var R = S.reader; if (!R) return;
    var w = window.open(R.chap.url, "_blank");
    toast("PDF opened - use the browser print option");
  };
  $("readerFull").onclick = function () {
    var m = $("readerModal");
    if (document.fullscreenElement) document.exitFullscreen();
    else if (m.requestFullscreen) m.requestFullscreen();
  };
  document.addEventListener("keydown", function (e) {
    if (!S.reader) return;
    if (e.key === "Escape") closeReader();
    if (e.key === "ArrowLeft") $("prevPage").click();
    if (e.key === "ArrowRight") $("nextPage").click();
    if (e.key === "+" || e.key === "=") $("zoomIn").click();
    if (e.key === "-") $("zoomOut").click();
    if (e.key === "f" || e.key === "F") $("readerFull").click();
    if (e.key === "b" || e.key === "B") $("readerBookmark").click();
  });
}

/* ---------- quiz ---------- */
function startQuiz(id) {
  var qs = (S.mcq[id] || []).slice();
  if (!qs.length) { toast("Sample quiz for this chapter is coming soon"); return; }
  if ((D.settings.quizOrder || "seq") === "random") qs.sort(function () { return Math.random() - 0.5; });
  S.quiz = { chap: chap(id), qs: qs, i: 0, ans: {}, review: {}, done: false,
    deadline: D.settings.timer ? Date.now() + qs.length * 60000 : null };
  if (S.view === "quiz") render(); else go("quiz");
}
function startExam() {
  var all = [];
  S.chapters.forEach(function (c) {
    (S.mcq[c.id] || []).forEach(function (q) { all.push(Object.assign({ from: c.title }, q)); });
  });
  if (!all.length) { toast("No sample questions available yet"); return; }
  all.sort(function () { return Math.random() - 0.5; });
  var qs = all.slice(0, Math.min(10, all.length));
  S.quiz = { chap: { id: "__exam__", title: "Exam Preparation Mode (mixed)", ch: "-" }, qs: qs, i: 0,
    ans: {}, review: {}, done: false, exam: true, deadline: Date.now() + qs.length * 60000 };
  toast("Exam mode: " + qs.length + " mixed questions, " + qs.length + " minutes");
  if (S.view === "quiz") render(); else go("quiz");
}
function quizTimerTick() {
  var Q = S.quiz;
  if (!Q || Q.done || !Q.deadline) return;
  var left = Math.max(0, Math.round((Q.deadline - Date.now()) / 1000));
  var t = $("quizTimer");
  if (t) t.textContent = "Time left: " + Math.floor(left / 60) + ":" + ("0" + (left % 60)).slice(-2);
  if (left <= 0) { toast("Time up - submitting"); finishQuiz(); }
}
setInterval(quizTimerTick, 1000);
function viewQuiz() {
  clearView();
  var Q = S.quiz;
  if (!Q) {
    sectionTitle("Practice Quiz");
    V.appendChild(el("p", "sample-note", "Sample MCQs for self-practice, with explanations. Pick a chapter:"));
    var ex = el("button", "btn big exam-btn", "Exam Preparation Mode - 10 mixed questions, timed");
    ex.type = "button"; ex.onclick = startExam;
    V.appendChild(ex);
    var g = el("div", "grid");
    S.chapters.forEach(function (c) {
      var has = (S.mcq[c.id] || []).length;
      var cardB = el("div", "card");
      cardB.appendChild(el("h3", null, "Ch " + c.ch + ": " + c.title));
      cardB.appendChild(el("div", "meta", has ? has + " sample questions" : "Quiz coming soon"));
      if (D.quiz[c.id] != null) cardB.appendChild(el("div", "meta", "Best score: " + D.quiz[c.id] + "/" + has));
      var b = el("button", "btn", has ? "Start quiz" : "Not ready");
      b.type = "button"; b.disabled = !has;
      b.onclick = function () { startQuiz(c.id); };
      cardB.appendChild(b);
      g.appendChild(cardB);
    });
    V.appendChild(g);
    var hist = (D.quizhist || []).slice(0, 5);
    if (hist.length) {
      sectionTitle("Recent attempts");
      var ul = el("ul", "histlist");
      hist.forEach(function (h) {
        var name = h.id === "__exam__" ? "Exam mode" : (chap(h.id) ? chap(h.id).title : h.id);
        ul.appendChild(el("li", null, h.date + " · " + name + " · " + h.score + "/" + h.total));
      });
      V.appendChild(ul);
    }
    return;
  }
  if (Q.done) { renderQuizResult(); return; }
  var q = Q.qs[Q.i];
  var head = el("div", "quiz-head");
  head.appendChild(el("b", null, Q.chap.title));
  var metaBits = "Q " + (Q.i + 1) + " of " + Q.qs.length + (q.level ? " · " + q.level : "") + (q.from ? " · " + q.from : "");
  head.appendChild(el("span", "meta", metaBits));
  if (Q.deadline) head.appendChild(el("span", "meta timer", ""));
  V.appendChild(head);
  if (Q.deadline) { var ts = el("div", "meta"); ts.id = "quizTimer"; V.appendChild(ts); quizTimerTick(); }
  var bar = el("div", "progressbar");
  var fill = el("div", "fill"); fill.style.width = Math.round(100 * Q.i / Q.qs.length) + "%";
  bar.appendChild(fill); V.appendChild(bar);
  // question palette
  var pal = el("div", "qpal");
  Q.qs.forEach(function (_, idx) {
    var pb = el("button", "qp" + (idx === Q.i ? " cur" : "") + (Q.ans[idx] != null ? " answered" : "") + (Q.review[idx] ? " flagged" : ""), String(idx + 1));
    pb.type = "button";
    pb.onclick = function () { Q.i = idx; render(); };
    pal.appendChild(pb);
  });
  V.appendChild(pal);
  V.appendChild(el("h2", "quiz-q", q.q));
  var opts = el("div", "opts");
  q.options.forEach(function (opt, idx) {
    var b = el("button", "opt" + (Q.ans[Q.i] === idx ? " picked" : ""), opt);
    b.type = "button";
    b.onclick = function () { Q.ans[Q.i] = idx; render(); };
    opts.appendChild(b);
  });
  V.appendChild(opts);
  var row = el("div", "btns wrap quiz-nav");
  var prev = el("button", "btn ghost", "Previous"); prev.type = "button";
  prev.disabled = Q.i === 0;
  prev.onclick = function () { if (Q.i > 0) { Q.i--; render(); } };
  var flag = el("button", "btn ghost" + (Q.review[Q.i] ? " sel" : ""), Q.review[Q.i] ? "Unmark review" : "Mark for review");
  flag.type = "button";
  flag.onclick = function () { Q.review[Q.i] = !Q.review[Q.i]; render(); };
  row.appendChild(prev); row.appendChild(flag);
  if (Q.i + 1 < Q.qs.length) {
    var next = el("button", "btn", "Next"); next.type = "button";
    next.onclick = function () { Q.i++; render(); };
    row.appendChild(next);
  } else {
    var sub = el("button", "btn", "Submit quiz"); sub.type = "button";
    sub.onclick = function () {
      var unanswered = Q.qs.length - Object.keys(Q.ans).length;
      var msg = unanswered ? unanswered + " question(s) unanswered. Submit anyway?" : "Submit quiz?";
      if (confirm(msg)) finishQuiz();
    };
    row.appendChild(sub);
  }
  V.appendChild(row);
}
function finishQuiz() {
  var Q = S.quiz;
  Q.score = 0;
  Q.qs.forEach(function (q, i) { if (Q.ans[i] === q.answer) Q.score++; });
  Q.done = true;
  var id = Q.chap.id;
  if (!Q.exam) {
    if (D.quiz[id] == null || Q.score > D.quiz[id]) { D.quiz[id] = Q.score; save(LS.quiz, D.quiz); }
  }
  D.quizhist = D.quizhist || [];
  D.quizhist.unshift({ id: id, score: Q.score, total: Q.qs.length, date: todayStr() });
  D.quizhist = D.quizhist.slice(0, 20); save(LS.quizhist, D.quizhist);
  bumpStreak(); logActivity("quiz");
  awardXP(Q.score * 10, "Quiz done: +" + (Q.score * 10) + " XP");
  checkBadges();
  render();
}
function renderQuizResult() {
  var Q = S.quiz;
  clearView();
  sectionTitle("Quiz result");
  var pct = Math.round(100 * Q.score / Q.qs.length);
  var res = el("div", "card result");
  res.appendChild(el("h3", null, Q.chap.title));
  res.appendChild(el("div", "scorebig", Q.score + " / " + Q.qs.length + " (" + pct + "%)"));
  res.appendChild(el("p", "meta", pct >= 80 ? "Excellent work!" : pct >= 50 ? "Good - revise the tricky ones below." : "Keep practicing - review the chapter and retry."));
  V.appendChild(res);
  sectionTitle("Review all answers");
  Q.qs.forEach(function (q, i) {
    var mine = Q.ans[i];
    var okAns = mine === q.answer;
    var cardR = el("div", "card review-card " + (okAns ? "ok" : "bad"));
    cardR.appendChild(el("b", null, "Q" + (i + 1) + ". " + q.q));
    cardR.appendChild(el("div", "meta", "Your answer: " + (mine != null ? q.options[mine] : "(skipped)")));
    if (!okAns) cardR.appendChild(el("div", "meta right-ans", "Correct answer: " + q.options[q.answer]));
    if (q.why) cardR.appendChild(el("div", "explain", q.why));
    V.appendChild(cardR);
  });
  var row = el("div", "btns wrap");
  if (!Q.exam) {
    var again = el("button", "btn", "Retake quiz"); again.type = "button";
    again.onclick = function () { startQuiz(Q.chap.id); };
    row.appendChild(again);
    var read = el("button", "btn ghost", "Revise chapter"); read.type = "button";
    read.onclick = function () { openReader(Q.chap.id); };
    row.appendChild(read);
  } else {
    var againE = el("button", "btn", "New exam round"); againE.type = "button";
    againE.onclick = startExam;
    row.appendChild(againE);
  }
  var done = el("button", "btn ghost", "Back to quizzes"); done.type = "button";
  done.onclick = function () { S.quiz = null; render(); };
  row.appendChild(done);
  V.appendChild(row);
}

/* ---------- progress ---------- */
function viewProgress() {
  clearView();
  sectionTitle("My Progress");
  var doneC = 0, progC = 0;
  S.chapters.forEach(function (c) {
    var st = statusOf(c.id);
    if (st === "done") doneC++; else if (st === "progress") progC++;
  });
  var stats = el("div", "stats");
  [["Overall", progressPct() + "%"], ["Completed", doneC + "/" + S.chapters.length],
   ["In progress", progC], ["Not started", S.chapters.length - doneC - progC],
   ["Day streak", streakDays()], ["XP", D.xp || 0]].forEach(function (p) {
    var s2 = el("div", "stat"); s2.appendChild(el("b", null, String(p[1]))); s2.appendChild(el("span", null, p[0]));
    stats.appendChild(s2);
  });
  V.appendChild(stats);
  var bar = el("div", "progressbar big");
  var fill = el("div", "fill"); fill.style.width = progressPct() + "%";
  bar.appendChild(fill); V.appendChild(bar);

  // weekly activity
  sectionTitle("Weekly activity");
  var week = el("div", "weekbars");
  var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  for (var dOff = 6; dOff >= 0; dOff--) {
    var d = new Date(Date.now() - dOff * 864e5);
    var key = d.toISOString().slice(0, 10);
    var a = (D.activity || {})[key] || { chapters: 0, quizzes: 0 };
    var n = a.chapters + a.quizzes;
    var col = el("div", "daycol");
    var barEl = el("div", "daybar");
    barEl.style.height = Math.min(100, n * 25) + "%";
    barEl.title = n + " activities";
    col.appendChild(barEl);
    col.appendChild(el("span", "meta", days[d.getDay()]));
    week.appendChild(col);
  }
  V.appendChild(week);

  // monthly study calendar
  sectionTitle("Study calendar");
  var off = S.calOffset || 0;
  var now = new Date();
  var base = new Date(now.getFullYear(), now.getMonth() + off, 1);
  var mName = base.toLocaleString("en", { month: "long", year: "numeric" });
  var cHead = el("div", "cal-head");
  var prevM = el("button", "btn ghost small", "< Prev"); prevM.type = "button";
  prevM.onclick = function () { S.calOffset = off - 1; render(); };
  var nextM = el("button", "btn ghost small", "Next >"); nextM.type = "button";
  nextM.disabled = off >= 0;
  nextM.onclick = function () { S.calOffset = off + 1; render(); };
  cHead.appendChild(prevM); cHead.appendChild(el("b", null, mName)); cHead.appendChild(nextM);
  V.appendChild(cHead);
  var cal = el("div", "cal");
  ["S", "M", "T", "W", "T", "F", "S"].forEach(function (d) {
    cal.appendChild(el("span", "cal-dow", d));
  });
  var firstDow = base.getDay();
  var daysIn = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  for (var e2 = 0; e2 < firstDow; e2++) cal.appendChild(el("span", "cal-cell emptyc"));
  for (var dd = 1; dd <= daysIn; dd++) {
    var key = base.getFullYear() + "-" + ("0" + (base.getMonth() + 1)).slice(-2) + "-" + ("0" + dd).slice(-2);
    var a2 = (D.activity || {})[key];
    var n2 = a2 ? (a2.chapters || 0) + (a2.quizzes || 0) : 0;
    var cell = el("span", "cal-cell" + (n2 ? " active" : "") + (key === todayStr() ? " today" : ""), String(dd));
    if (n2) cell.title = n2 + " study activities" + (a2.min ? ", " + a2.min + " min" : "");
    cal.appendChild(cell);
  }
  V.appendChild(cal);

  // subject + class progress
  var subj = {};
  S.chapters.forEach(function (c) {
    ["Class " + c.cls + " " + c.subject, "Class " + c.cls].forEach(function (k) {
      if (!subj[k]) subj[k] = { total: 0, done: 0 };
      subj[k].total++; if (isStudied(c.id)) subj[k].done++;
    });
  });
  Object.keys(subj).forEach(function (k) {
    var s3 = subj[k], pct = s3.total ? Math.round(100 * s3.done / s3.total) : 0;
    var row = el("div", "subjrow");
    row.appendChild(el("span", null, k));
    var b2 = el("div", "progressbar"); var f2 = el("div", "fill"); f2.style.width = pct + "%";
    b2.appendChild(f2); row.appendChild(b2);
    row.appendChild(el("span", "meta", s3.done + "/" + s3.total));
    V.appendChild(row);
  });

  // badges
  sectionTitle("Achievements");
  var bg = el("div", "badge-grid");
  BADGES.forEach(function (b) {
    var earned = (D.badges || {})[b[0]];
    var chip = el("div", "badge-chip" + (earned ? " earned" : ""));
    chip.appendChild(el("b", null, b[1]));
    chip.appendChild(el("span", "meta", earned ? "Earned " + earned : "Locked"));
    bg.appendChild(chip);
  });
  V.appendChild(bg);

  // weak topics
  sectionTitle("Weak topics (quiz score below 60%)");
  var weak = Object.keys(D.quiz).filter(function (id) {
    var tot = (S.mcq[id] || []).length;
    return tot && D.quiz[id] / tot < 0.6 && chap(id);
  });
  if (!weak.length) V.appendChild(emptyNote("No weak topics yet - take a quiz to find yours."));
  else {
    var wul = el("ul", "histlist");
    weak.forEach(function (id) {
      var li = el("li");
      li.appendChild(el("span", null, chap(id).title + " · best " + D.quiz[id] + "/" + (S.mcq[id] || []).length + " "));
      var rb = el("button", "btn ghost small", "Revise"); rb.type = "button";
      rb.onclick = function () { openReader(id); };
      li.appendChild(rb);
      wul.appendChild(li);
    });
    V.appendChild(wul);
  }

  // quiz scores
  sectionTitle("Quiz best scores");
  var keys = Object.keys(D.quiz);
  if (!keys.length) V.appendChild(emptyNote("Take a quiz to see scores here."));
  else {
    var ul = el("ul", "histlist");
    keys.forEach(function (id) {
      var c = chap(id);
      ul.appendChild(el("li", null, (c ? c.title : id) + " · best " + D.quiz[id] + "/" + (S.mcq[id] || []).length));
    });
    V.appendChild(ul);
  }

  // reading history
  sectionTitle("Reading history");
  var hist = (D.hist || []).slice(0, 10);
  if (!hist.length) V.appendChild(emptyNote("No reading history yet."));
  else {
    var hu = el("ul", "histlist");
    hist.forEach(function (h) {
      var c = chap(h.id); if (!c) return;
      hu.appendChild(el("li", null, new Date(h.ts).toLocaleDateString() + " · Ch " + c.ch + " " + c.title +
        (D.read[h.id] ? " (page " + D.read[h.id].page + ")" : "")));
    });
    V.appendChild(hu);
  }
  var clr = el("button", "btn danger", "Clear history"); clr.type = "button";
  clr.onclick = function () {
    if (confirm("Clear reading history and continue-reading positions?")) {
      D.hist = []; save(LS.hist, D.hist);
      D.read = {}; save(LS.read, D.read);
      D.recents = []; save(LS.recents, D.recents);
      render();
    }
  };
  V.appendChild(clr);
}

/* ---------- bookmarks ---------- */
function viewBookmarks() {
  clearView();
  sectionTitle("Bookmarks");
  var list = S.chapters.filter(function (c) { return D.bm[c.id]; });
  if (!list.length) V.appendChild(emptyNote("No bookmarks yet. Tap ★ on any chapter to save it here."));
  else V.appendChild(gridOf(list));
}

/* ---------- downloads ---------- */
function viewDownloads() {
  clearView();
  sectionTitle("Downloads");
  // selected chapters bulk download
  var selBox = el("div", "card");
  selBox.appendChild(el("h3", null, "Download selected chapters"));
  var pickRow = el("div", "pickrow");
  S.chapters.forEach(function (c) {
    var lab = el("label", "pick");
    var cb = el("input"); cb.type = "checkbox"; cb.value = c.id;
    lab.appendChild(cb);
    lab.appendChild(el("span", null, "Ch " + c.ch + " " + c.title));
    pickRow.appendChild(lab);
  });
  selBox.appendChild(pickRow);
  var dlSel = el("button", "btn", "Download selected"); dlSel.type = "button";
  dlSel.onclick = function () {
    var ids = Array.prototype.slice.call(pickRow.querySelectorAll("input:checked")).map(function (x) { return x.value; });
    if (!ids.length) { toast("Select at least one chapter"); return; }
    if (ids.length > 5 && !confirm(ids.length + " files will download one after another. Continue?")) return;
    ids.forEach(function (id, i) {
      setTimeout(function () {
        var c = chap(id); if (!c) return;
        var a = el("a"); a.href = c.url; a.setAttribute("download", "");
        document.body.appendChild(a); a.click(); a.remove();
        countDownload(id);
      }, i * 900);
    });
    toast("Starting " + ids.length + " download(s)");
  };
  selBox.appendChild(dlSel);
  V.appendChild(selBox);

  sectionTitle("Chapter PDFs");
  V.appendChild(gridOf(S.chapters, { noStudy: true }));

  sectionTitle("Bundles (ZIP)");
  var row = el("div", "btns wrap");
  Object.keys(S.zips).forEach(function (name) {
    var a2 = el("a", "btn ghost", name === "all-notes" ? "All notes" : name.replace(/-/g, " "));
    a2.href = S.zips[name]; a2.setAttribute("download", "");
    row.appendChild(a2);
  });
  V.appendChild(row);
  V.appendChild(el("p", "meta", "ZIPs open with any unzip app on your phone or computer."));

  sectionTitle("Share");
  var shr = el("div", "btns wrap");
  var wa = el("a", "btn ghost", "Share website on WhatsApp");
  wa.href = "https://wa.me/?text=" + encodeURIComponent("Free Class 8-10 Science & Maths PDF notes - DevSpace with Prashant: " + location.origin + location.pathname);
  wa.target = "_blank"; wa.rel = "noopener";
  var copy = el("button", "btn ghost", "Copy website link"); copy.type = "button";
  copy.onclick = function () {
    if (navigator.clipboard) navigator.clipboard.writeText(location.origin + location.pathname).then(function () { toast("Link copied"); });
  };
  shr.appendChild(wa); shr.appendChild(copy);
  V.appendChild(shr);

  sectionTitle("Saved for offline use");
  var offBox = el("div", "aidbox");
  offBox.appendChild(el("p", "meta", "Chapters you have opened in the reader are saved on this device for offline reading (in supported browsers)."));
  var offList = el("ul", "histlist");
  offBox.appendChild(offList);
  V.appendChild(offBox);
  if ("caches" in window) {
    caches.open("dsp-saved-notes").then(function (c) { return c.keys(); }).then(function (keys) {
      var pdfs = keys.map(function (r) { return r.url; }).filter(function (u) { return u.indexOf("/pdfs/") >= 0; });
      offList.innerHTML = "";
      if (!pdfs.length) { offList.appendChild(el("li", null, "No offline notes saved yet. Open a chapter in the reader first.")); return; }
      pdfs.forEach(function (u) {
        var fn = decodeURIComponent(u.split("/").pop());
        var c = S.chapters.filter(function (x) { return u.indexOf(x.file) >= 0; })[0];
        offList.appendChild(el("li", null, (c ? "Ch " + c.ch + " " + c.title : fn) + " · available offline"));
      });
    }).catch(function () {
      offList.innerHTML = ""; offList.appendChild(el("li", null, "Offline list not available in this browser."));
    });
  } else {
    offList.appendChild(el("li", null, "Offline saving is not supported in this browser."));
  }
}

/* ---------- profile / settings ---------- */
function applyFontSize() {
  var f = D.settings.fontSize || "m";
  document.documentElement.style.fontSize = f === "s" ? "14px" : f === "l" ? "18px" : "16px";
}
function viewProfile() {
  clearView();
  sectionTitle("Profile & Settings");
  var p = D.profile || {};
  var box = el("div", "card");
  var av = el("div", "avatar", (p.name || "?").trim().charAt(0).toUpperCase() || "?");
  box.appendChild(av);
  box.appendChild(el("h3", null, "Your name"));
  var inp = el("input", "search-inp"); inp.type = "text"; inp.value = p.name || "";
  inp.placeholder = "e.g. Aarav"; inp.setAttribute("aria-label", "Your name");
  box.appendChild(inp);
  var grid2 = el("div", "btns wrap");
  var clsSel = el("select", "sel");
  clsSel.innerHTML = '<option value="">Your class</option><option>8</option><option>9</option><option>10</option><option>11</option>';
  clsSel.value = p.cls || "";
  var subSel = el("select", "sel");
  subSel.innerHTML = '<option value="">Favourite subject</option><option>Physics</option><option>Science</option><option>Mathematics</option>';
  subSel.value = p.subject || "";
  var goalInp = el("input", "sel"); goalInp.type = "number"; goalInp.min = "1"; goalInp.max = "10";
  goalInp.value = D.goal || 1; goalInp.title = "Daily chapter goal"; goalInp.setAttribute("aria-label", "Daily chapter goal");
  grid2.appendChild(clsSel); grid2.appendChild(subSel); grid2.appendChild(goalInp);
  box.appendChild(grid2);
  var goalTxt = el("input", "search-inp"); goalTxt.type = "text";
  goalTxt.placeholder = "Learning goal (e.g. score 90% in Science)"; goalTxt.value = p.learningGoal || "";
  goalTxt.setAttribute("aria-label", "Learning goal");
  box.appendChild(goalTxt);
  var saveB = el("button", "btn", "Save profile"); saveB.type = "button";
  saveB.onclick = function () {
    D.profile = { name: inp.value.trim(), cls: clsSel.value, subject: subSel.value, learningGoal: goalTxt.value.trim() };
    save(LS.profile, D.profile);
    D.goal = Math.max(1, parseInt(goalInp.value, 10) || 1); save(LS.goal, D.goal);
    toast("Saved");
  };
  box.appendChild(saveB);
  V.appendChild(box);

  var th = el("div", "card");
  th.appendChild(el("h3", null, "Appearance"));
  var row1 = el("div", "btns wrap");
  PALETTES.forEach(function (pal) {
    var b2 = el("button", "btn ghost" + (D.palette === pal[0] ? " sel" : ""), pal[1]);
    b2.type = "button";
    b2.onclick = function () { D.palette = pal[0]; save(LS.palette, D.palette); applyTheme(); render(); };
    row1.appendChild(b2);
  });
  th.appendChild(row1);
  var row1b = el("div", "btns wrap");
  var mode = el("button", "btn ghost", "Mode: " + ((D.theme || "dark") === "dark" ? "Dark" : "Light") + " (tap to switch)");
  mode.type = "button";
  mode.onclick = function () { D.theme = (D.theme || "dark") === "dark" ? "light" : "dark"; save(LS.theme, D.theme); applyTheme(); render(); };
  row1b.appendChild(mode);
  var fs = el("select", "sel");
  fs.innerHTML = '<option value="s">Font: Small</option><option value="m">Font: Medium</option><option value="l">Font: Large</option>';
  fs.value = D.settings.fontSize || "m";
  fs.setAttribute("aria-label", "Font size");
  fs.onchange = function () { D.settings.fontSize = fs.value; save(LS.settings, D.settings); applyFontSize(); };
  row1b.appendChild(fs);
  th.appendChild(row1b);
  V.appendChild(th);

  var st = el("div", "card");
  st.appendChild(el("h3", null, "Quiz settings"));
  var qrow = el("div", "btns wrap");
  var order = el("select", "sel");
  order.innerHTML = '<option value="seq">Questions in order</option><option value="random">Shuffle questions</option>';
  order.value = D.settings.quizOrder || "seq";
  order.onchange = function () { D.settings.quizOrder = order.value; save(LS.settings, D.settings); toast("Saved"); };
  qrow.appendChild(order);
  var timerB = el("button", "btn ghost" + (D.settings.timer ? " sel" : ""), "Quiz timer: " + (D.settings.timer ? "ON" : "OFF"));
  timerB.type = "button";
  timerB.onclick = function () { D.settings.timer = !D.settings.timer; save(LS.settings, D.settings); render(); };
  qrow.appendChild(timerB);
  st.appendChild(qrow);
  V.appendChild(st);

  var bk = el("div", "card");
  bk.appendChild(el("h3", null, "Backup & export"));
  bk.appendChild(el("p", "meta", "Your progress, bookmarks and settings live only in this browser. Export a backup to move devices."));
  var row2 = el("div", "btns wrap");
  var exp = el("button", "btn", "Export backup (JSON)"); exp.type = "button";
  exp.onclick = exportBackup;
  var csv = el("button", "btn ghost", "Export progress (CSV)"); csv.type = "button";
  csv.onclick = exportCSV;
  var imp = el("button", "btn ghost", "Import backup"); imp.type = "button";
  var file = el("input"); file.type = "file"; file.accept = ".json"; file.style.display = "none";
  file.onchange = importBackup;
  imp.onclick = function () { file.click(); };
  row2.appendChild(exp); row2.appendChild(csv); row2.appendChild(imp); row2.appendChild(file);
  bk.appendChild(row2);
  var clearB = el("button", "btn danger", "Reset all my data"); clearB.type = "button";
  clearB.onclick = function () {
    if (confirm("Delete all progress, bookmarks and settings on this device?")) {
      Object.keys(LS).forEach(function (k) { localStorage.removeItem(LS[k]); });
      location.reload();
    }
  };
  bk.appendChild(clearB);
  V.appendChild(bk);
  V.appendChild(el("p", "meta center", "DevSpace with Prashant · Free class notes · Data stays on your device"));
}
function exportCSV() {
  var rows = [["chapter_id", "title", "class", "subject", "status", "best_quiz_score", "quiz_total"]];
  S.chapters.forEach(function (c) {
    rows.push([c.id, c.title, c.cls, c.subject, statusOf(c.id),
      D.quiz[c.id] != null ? D.quiz[c.id] : "", (S.mcq[c.id] || []).length]);
  });
  var csv = rows.map(function (r) {
    return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(",");
  }).join("\n");
  var blob = new Blob([csv], { type: "text/csv" });
  var a = el("a"); a.href = URL.createObjectURL(blob); a.download = "devspace-progress.csv";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  toast("CSV downloaded");
}
function exportBackup() {
  var out = {};
  Object.keys(LS).forEach(function (k) { out[LS[k]] = load(LS[k], null); });
  var blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
  var a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = "devspace-notes-backup.json";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  toast("Backup downloaded");
}
function importBackup(e) {
  var f = e.target.files && e.target.files[0]; if (!f) return;
  var r = new FileReader();
  r.onload = function () {
    try {
      var data = JSON.parse(r.result);
      var ok = 0;
      Object.keys(LS).forEach(function (k) {
        if (data[LS[k]] != null) { localStorage.setItem(LS[k], JSON.stringify(data[LS[k]])); ok++; }
      });
      toast(ok ? "Backup imported - reloading" : "No backup data found in file");
      if (ok) setTimeout(function () { location.reload(); }, 800);
    } catch (err) { toast("That file is not a valid backup"); }
  };
  r.readAsText(f);
}

/* ---------- announcements ---------- */
function viewAnnouncements() {
  clearView();
  sectionTitle("Announcements");
  if (!S.announcements.length) { V.appendChild(emptyNote("No announcements right now.")); return; }
  S.announcements.forEach(function (a) {
    var d = el("div", "announce");
    d.appendChild(el("b", null, a.title));
    d.appendChild(el("p", null, a.body));
    if (a.date) d.appendChild(el("span", "meta", a.date));
    V.appendChild(d);
  });
  save(LS.annSeen, S.announcements[0] && S.announcements[0].id);
  updateAnnBadge();
}
function updateAnnBadge() {
  var seen = load(LS.annSeen, null);
  var hasNew = S.announcements.length && S.announcements[0].id !== seen;
  $("annBadge").classList.toggle("hidden", !hasNew);
}

/* ---------- more sheet (mobile) ---------- */
function openSheet() {
  var sheet = $("moreSheet");
  sheet.innerHTML = "";
  [["Home", "home"], ["Classes", "classes"], ["Notes Library", "library"], ["Practice Quiz", "quiz"],
   ["My Progress", "progress"], ["Study Aids", "aids"], ["Downloads", "downloads"],
   ["Announcements", "announcements"], ["Profile & Settings", "profile"]].forEach(function (it) {
    var b = el("button", "sheet-item", it[0]);
    b.type = "button";
    b.onclick = function () { closeSheet(); go(it[1]); };
    sheet.appendChild(b);
  });
  sheet.classList.add("open");
  $("sheetBackdrop").classList.add("open");
}
function closeSheet() {
  $("moreSheet").classList.remove("open");
  $("sheetBackdrop").classList.remove("open");
}

/* ---------- render dispatch ---------- */
function render() {
  var fns = {
    home: viewHome, library: viewLibrary, search: viewSearch, classes: viewClasses,
    study: viewStudy, aids: viewAids, quiz: viewQuiz, progress: viewProgress,
    bookmarks: viewBookmarks, downloads: viewDownloads, profile: viewProfile,
    announcements: viewAnnouncements, reminders: viewReminders
  };
  (fns[S.view] || viewHome)();
  window.scrollTo(0, 0);
}

/* ---------- boot ---------- */
function boot() {
  D.theme = load(LS.theme, "dark");
  D.palette = load(LS.palette, "charcoal-orange");
  D.read = load(LS.read, {});
  D.studied = load(LS.studied, {});
  D.bm = load(LS.bm, {});
  D.quiz = load(LS.quiz, {});
  D.streak = load(LS.streak, { last: null, count: 0 });
  D.profile = load(LS.profile, {});
  D.settings = load(LS.settings, {});
  D.recents = load(LS.recents, []);
  D.quizhist = load(LS.quizhist, []);
  D.xp = load(LS.xp, 0);
  D.badges = load(LS.badges, {});
  D.goal = load(LS.goal, 1);
  D.dlcnt = load(LS.dlcnt, {});
  D.opens = load(LS.opens, {});
  D.activity = load(LS.activity, {});
  D.hist = load(LS.hist, []);
  D.notes = load(LS.notes, {});
  D.reminders = load(LS.reminders, []);
  applyTheme();
  applyFontSize();
  // study-time ticker: 1 minute per visible minute
  setInterval(function () {
    if (document.visibilityState === "visible") {
      var t = todayStr();
      D.activity[t] = D.activity[t] || { min: 0, chapters: 0, quizzes: 0, downloads: 0 };
      D.activity[t].min = (D.activity[t].min || 0) + 1;
      save(LS.activity, D.activity);
    }
  }, 60000);

  $("themeToggle").onclick = function () {
    D.theme = (D.theme || "dark") === "dark" ? "light" : "dark";
    save(LS.theme, D.theme); applyTheme();
  };
  $("paletteBtn").onclick = function () {
    var i = PALETTES.findIndex(function (p) { return p[0] === D.palette; });
    D.palette = PALETTES[(i + 1) % PALETTES.length][0];
    save(LS.palette, D.palette); applyTheme();
    toast("Theme: " + PALETTES[(i + 1) % PALETTES.length][1]);
  };
  $("annBtn").onclick = function () { go("announcements"); };
  $("sheetBackdrop").onclick = closeSheet;
  document.querySelectorAll(".bottom-nav [data-nav]").forEach(function (b) {
    b.onclick = function () {
      var v = b.getAttribute("data-nav");
      if (v === "more") openSheet(); else go(v);
    };
  });
  bindReader();

  // offline indicator
  function net() { $("offlinePill").classList.toggle("show", !navigator.onLine); }
  window.addEventListener("online", net); window.addEventListener("offline", net); net();

  // PWA
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  Promise.all([
    fetch("data.json").then(function (r) { return r.json(); }),
    fetch("mcq.json").then(function (r) { return r.json(); }).catch(function () { return {}; }),
    fetch("studyaids.json").then(function (r) { return r.json(); }).catch(function () { return {}; }),
    fetch("announcements.json").then(function (r) { return r.json(); }).catch(function () { return []; })
  ]).then(function (rs) {
    S.chapters = rs[0].chapters || [];
    S.zips = rs[0].zips || {};
    S.mcq = rs[1] || {};
    Object.keys(S.mcq).forEach(function (k) {
      S.mcq[k] = (S.mcq[k] || []).map(function (q) {
        return { q: q.q, options: q.options || q.opts || [], answer: q.answer != null ? q.answer : q.a, why: q.why || "", level: q.level || "" };
      });
    });
    var rawAids = rs[2] || {};
    var flist = [];
    Object.keys(rawAids.formulaSheets || {}).forEach(function (k) {
      (rawAids.formulaSheets[k] || []).forEach(function (g) {
        flist.push({ topic: g.topic, items: g.formulas || g.items || [] });
      });
    });
    S.aids = { byChap: rawAids.chapters || {}, formulas: flist, quotes: rawAids.quotes || [] };
    S.announcements = rs[3] || [];
    var sk = $("loadingSk"); if (sk) sk.remove();
    updateAnnBadge();
    checkBadges();
    route();
  }).catch(function () {
    var sk = $("loadingSk"); if (sk) sk.remove();
    V.appendChild(emptyNote("Could not load notes data. Check your connection and reload."));
  });
}
document.addEventListener("DOMContentLoaded", boot);
})();
