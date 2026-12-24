#!/usr/bin/env node
// Builds ROADMAP.md from tz/features.md and changes/NNN-*/ in the working folder and in every branch.
// Usage: node scripts/roadmap.mjs [--no-fetch]
// Nothing is marked by hand: a stage is done only when its file in git says so.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const git = (...args) => {
  try {
    return execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000, maxBuffer: 32 * 1024 * 1024,
    }).trim();
  } catch { return null; }
};
const readIf = file => (existsSync(file) ? readFileSync(file, 'utf8') : null);

const fetched = process.argv.includes('--no-fetch') ? false : git('fetch', '--quiet', 'origin') !== null;
const MAIN = git('rev-parse', '--verify', '--quiet', 'origin/main') ? 'origin/main' : 'main';

// ── features ────────────────────────────────────────────────────────────────
const features = (readIf('tz/features.md') || '').split(/\r?\n/)
  .map(line => line.split('|').map(c => c.trim()))
  .filter(c => /^\d{3} /.test(c[1] || ''))
  .map(c => ({ id: c[1].slice(0, 3), name: c[1].slice(4), order: Number(c[3]), owner: c[4], wave: Number(c[5]), deps: c[6].match(/\b\d{3}\b/g) || [] }));
if (!features.length) { console.error('tz/features.md: функсия ёфт нашуд'); process.exit(1); }

// ── where the change files live: working folder and all branches ────────────
const sources = [{
  name: 'ин компютер', isMain: false,
  dirs: root => (existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name) : []),
  read: readIf,
}];
for (const ref of (git('for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes/origin') || '').split('\n')) {
  if (!ref || ref === 'origin' || ref === 'origin/HEAD') continue;
  sources.push({
    name: ref, isMain: ref === MAIN,
    dirs: root => (git('ls-tree', '-d', '--name-only', ref, `${root}/`) || '').split('\n').filter(Boolean).map(p => p.split('/').pop()),
    read: file => git('show', `${ref}:${file}`),
  });
}

const status = text => (text === null ? null : /^status:\s*([\w-]+)/m.exec(text.split(/^---\s*$/m)[1] || '')?.[1] || 'draft');
const approved = text => ['approved', 'in-progress', 'review', 'done'].includes(status(text));

function inspect(source, id) {
  const archive = source.dirs('changes/archive').some(d => d.startsWith(`${id}-`));
  const folder = source.dirs('changes').find(d => d.startsWith(`${id}-`));
  if (archive) return { spec: 2, plan: 2, done: 0, total: 0, code: 2, check: 2, merged: source.isMain, where: source.name };
  if (!folder) return null;
  const read = file => source.read(`changes/${folder}/${file}`);
  const [spec, plan, evidence] = ['spec.md', 'plan.md', 'evidence.md'].map(read);
  const tasks = [...(plan || '').matchAll(/^\s*-\s+\[([ xX])\]\s+T\d+\s/gm)].map(m => m[1] !== ' ');
  const done = tasks.filter(Boolean).length;
  const acs = [...new Set([...(spec || '').matchAll(/^\s*-\s+(\d{3}-AC\d+)\s+[—–-]\s/gm)].map(m => m[1]))];
  const proven = acs.filter(ac => new RegExp(`^\\|\\s*${ac}\\s*\\|\\s*✅`, 'm').test(evidence || '')).length;
  const code = tasks.length && done === tasks.length ? 2 : done ? 1 : 0;
  const check = code === 2 && acs.length && proven === acs.length ? 2 : evidence ? 1 : 0;
  return {
    spec: spec === null ? 0 : approved(spec) ? 2 : 1,
    plan: plan === null ? 0 : approved(plan) ? 2 : 1,
    done, total: tasks.length, code, check, merged: source.isMain && check === 2, where: source.name,
  };
}

const score = s => (s.merged ? 1000 : 0) + s.check * 100 + s.code * 20 + (s.total ? (s.done / s.total) * 10 : 0) + s.plan * 3 + s.spec;
for (const f of features) {
  f.state = sources.map(s => inspect(s, f.id)).filter(Boolean).sort((a, b) => score(b) - score(a))[0] || null;
}
const isDone = f => Boolean(f?.state?.merged);
const byId = new Map(features.map(f => [f.id, f]));

function next(f) {
  const s = f.state;
  if (isDone(f)) return 'тамом';
  if (!s) {
    const wait = f.deps.filter(d => byId.has(d) && !isDone(byId.get(d)));
    if (f.wave > 1 && features.some(x => x.wave < f.wave && !isDone(x))) return f.wave === 4 ? 'баъди мавҷҳои 1-3' : `баъди мавҷи ${f.wave - 1}`;
    return `\`/aw:spec ${f.id}\`` + (wait.length ? `, код баъди ${wait.join(', ')}` : '');
  }
  if (s.spec < 2) return s.spec ? 'spec-ро хонда, тасдиқ кардан' : `\`/aw:spec ${f.id}\``;
  if (s.plan < 2) return s.plan ? 'планро хонда, тасдиқ кардан' : `\`/aw:plan ${f.id}\``;
  if (s.code < 2) return `\`/aw:implement ${f.id}\``;
  if (s.check < 2) return `\`/aw:verify ${f.id}\``;
  return 'PR ва merge ба main';
}

// ── output ──────────────────────────────────────────────────────────────────
const icon = v => ['⬜', '🔄', '✅'][v];
const mark = f => (isDone(f) ? '✅' : f.state ? '🔄' : '⬜');
const bar = (n, total) => { const k = total ? Math.round((n / total) * 10) : 0; return `${'█'.repeat(k)}${'░'.repeat(10 - k)} ${n} аз ${total}`; };
const count = list => list.filter(isDone).length;
const list = items => (items.length ? items.map(f => `- **${f.id}** ${f.name} (${f.owner}): ${next(f)}`).join('\n') : '- ҳоло нест');

const WAVES = { 1: 'Мавҷи 1 (MVP, то 26 декабр)', 2: 'Мавҷи 2', 3: 'Мавҷи 3', 4: 'Мавҷи охирин' };
const sorted = [...features].sort((a, b) => a.order - b.order);
const wave1 = sorted.filter(f => f.wave === 1);
const owners = [...new Set(wave1.map(f => f.owner))];
const now = new Date();
const pad = n => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

const table = items => ['| | Функсия | Масъул | Spec | План | Код | Санҷиш | Дар main | Қадами навбатӣ |', '|---|---|---|---|---|---|---|---|---|',
  ...items.map(f => {
    const s = f.state || { spec: 0, plan: 0, code: 0, check: 0, total: 0 };
    return `| ${mark(f)} | **${f.id}** ${f.name} | ${f.owner} | ${icon(s.spec)} | ${icon(s.plan)} | ${icon(s.code)}${s.total ? ` ${s.done}/${s.total}` : ''} | ${icon(s.check)} | ${icon(isDone(f) ? 2 : 0)} | ${next(f)} |`;
  })].join('\n');

const out = `# Роҳнамои Lahza

<!-- Ин файлро дастӣ тағйир надиҳед: node scripts/roadmap.mjs онро аз нав месозад. -->

Навсозӣ: ${stamp}${fetched ? '' : ' (бе маълумоти нав аз GitHub)'}

✅ тамом · 🔄 дар кор · ⬜ сар нашудааст

## Умумӣ

| Мавҷ | Тамом |
|---|---|
${Object.entries(WAVES).map(([n, title]) => { const w = sorted.filter(f => f.wave === Number(n)); return `| ${title} | ${bar(count(w), w.length)} |`; }).join('\n')}

## Мавҷи 1 аз рӯи одам

| Кӣ | Тамом | Дар кор | Мондааст |
|---|---|---|---|
${owners.map(o => { const m = wave1.filter(f => f.owner === o); const ids = x => x.map(f => f.id).join(', ') || '—'; return `| ${o} | ${ids(m.filter(isDone))} | ${ids(m.filter(f => f.state && !isDone(f)))} | ${ids(m.filter(f => !f.state))} |`; }).join('\n')}

## Ҳозир дар кор

${list(sorted.filter(f => f.state && !isDone(f)))}

## Навбатӣ барои ҳар кас

${list(owners.map(o => wave1.find(f => f.owner === o && !f.state)).filter(Boolean))}

${Object.entries(WAVES).map(([n, title]) => `## ${title}\n\n${table(sorted.filter(f => f.wave === Number(n)))}`).join('\n\n')}
`;
writeFileSync(join('.', 'ROADMAP.md'), out);
console.log(`ROADMAP.md нав шуд. Мавҷи 1: ${count(wave1)} аз ${wave1.length} тамом, ${wave1.filter(f => f.state && !isDone(f)).length} дар кор.`);
