"use strict";

// Simple website with no database and no dependencies.
// It reads page files from:
//   pages/book/page-1.html, page-2.html, ...
//   pages/textbook/page-1.html, page-2.html, ...

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const PAGES_DIR = path.join(__dirname, "pages");

const SECTIONS = {
  book: "Book",
  textbook: "Text Book",
};

const PAGE_FILE_PATTERN = /^page-(\d+)\.html$/i;

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Returns a sorted list of pages for one section, e.g. [{ number: 1, file: "page-1.html" }]
function listPages(section) {
  const dir = path.join(PAGES_DIR, section);
  let files = [];
  try {
    files = fs.readdirSync(dir);
  } catch (err) {
    return [];
  }
  const pages = [];
  for (const file of files) {
    const match = PAGE_FILE_PATTERN.exec(file);
    if (match) {
      pages.push({ number: parseInt(match[1], 10), file });
    }
  }
  pages.sort((a, b) => a.number - b.number);
  return pages;
}

function readPageContent(section, file) {
  try {
    return fs.readFileSync(path.join(PAGES_DIR, section, file), "utf8");
  } catch (err) {
    return "<p>[Page could not be read]</p>";
  }
}

function readRootPage(file) {
  try {
    return fs.readFileSync(path.join(PAGES_DIR, file), "utf8");
  } catch (err) {
    return "<p>[Page could not be read]</p>";
  }
}

function layout(title, body) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; line-height: 1.6; margin: 0; padding: 16px; background: #f7f7f9; color: #1a1a1a; }
  main { max-width: 900px; margin: 0 auto; background: #fff; padding: 20px; border-radius: 8px; box-shadow: 0 1px 4px rgba(0,0,0,0.1); }
  h1 { margin-top: 0; }
  a { color: #0b5cd6; }
  nav.toc a { display: inline-block; margin: 2px 6px 2px 0; }
  section.page { border-top: 2px solid #ddd; margin-top: 24px; padding-top: 12px; }
  svg, img { max-width: 100%; height: auto; }
  .pager { display: flex; justify-content: space-between; margin-top: 20px; }
  .muted { color: #666; }
</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>`;
}

function homePage() {
  const items = Object.keys(SECTIONS)
    .map((key) => {
      const count = listPages(key).length;
      return `<li><a href="/${key}">${escapeHtml(SECTIONS[key])}</a> <span class="muted">(${count} pages)</span></li>`;
    })
    .join("\n");
  return layout(
    "Home",
    `<h1>Home</h1>
<p>Open a section to read all its pages one after another.</p>
<ul>
${items}
</ul>
<p><a href="/ocr">Open Photo OCR</a></p>`
  );
}

// One page with every page of the section, in order. This is the page to give to Gemini.
function sectionPage(section) {
  const pages = listPages(section);
  const name = SECTIONS[section];
  if (pages.length === 0) {
    return layout(
      name,
      `<h1>${escapeHtml(name)}</h1><p>No pages yet.</p><p><a href="/">Back to Home</a></p>`
    );
  }
  const toc = pages
    .map((p) => `<a href="#page-${p.number}">Page ${p.number}</a>`)
    .join("\n");
  const content = pages
    .map(
      (p) => `<section class="page" id="page-${p.number}">
<h2>${escapeHtml(name)} - Page ${p.number}</h2>
${readPageContent(section, p.file)}
<p class="muted"><a href="/${section}/page-${p.number}">Open only this page</a></p>
</section>`
    )
    .join("\n");
  return layout(
    name,
    `<h1>${escapeHtml(name)}</h1>
<p><a href="/">Back to Home</a></p>
<nav class="toc">
${toc}
</nav>
${content}`
  );
}

function singlePage(section, number) {
  const pages = listPages(section);
  const index = pages.findIndex((p) => p.number === number);
  if (index === -1) {
    return null;
  }
  const name = SECTIONS[section];
  const prev = pages[index - 1];
  const next = pages[index + 1];
  const prevLink = prev ? `<a href="/${section}/page-${prev.number}">&larr; Page ${prev.number}</a>` : "<span></span>";
  const nextLink = next ? `<a href="/${section}/page-${next.number}">Page ${next.number} &rarr;</a>` : "<span></span>";
  return layout(
    `${name} - Page ${number}`,
    `<p><a href="/${section}">All ${escapeHtml(name)} pages</a></p>
<h1>${escapeHtml(name)} - Page ${number}</h1>
${readPageContent(section, pages[index].file)}
<div class="pager">${prevLink}${nextLink}</div>`
  );
}

function send(res, status, html) {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(html);
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, layout("Not allowed", "<h1>Not allowed</h1>"));
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch (err) {
    return send(res, 400, layout("Bad request", "<h1>Bad request</h1>"));
  }

  const parts = pathname.split("/").filter(Boolean);

  if (parts.length === 0) {
    return send(res, 200, homePage());
  }

  if (parts.length === 1 && parts[0] === "healthz") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    return res.end("ok");
  }

  if (parts.length === 1 && parts[0] === "ocr") {
    return send(res, 200, layout("Photo OCR", readRootPage("ocr.html")));
  }

  const section = parts[0];
  if (Object.prototype.hasOwnProperty.call(SECTIONS, section)) {
    if (parts.length === 1) {
      return send(res, 200, sectionPage(section));
    }
    if (parts.length === 2) {
      const match = /^page-(\d+)$/i.exec(parts[1]);
      if (match) {
        const html = singlePage(section, parseInt(match[1], 10));
        if (html) {
          return send(res, 200, html);
        }
      }
    }
  }

  return send(res, 404, layout("Not found", '<h1>Page not found</h1><p><a href="/">Back to Home</a></p>'));
});

server.listen(PORT, () => {
  console.log(`Website running on port ${PORT}`);
});
