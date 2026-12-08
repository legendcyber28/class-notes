
/* ---------- library / search / classes ---------- */
function filterBar() {
  var bar = el("div", "filterbar");
  var inp = el("input", "search-inp");
  inp.type = "search"; inp.placeholder = "Search chapters…"; inp.value = S.q || "";
  inp.setAttribute("aria-label", "Search chapters");
  inp.oninput = function () { S.q = inp.value; renderList(); };
  bar.appendChild(inp);
  var clsSel = el("select", "sel");
  clsSel.innerHTML = '<option value="">All classes</option><option>10</option><option>9</option><option>8</option>';
  clsSel.value = S.filterClass || "";
  clsSel.onchange = function () { S.filterClass = clsSel.value || null; renderList(); };
  bar.appendChild(clsSel);
  var subSel = el("select", "sel");
  subSel.innerHTML = '<option value="">All subjects</option><option>Science</option><option>Mathematics</option>';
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
  [10, 9, 8].forEach(function (n) {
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
