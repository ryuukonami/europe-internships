import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { build, cell, check, link, render, toRows } from '../src/build.mjs';
import { isEnglish, isTech, kindOf } from '../src/rules.mjs';

const NOW = Date.parse('2026-12-24T12:00:00Z');
const job = (extra = {}) => ({ company: 'Acme', title: 'Marketing Intern', countries: ['DE'], locations: ['Berlin, Germany'], jobUrl: 'https://acme.example/1', postedAt: '2026-12-20T00:00:00Z', checkedAt: '2026-12-24T11:00:00Z', ...extra });

test('recognises internships in several languages', () => {
    for (const [title, code] of [['Marketing Intern', 'DE'], ['Stage - Assistant RH H/F', 'FR'], ['Praktikum Vertrieb (m/w/d)', 'AT'], ['Praktikant:in HR', 'DE'], ['Meewerk stage Finance', 'NL'], ['Prácticas Marketing', 'ES'], ['marketing intern', 'GB'], ['Data Engineering | Intern | Lisbon', 'PT'], ['Finance INTERN', 'DE'], ['Consultant Junior - Stage 6 mois', 'FR'], ['Stage 4 mois RH', 'FR']]) assert.equal(kindOf(title, [code]), 'Internship', title);
    for (const title of ['Werkstudent (m/w/d) IT', 'Working Student Sales', 'Werkstudent*in Logistik']) assert.equal(kindOf(title, ['DE']), 'Working student', title);
});

test('leaves out look-alikes', () => {
    for (const [title, code] of [['Mitarbeiter Logistik intern', 'DE'], ['Medewerker intern transport', 'NL'], ['Early Stage Investor', 'FR'], ['Stage Manager', 'FR'], ['Stage Technician', 'BE'], ['Stage 2 Engineer', 'NL'], ['Stage Lead', 'GB'], ['Internship Coordinator', 'IE'], ['International Sales Manager', 'DE'], ['Internal Auditor', 'GB']]) assert.equal(kindOf(title, [code]), null, title);
});

test('sorts tech and English titles', () => {
    for (const title of ['Werkstudent Softwareentwicklung', 'Data Science Intern', 'Stage Développeur Full Stack', 'IT Support Intern', 'Praktikum KI', 'Praktikum Webentwicklung', 'Werkstudent Java-Entwickler']) assert.ok(isTech(title), title);
    for (const title of ['Business Development Intern', 'Praktikum Personalentwicklung', 'Marketing Intern', 'Retail Intern', 'Praktikum Produktentwicklung', 'SAP iXp Intern - Sales', 'Praktikum Prozessentwicklung im Werkzeugbau', 'Praktikum Forschung und Entwicklung', 'Make it happen Intern']) assert.ok(!isTech(title), title);
    for (const title of ['Marketing Intern', 'Working Student Sales (m/w/d)', 'Finance Internship']) assert.ok(isEnglish(title), title);
    for (const title of ['Werkstudent Marketing', 'Stage Marketing', 'Intern für Vertrieb', 'Internship Einkäufer', 'Praktikum Sales']) assert.ok(!isEnglish(title), title);
});

test('text from job pages cannot break or abuse the page', () => {
    assert.equal(cell('A | B\n<b>x</b>'), 'A \\| B &lt;b&gt;x&lt;/b&gt;');
    assert.ok(!cell('hi @someone').includes('@someone'));
    assert.equal(cell('[x](https://bad.example)').includes('https://'), false);
    assert.equal(cell('a'.repeat(300)).length, 110);
    assert.equal(link('javascript:alert(1)'), null);
    assert.equal(link('http://acme.example'), null);
    assert.equal(link('https://acme.example/a(b)|c'), 'https://acme.example/a%28b%29%7Cc');
});

test('joins the same role in several cities and skips bad rows', () => {
    const rows = toRows([job(), job({ locations: ['Munich'], jobUrl: 'https://acme.example/2', postedAt: '2026-12-22T00:00:00Z' }), job({ countries: ['US'] }), job({ postedAt: null }), job({ jobUrl: null }), job({ title: 'Cook' })], NOW);
    assert.equal(rows.length, 1);
    assert.deepEqual([...rows[0].cities], ['Berlin', 'Munich']);
    assert.equal(rows[0].url, 'https://acme.example/2');
});

test('page totals agree with their tables', () => {
    const rows = toRows([job(), job({ title: 'Werkstudent IT', company: 'B' }), job({ title: 'Stage RH', company: 'C', countries: ['FR'] })], NOW);
    const files = render(rows, NOW);
    assert.match(files['README.md'], /\*\*3 internships and working student jobs at 3 companies\*\*/);
    assert.match(files['README.md'], /\| \[Germany\]\(lists\/germany\.md\) \| 1 \| 1 \|/);
    assert.equal(files['lists/germany.md'].match(/^\| (?!Company|---)/gm).length, 2);
});

test('a broken or old download never replaces the list', async () => {
    assert.throws(() => check(Array(50)), /old list was kept/);
    assert.throws(() => check(Array(300), 2_000), /old list was kept/);
    check(Array(1_900), 2_000);
    const folder = await mkdtemp(join(tmpdir(), 'list-'));
    const many = Array.from({ length: 250 }, (_, index) => job({ company: `Company ${index}` }));
    const file = join(folder, 'jobs.json');
    await writeFile(file, JSON.stringify(many));
    assert.equal((await build(file, folder, NOW)).rows, 250);
    const good = await readFile(join(folder, 'README.md'), 'utf8');
    await writeFile(file, JSON.stringify(many.slice(0, 20)));
    await assert.rejects(build(file, folder, NOW), /old list was kept/);
    await writeFile(file, JSON.stringify(many));
    await assert.rejects(build(file, folder, NOW + 9 * 86_400_000), /4 days old/);
    assert.equal(await readFile(join(folder, 'README.md'), 'utf8'), good);
    assert.deepEqual((await readdir(join(folder, 'lists'))).sort(), ['english-titles.md', 'germany.md', 'tech.md']);
});
