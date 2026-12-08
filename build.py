#!/usr/bin/env python3
"""Build the DevSpace class-notes static site (app shell + data).

- Scans ./pdfs for class-<N>-<subject>-ch<M>-<slug>.pdf
- Preserves per-chapter "added" dates in notes-meta.json
- Writes index.html (app shell + noscript fallback) and data.json
- Builds zips in ./zips (all notes + per class-subject)
- Injects a cache version into sw.js
- Validates that every local link in index.html / data.json exists

Run after adding/removing a PDF:  python3 build.py
"""
import datetime
import html
import json
import os
import re
import subprocess
import time
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
PDF_DIR = os.path.join(ROOT, "pdfs")
ZIP_DIR = os.path.join(ROOT, "zips")
META_PATH = os.path.join(ROOT, "notes-meta.json")
DATA_PATH = os.path.join(ROOT, "data.json")
BASE_URL = "https://legendcyber28.github.io/class-notes"

SUBJECT_NAMES = {"science": "Science", "maths": "Mathematics", "math": "Mathematics",
                 "physics": "Physics", "chemistry": "Chemistry", "biology": "Biology"}
SUBJECT_ORDER = ["Science", "Mathematics"]
CLASS_ORDER = [10, 9, 8]

TITLE_OVERRIDES = {
    "acids-bases-and-salts": "Acids, Bases and Salts",
}

TODAY = datetime.date.today().isoformat()


def pretty_title(slug):
    if slug in TITLE_OVERRIDES:
        return TITLE_OVERRIDES[slug]
    words = slug.replace("-", " ").strip()
    small = {"and", "the", "of", "its", "in", "a", "to"}
    return " ".join(w if (i and w in small) else w.capitalize() for i, w in enumerate(words.split()))


def pdf_pages(path):
    try:
        out = subprocess.run(["pdfinfo", path], capture_output=True, text=True, timeout=20).stdout
        m = re.search(r"^Pages:\s*(\d+)", out, re.M)
        return int(m.group(1)) if m else None
    except Exception:
        return None


def collect(meta):
    chapters = []
    for fn in sorted(os.listdir(PDF_DIR)):
        if not fn.lower().endswith(".pdf"):
            continue
        m = re.match(r"class-(\d+)-([a-z]+)-ch(\d+)-(.+)\.pdf$", fn, re.I)
        if not m:
            print(f"!! skipping unrecognised name: {fn}")
            continue
        cls, subj_key, ch, slug = int(m.group(1)), m.group(2).lower(), int(m.group(3)), m.group(4)
        subject = SUBJECT_NAMES.get(subj_key, subj_key.capitalize())
        cid = f"class{cls}-{subj_key}-ch{ch}"
        path = os.path.join(PDF_DIR, fn)
        added = meta.get(cid, TODAY)
        meta.setdefault(cid, added)
        updated = datetime.date.fromtimestamp(os.path.getmtime(path)).isoformat()
        chapters.append({
            "id": cid, "cls": cls, "subject": subject, "subject_key": subj_key,
            "ch": ch, "title": pretty_title(slug),
            "file": f"pdfs/{fn}", "url": f"{BASE_URL}/pdfs/{fn}",
            "size_kb": max(1, round(os.path.getsize(path) / 1024)),
            "pages": pdf_pages(path), "added": added, "updated": updated,
            "available": True,
        })
    chapters.sort(key=lambda c: (-c["cls"], SUBJECT_ORDER.index(c["subject"]) if c["subject"] in SUBJECT_ORDER else 9, c["ch"]))
    return chapters


def make_zips(chapters):
    os.makedirs(ZIP_DIR, exist_ok=True)
    made = {}
    groups = {"all-notes": chapters}
    by_gs = {}
    for c in chapters:
        by_gs.setdefault(f"class-{c['cls']}-{c['subject_key']}", []).append(c)
    groups.update(by_gs)
    for name, items in groups.items():
        if not items:
            continue
        zpath = os.path.join(ZIP_DIR, f"{name}.zip")
        with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
            for c in items:
                z.write(os.path.join(ROOT, c["file"]), arcname=os.path.basename(c["file"]))
        made[name] = f"zips/{name}.zip"
    return made


def noscript_html(chapters):
    if not chapters:
        return "<p>Notes are being prepared. Please check back soon.</p>"
    items = "".join(
        f'<li>Class {c["cls"]} {c["subject"]} - Chapter {c["ch"]}: '
        f'<a href="{c["file"]}">{html.escape(c["title"])} (PDF)</a></li>'
        for c in chapters)
    return f"<ul>{items}</ul>"


TEMPLATE = """<!DOCTYPE html>
<html lang="en" data-theme="dark" data-palette="charcoal-orange">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>DevSpace with Prashant - Class Notes</title>
<meta name="description" content="Free chapter-wise PDF notes for Class 8, 9 and 10 Science and Mathematics. Read online, practice MCQs, track progress - Learn Smart. Practice Better. Achieve More.">
<meta name="theme-color" content="#16181D">
<meta property="og:type" content="website">
<meta property="og:title" content="Class Notes - DevSpace with Prashant">
<meta property="og:description" content="Free chapter-wise PDF notes for Class 8, 9 and 10 Science and Mathematics. Read online, practice MCQs, download free.">
<meta property="og:url" content="https://legendcyber28.github.io/class-notes/">
<meta property="og:image" content="https://legendcyber28.github.io/class-notes/assets/mascot.png">
<link rel="icon" type="image/png" href="assets/mascot.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="stylesheet" href="styles.css">
</head>
<body>

<nav class="topnav">
  <div class="topnav-in">
    <a class="brand" href="#/home"><img src="assets/mascot.png" alt="DevSpace mascot">DevSpace <span>with Prashant</span></a>
    <div class="topnav-links" id="topLinks">
      <a href="#/home" data-nav="home">Home</a>
      <a href="#/classes" data-nav="classes">Classes</a>
      <a href="#/library" data-nav="library">Notes Library</a>
      <a href="#/quiz" data-nav="quiz">Practice Quiz</a>
      <a href="#/progress" data-nav="progress">My Progress</a>
      <a href="#/bookmarks" data-nav="bookmarks">Bookmarks</a>
      <a href="#/downloads" data-nav="downloads">Downloads</a>
      <a href="#/profile" data-nav="profile">Profile</a>
    </div>
    <div class="nav-actions">
      <span class="offline-pill" id="offlinePill">Offline</span>
      <button class="icon-btn" id="annBtn" type="button" title="Announcements" aria-label="Announcements">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>
        <span class="badge-dot hidden" id="annBadge"></span>
      </button>
      <button class="icon-btn" id="paletteBtn" type="button" title="Change colour theme" aria-label="Change colour theme">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-.9 2-1.7 0-.8-.6-1.3-.6-2.1 0-1 .8-1.8 1.9-1.8H17a4 4 0 0 0 4-4c0-4.4-4-8.4-9-8.4z"/></svg>
      </button>
      <button class="icon-btn" id="themeToggle" type="button" title="Dark / light mode" aria-label="Dark / light mode">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
      </button>
    </div>
  </div>
</nav>

<main class="wrap" id="view">
  <noscript>
    <h1>Class Notes - DevSpace with Prashant</h1>
    <p>Free chapter-wise PDF notes. This app needs JavaScript for the full experience; direct PDF links:</p>
    __NOSCRIPT__
  </noscript>
  <div class="grid" id="loadingSk">
    <div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>
  </div>
</main>

<!-- PDF reader -->
<div class="modal" id="readerModal" role="dialog" aria-label="PDF reader">
  <div class="modal-head">
    <span class="t" id="readerTitle">Reader</span>
    <button id="zoomOut" type="button" title="Zoom out" aria-label="Zoom out">-</button>
    <button id="zoomIn" type="button" title="Zoom in" aria-label="Zoom in">+</button>
    <button id="fitWidth" type="button" title="Fit width">Fit W</button>
    <button id="fitPage" type="button" title="Fit page">Fit P</button>
    <button id="prevPage" type="button" title="Previous page" aria-label="Previous page">&larr;</button>
    <input id="pageJump" type="number" min="1" value="1" aria-label="Page number">
    <button id="nextPage" type="button" title="Next page" aria-label="Next page">&rarr;</button>
    <button id="readerBookmark" type="button" title="Bookmark chapter">Save</button>
    <button id="readerShare" type="button" title="Share chapter">Share</button>
    <button id="readerPrint" type="button" title="Print PDF">Print</button>
    <button id="readerDownload" type="button" title="Download PDF">PDF</button>
    <button id="readerFull" type="button" title="Full screen">Full</button>
    <button id="readerClose" type="button">Close</button>
  </div>
  <div class="modal-body">
    <canvas id="pdfCanvas"></canvas>
    <div class="reader-status" id="pageInfo"></div>
  </div>
</div>

<!-- More sheet (mobile) -->
<div class="sheet-backdrop" id="sheetBackdrop"></div>
<div class="sheet" id="moreSheet" role="menu" aria-label="More options"></div>

<nav class="bottom-nav" aria-label="Quick navigation">
  <button data-nav="home" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>Home</button>
  <button data-nav="search" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.5" y2="16.5"/></svg>Search</button>
  <button data-nav="study" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>Study</button>
  <button data-nav="bookmarks" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>Saved</button>
  <button data-nav="more" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>More</button>
</nav>

<div id="toast" role="status"></div>
<script src="app.js"></script>
</body>
</html>
"""


def validate_links(chapters):
    missing = []
    src = open(os.path.join(ROOT, "index.html")).read()
    refs = set(re.findall(r'(?:href|src)="([^"#]+)"', src))
    for r in sorted(refs):
        if r.startswith(("http://", "https://", "mailto:", "data:")):
            continue
        if not os.path.exists(os.path.join(ROOT, r)):
            missing.append(r)
    for c in chapters:
        if not os.path.exists(os.path.join(ROOT, c["file"])):
            missing.append(c["file"])
    return missing


def main():
    meta = {}
    if os.path.exists(META_PATH):
        meta = json.load(open(META_PATH))
    chapters = collect(meta)
    json.dump(meta, open(META_PATH, "w"), indent=2)

    zips = make_zips(chapters)

    data = {
        "site": "DevSpace with Prashant - Class Notes",
        "tagline": "Learn Smart. Practice Better. Achieve More.",
        "generated": TODAY,
        "classes": CLASS_ORDER,
        "subjects": SUBJECT_ORDER,
        "zips": zips,
        "chapters": [
            {"id": c["id"], "title": c["title"], "cls": c["cls"], "subject": c["subject"],
             "subject_key": c["subject_key"], "ch": c["ch"], "url": c["url"], "file": c["file"],
             "size_kb": c["size_kb"], "pages": c["pages"], "added": c["added"],
             "updated": c["updated"], "available": c["available"]}
            for c in chapters
        ],
    }
    json.dump(data, open(DATA_PATH, "w"), indent=2)

    out = TEMPLATE.replace("__NOSCRIPT__", noscript_html(chapters))
    open(os.path.join(ROOT, "index.html"), "w").write(out)

    # bump SW cache version so installed apps pick up changes
    sw_path = os.path.join(ROOT, "sw.js")
    sw = open(sw_path).read()
    sw = re.sub(r'var SHELL = "dsp-shell-v\d+";', f'var SHELL = "dsp-shell-v{int(time.time())}";', sw)
    open(sw_path, "w").write(sw)

    missing = validate_links(chapters)
    print(f"index.html shell + data.json: {len(chapters)} chapters, zips: {len(zips)}")
    if missing:
        print("!! MISSING LINKED FILES:", missing)
        raise SystemExit(1)
    print("link validation: all local links OK")


if __name__ == "__main__":
    main()
