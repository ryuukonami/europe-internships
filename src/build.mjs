// Turns the daily jobs file into the pages of this repository.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { COUNTRIES, isEnglish, isTech, kindOf } from './rules.mjs';

const DAY = 86_400_000;
const TOOL = 'https://apify.com/sen10/job-search-company-career-pages';
const collator = new Intl.Collator('en');
export const slug = (code) => COUNTRIES[code].toLowerCase().replaceAll(' ', '-');

/** Keeps text from breaking the table, adding markup or notifying GitHub users. */
export const cell = (text, max = 110) => {
    const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
    const short = flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
    return short.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\\`*_[\]|~#]/g, '\\$&').replace(/@/g, '@\u200b').replace(/(https?):\/\//gi, '$1:\u200b//');
};
export const link = (url) => {
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' ? parsed.href.replace(/[()|\s<>]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`) : null;
    } catch { return null; }
};
const city = (location) => String(location ?? '').split(',')[0].trim();

/** One row per role: the same title at the same company in several cities is shown once. */
export function toRows(jobs, now) {
    const rows = new Map();
    for (const job of jobs) {
        const countries = (job.countries ?? []).filter((code) => COUNTRIES[code]);
        const kind = countries.length ? kindOf(job.title, countries) : null;
        const url = link(job.jobUrl);
        const posted = Date.parse(job.postedAt);
        if (!kind || !url || !job.company || Number.isNaN(posted)) continue;
        const key = `${job.company}|${job.title}|${countries.join()}`.toLowerCase();
        const row = rows.get(key);
        const cities = (job.locations?.length ? job.locations : [job.location]).map(city).filter(Boolean);
        if (row) {
            for (const name of cities) row.cities.add(name);
            if (posted > row.posted) Object.assign(row, { posted: Math.min(posted, now), url });
        } else {
            rows.set(key, { company: job.company, title: job.title, kind, countries, cities: new Set(cities), url, posted: Math.min(posted, now), remote: job.workplaceType === 'remote', tech: isTech(job.title), english: isEnglish(job.title) });
        }
    }
    return [...rows.values()].sort((a, b) => Math.floor(b.posted / DAY) - Math.floor(a.posted / DAY) || collator.compare(a.company, b.company) || collator.compare(a.title, b.title));
}

const date = (time) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const place = (row, withCountry) => {
    const [first, ...more] = row.cities;
    const parts = [cell(first ?? '', 40) + (more.length ? ` +${more.length}` : '')];
    if (withCountry) parts.push(row.countries.slice(0, 2).map((code) => COUNTRIES[code]).join(', ') + (row.countries.length > 2 ? ` +${row.countries.length - 2}` : ''));
    if (row.remote) parts.push('remote');
    return parts.filter(Boolean).join(', ');
};
const table = (rows, withCountry) => [
    '| Company | Role | Where | Posted |', '|---|---|---|---|',
    ...rows.map((row) => `| ${cell(row.company, 45)} | [${cell(row.title)}](${row.url}) | ${place(row, withCountry)} | ${date(row.posted)} |`),
].join('\n');
const few = (rows, perCompany, max) => {
    const used = new Map();
    return rows.filter((row) => { used.set(row.company, (used.get(row.company) ?? 0) + 1); return used.get(row.company) <= perCompany; }).slice(0, max);
};
const number = (value) => value.toLocaleString('en-US');

export function render(rows, checkedAt) {
    const updated = new Date(checkedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const by = (code) => rows.filter((row) => row.countries.includes(code));
    const codes = Object.keys(COUNTRIES).filter((code) => by(code).length).sort((a, b) => by(b).length - by(a).length);
    const tech = rows.filter((row) => row.tech);
    const english = rows.filter((row) => row.english);
    const companies = new Set(rows.map((row) => row.company)).size;
    const week = rows.filter((row) => checkedAt - row.posted < 7 * DAY).length;
    const files = {};
    const page = (path, title, note, list, withCountry) => {
        const parts = [['Internship', 'Internships'], ['Working student', 'Working student jobs']].map(([kind, heading]) => [heading, list.filter((row) => row.kind === kind)]).filter(([, found]) => found.length);
        files[path] = `# ${title}\n\n[← All countries](../README.md) · Updated ${updated} · ${number(list.length)} roles posted in the last 30 days\n\n${note}${parts.map(([heading, found]) => `## ${heading} (${number(found.length)})\n\n${table(found, withCountry)}\n`).join('\n')}`;
    };
    for (const code of codes) page(`lists/${slug(code)}.md`, `Internships in ${code === 'NL' || code === 'GB' ? 'the ' : ''}${COUNTRIES[code]}`, '', by(code), false);
    page('lists/tech.md', 'Tech internships in Europe', 'Software, data, AI, IT and security roles, picked by their title.\n\n', tech, true);
    page('lists/english-titles.md', 'Internships in Europe with an English title', 'The title is in English, but the job may still ask for the local language. Check before you apply.\n\n', english, true);
    files['README.md'] = `# Internships in Europe

**${number(rows.length)} internships and working student jobs at ${number(companies)} companies**, in every field, not only tech. All were posted in the last 30 days, ${number(week)} of them in the last 7.

Updated ${updated}. Every link goes to the company's own job page, and each job was open when it was last checked.

## Pick a list

**By topic:** [Tech](lists/tech.md) (${number(tech.length)}) · [Titles in English](lists/english-titles.md) (${number(english.length)})

| Country | Internships | Working student jobs |
|---|---|---|
${codes.map((code) => { const list = by(code); const students = list.filter((row) => row.kind === 'Working student').length; return `| [${COUNTRIES[code]}](lists/${slug(code)}.md) | ${number(list.length - students)} | ${number(students)} |`; }).join('\n')}

## Newest

At most two per company. The country lists have everything.

${table(few(rows, 2, 60), true)}

## Good to know

- **This isn't every internship in Europe.** It covers companies whose job pages run on Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Personio or Teamtailor. Many large employers use other systems.
- **A computer sorts the jobs by their title**, so a few will be in the wrong list or missing.
- **Jobs can close at any time.** If a link is dead, it should be gone after the next update.
- **Never pay to apply.** Be careful with any employer who asks for money.

Found a mistake? Please open an issue with the link.

## Need other jobs, or the data?

This list is made with [Company Career Page Job Search](${TOOL}), a paid tool I built. It searches the same company pages for any job title and place, and gives you the results as a spreadsheet or through an API. It costs $2 per 1,000 jobs. This list stays free.

---

Made with the help of AI. Not affiliated with any company listed here. City data from [GeoNames](https://www.geonames.org/) (CC BY 4.0).
`;
    return files;
}

/** Stops a broken download from wiping the list. */
export function check(rows, previous) {
    if (rows.length < 200) throw new Error(`Only ${rows.length} jobs found, so the old list was kept.`);
    if (previous && rows.length < previous * 0.4) throw new Error(`Jobs fell from ${previous} to ${rows.length}, so the old list was kept.`);
}

export async function build(source, folder, now = Date.now()) {
    const jobs = /^https:/.test(source) ? await (async () => {
        const response = await fetch(source, { signal: AbortSignal.timeout(60_000) });
        if (!response.ok) throw new Error(`The jobs file answered HTTP ${response.status}.`);
        return response.json();
    })() : JSON.parse(await readFile(source, 'utf8'));
    const checkedAt = Math.max(...jobs.map((job) => Date.parse(job.checkedAt) || 0));
    if (now - checkedAt > 4 * DAY) throw new Error('The jobs file is more than 4 days old, so the old list was kept.');
    const rows = toRows(jobs, checkedAt);
    const before = await readFile(join(folder, 'README.md'), 'utf8').catch(() => '');
    check(rows, Number(/^\*\*([\d,]+) internships/m.exec(before)?.[1].replaceAll(',', '')) || null);
    const files = render(rows, checkedAt);
    await rm(join(folder, 'lists'), { recursive: true, force: true });
    await mkdir(join(folder, 'lists'), { recursive: true });
    for (const [path, text] of Object.entries(files)) await writeFile(join(folder, path), text);
    return { read: jobs.length, rows: rows.length, files: Object.keys(files).length };
}

if (import.meta.filename === process.argv[1]) console.log(await build(process.argv[2], process.argv[3] ?? '.'));
