#!/usr/bin/env node
/*
 * Builds the Community Calendar site.
 * Reads every .md file in content/<category>/ (files starting with "_" are skipped),
 * checks each one, then writes the site to dist/ with:
 *   dist/data/calendar.json  (used by the website)
 *   dist/calendar.ics        (subscribe in Google Calendar or Outlook)
 * No packages to install. Run with: node scripts/build.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const CONTENT = path.join(ROOT, 'content');

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const errors = [];
const warnings = [];

// ---------- Date range ----------
const [startY, startM] = config.start.split('-').map(Number);
const rangeStart = `${config.start}-01`;
const endDate = new Date(Date.UTC(startY, startM - 1 + config.months, 0)); // last day of last month
const rangeEnd = endDate.toISOString().slice(0, 10);

function isRealDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// ---------- Parse one content file ----------
function parseFile(file, categoryId) {
  const rel = path.relative(ROOT, file);
  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    errors.push(`${rel}: the file must start with a "---" line, then the fields, then another "---" line.`);
    return null;
  }

  const data = {};
  match[1].split('\n').forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const idx = line.indexOf(':');
    if (idx === -1) {
      errors.push(`${rel} (line ${i + 2}): expected "field: value" but found "${trimmed}".`);
      return;
    }
    const key = line.slice(0, idx).trim().toLowerCase().replace(/\s+/g, '_');
    let value = line.slice(idx + 1).trim();
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    data[key] = value;
  });

  const item = {
    id: `${categoryId}/${path.basename(file, '.md')}`,
    category: categoryId,
    title: data.title || '',
    date: data.date || '',
    end_date: data.end_date || '',
    time: data.time || '',
    location: data.location || '',
    channel: data.channel || '',
    owner: data.owner || '',
    status: data.status || 'Planned',
    link: data.link || '',
    placeholder: /^(true|yes)$/i.test(data.placeholder || ''),
    description: match[2].trim(),
    source: rel,
  };

  if (!item.title) errors.push(`${rel}: "title" is missing.`);
  if (!isRealDate(item.date)) {
    errors.push(`${rel}: "date" must be a real date written as YYYY-MM-DD (found "${item.date}").`);
  } else if (item.date < rangeStart || item.date > rangeEnd) {
    errors.push(`${rel}: date ${item.date} is outside the calendar (${rangeStart} to ${rangeEnd}). Change the date, or change "start"/"months" in site.config.json.`);
  }
  if (item.end_date) {
    if (!isRealDate(item.end_date)) errors.push(`${rel}: "end_date" must be YYYY-MM-DD or left empty (found "${item.end_date}").`);
    else if (isRealDate(item.date) && item.end_date < item.date) errors.push(`${rel}: "end_date" is before "date".`);
    else if (item.end_date > rangeEnd) warnings.push(`${rel}: end_date runs past the calendar; it will be cut off at ${rangeEnd}.`);
  }
  const statusMatch = config.statuses.find((s) => s.toLowerCase() === item.status.toLowerCase());
  if (statusMatch) item.status = statusMatch;
  else warnings.push(`${rel}: status "${item.status}" is not one of: ${config.statuses.join(', ')}.`);
  if (item.link && !/^https?:\/\//i.test(item.link)) {
    errors.push(`${rel}: "link" must start with http:// or https://`);
    item.link = '';
  }
  return item;
}

// ---------- Read all content ----------
const items = [];
for (const cat of config.categories) {
  const dir = path.join(CONTENT, cat.id);
  if (!fs.existsSync(dir)) {
    warnings.push(`content/${cat.id}/ does not exist; no items for "${cat.label}".`);
    continue;
  }
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.endsWith('.md') || name.startsWith('_') || name.toLowerCase() === 'readme.md') continue;
    const item = parseFile(path.join(dir, name), cat.id);
    if (item) items.push(item);
  }
}
items.sort((a, b) => (a.date + a.title).localeCompare(b.date + b.title));

warnings.forEach((w) => console.warn(`WARNING  ${w}`));
if (errors.length) {
  console.error(`\nBuild stopped: ${errors.length} problem(s) to fix.\n`);
  errors.forEach((e) => console.error(`  - ${e}`));
  console.error('\nThe live site keeps showing the last good version until these are fixed.\n');
  process.exit(1);
}

// ---------- Write dist ----------
fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(SRC, DIST, { recursive: true });
fs.mkdirSync(path.join(DIST, 'data'), { recursive: true });

const builtAt = new Date().toISOString();
fs.writeFileSync(
  path.join(DIST, 'data', 'calendar.json'),
  JSON.stringify({ config: { ...config, rangeStart, rangeEnd }, builtAt, items }, null, 2)
);

// ---------- iCalendar feed ----------
function icsEscape(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}
function fold(line) {
  const out = [];
  let rest = line;
  while (Buffer.byteLength(rest, 'utf8') > 74) {
    let cut = 74;
    while (Buffer.byteLength(rest.slice(0, cut), 'utf8') > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = ' ' + rest.slice(cut);
  }
  out.push(rest);
  return out.join('\r\n');
}
function nextDay(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const catLabel = Object.fromEntries(config.categories.map((c) => [c.id, c.label]));
const stamp = builtAt.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Community Calendar//EN', 'CALSCALE:GREGORIAN',
  `X-WR-CALNAME:${icsEscape(config.title)}`];
for (const it of items) {
  const details = [
    it.placeholder ? 'PLACEHOLDER example entry' : '',
    it.time && `Time: ${it.time}`, it.channel && `Channel: ${it.channel}`,
    it.owner && `Owner: ${it.owner}`, `Status: ${it.status}`, it.description,
  ].filter(Boolean).join('\n');
  ics.push('BEGIN:VEVENT',
    `UID:${it.id.replace(/[^a-z0-9-]/gi, '-')}@community-calendar`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${it.date.replace(/-/g, '')}`,
    `DTEND;VALUE=DATE:${nextDay(it.end_date || it.date).replace(/-/g, '')}`,
    `SUMMARY:${icsEscape(`${it.placeholder ? '[PLACEHOLDER] ' : ''}[${catLabel[it.category]}] ${it.title}`)}`,
    `DESCRIPTION:${icsEscape(details)}`,
    ...(it.location ? [`LOCATION:${icsEscape(it.location)}`] : []),
    ...(it.link ? [`URL:${it.link}`] : []),
    `CATEGORIES:${icsEscape(catLabel[it.category])}`,
    'END:VEVENT');
}
ics.push('END:VCALENDAR');
fs.writeFileSync(path.join(DIST, 'calendar.ics'), ics.map(fold).join('\r\n') + '\r\n');

const counts = config.categories.map((c) => `${c.label}: ${items.filter((i) => i.category === c.id).length}`).join(', ');
console.log(`Built ${items.length} items (${counts}) for ${rangeStart} to ${rangeEnd}.`);
const ph = items.filter((i) => i.placeholder).length;
if (ph) console.log(`Reminder: ${ph} item(s) are still marked placeholder: true.`);
