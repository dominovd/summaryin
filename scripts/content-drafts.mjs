/**
 * Draft page copy with DeepSeek (summaryin). Source data is NOT changed: drafts go to
 * outputs/content-drafts/ for review, then are merged by hand.
 *
 *   node scripts/content-drafts.mjs caregiver-summary caregiver-certifications
 *   node scripts/content-drafts.mjs --all
 *
 * Each brief is docs/content/briefs/<name>.json:
 *   { "file": "src/data/professions.json", "key": "caregiver", "mode": "create" | "patch",
 *     "reference": "nursing", "context": [{ "file": "...", "key": "..." }],
 *     "keyword": "...", "variants": [...], "queries": [...], "tasks": [...] }
 * create: the model returns the whole entry, shaped like the reference entry.
 * patch:  the model returns only the fields to set on the existing entry.
 * edits:  for page files (.astro): { "file": "src/pages/index.astro", "mode": "edits", ... }.
 *         The model returns find/replace edits on visible copy; outputs/content-drafts/<name>.patched.astro
 *         is the page with the accepted edits applied.
 *
 * The prompt carries docs/content/text-requirements.md and docs/content/facts.md.
 * DEEPSEEK_API_KEY comes from the environment or from .env (gitignored).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*(DEEPSEEK_[A-Z_]+)\s*=\s*"?([^"\s]+)"?/);
    if (m) process.env[m[1]] ||= m[2];
  }
}
const KEY = process.env.DEEPSEEK_API_KEY;
if (!KEY) { console.error('DEEPSEEK_API_KEY missing (environment or .env)'); process.exit(1); }
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

const DOCS = path.join(ROOT, 'docs/content');
const RULES = fs.readFileSync(path.join(DOCS, 'text-requirements.md'), 'utf8');
const FACTS = fs.readFileSync(path.join(DOCS, 'facts.md'), 'utf8');
const OUT = path.join(ROOT, 'outputs/content-drafts');
fs.mkdirSync(OUT, { recursive: true });

const argv = process.argv.slice(2);
const names = argv.includes('--all')
  ? fs.readdirSync(path.join(DOCS, 'briefs')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
  : argv;
if (!names.length) { console.error('Usage: node scripts/content-drafts.mjs <brief> [...] | --all'); process.exit(1); }

const SYSTEM = `You write English website copy for SummaryIn, a free site with resume summary examples, job description lines and small resume writing tools.
You get the copy requirements (in Russian), the site facts, data entries in JSON and tasks for one page.
Return only JSON. For mode "create": {"value": <the whole new entry>}. For mode "patch": {"set": {<field>: <new value>}} with only the fields you change. For mode "edits": {"edits": [{"find": "...", "replace": "...", "why": "..."}]} where "find" is an exact substring of the page source that occurs once, and "replace" keeps the code valid (same quotes and escaping). In edits mode change only visible copy: titles, headings, paragraphs, FAQ strings, list items. Never touch imports, scripts, styles, class names, ids, hrefs or data attributes. To add an item, use the item before it as "find" and return that item followed by the new one.

Hard rules:
- Same JSON shape, field names and item keys as the reference or existing entry. Valid JSON, no comments.
- Every number, employer, system, state or date that the reader must supply is a placeholder in square brackets: [X], [X%], [X]+, [system], [state], [facility]. Never invent results, salaries, employers, reviews or statistics.
- Real credential names only. Rules differ by state, so never say a certificate is required everywhere. Keep duties inside the scope of the role.
- Claims about hiring are softened: "many", "often", "can".
- No em dash or en dash. US English. No Cyrillic in values. No buzzwords: results-driven, dynamic, seasoned, passionate, highly skilled, proven track record, leverage, detail-oriented professional, seamless, robust.
- Follow the keyword rules from the requirements: exact phrase in h1, shortAnswer and 3-5 FAQ questions, never forced into a sentence.`;

async function ask(user) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({
        model: MODEL, temperature: 0.4, max_tokens: 8000, response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }],
      }),
    });
    if (r.ok) {
      const j = await r.json();
      try { return { json: JSON.parse(j.choices[0].message.content), usage: j.usage }; } catch { console.warn('  bad JSON, retry', attempt); }
    } else console.warn('  HTTP', r.status, (await r.text()).slice(0, 200), 'retry', attempt);
    await new Promise((res) => setTimeout(res, 3000 * attempt));
  }
  throw new Error('DeepSeek failed 3 times');
}

const load = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const BUZZ = /\b(results-driven|dynamic|seasoned|passionate|highly skilled|proven track record|leverag\w*|detail-oriented professional|seamless|robust)\b/i;

/** Problems in every string of a value: dashes, Cyrillic, buzzwords, numbers outside brackets. */
function lint(value, where = '') {
  const out = [];
  const walk = (v, p) => {
    if (typeof v === 'string') {
      if (/[—–]/.test(v)) out.push(`${p}: long or en dash`);
      if (/[А-Яа-яЁёІіЇїЄє]/.test(v)) out.push(`${p}: Cyrillic`);
      if (BUZZ.test(v)) out.push(`${p}: buzzword "${v.match(BUZZ)[0]}"`);
      const bare = v.replace(/\[[^\]]*\]/g, '').match(/\b\d[\d,.]*\+?%?/g);
      if (bare && /examples|paragraphs|duties|objectives|skills\[\d+\]\.line|certifications/.test(p)) out.push(`${p}: number outside brackets (${bare.join(', ')})`);
      if (/^objectives/.test(p) && /\b(I|my|me)\b/.test(v)) out.push(`${p}: first person`);
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
  };
  walk(value, where);
  return out;
}

function shapeProblems(value, reference, extra = []) {
  const out = [];
  if (!reference) return out;
  for (const k of Object.keys(reference)) if (!(k in value)) out.push(`missing field ${k}`);
  for (const k of Object.keys(value)) if (!(k in reference) && !extra.includes(k)) out.push(`extra field ${k}`);
  if (reference.examples && value.examples) {
    const counts = ['entry', 'mid', 'senior'].map((l) => value.examples[l]?.length ?? 0).join('/');
    if (counts !== '6/7/7') out.push(`examples ${counts}, expected 6/7/7`);
  }
  return out;
}

const report = [];
const countKw = (text, kw) => (text.match(new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ -]'), 'gi')) || []).length;
for (const name of names) {
  const brief = JSON.parse(fs.readFileSync(path.join(DOCS, 'briefs', `${name}.json`), 'utf8'));
  if (brief.mode === 'edits') {
    const src = fs.readFileSync(path.join(ROOT, brief.file), 'utf8');
    const user = [
      `# Copy requirements\n${RULES}`, `# Site facts\n${FACTS}`,
      `# Mode: edits. Page source ${brief.file}\n\`\`\`astro\n${src}\n\`\`\``,
      `# Keyword\nExact: ${brief.keyword}\nVariants: ${(brief.variants || []).join(', ')}`,
      brief.queries?.length ? `# Search queries this page gets (Google Search Console, 90 days)\n${brief.queries.join('\n')}` : '',
      `# Tasks\n${brief.tasks.map((t, i) => `${i + 1}. ${t}`).join('\n')}`,
    ].filter(Boolean).join('\n\n');
    console.log(`${name}: asking ${MODEL}...`);
    const t = Date.now();
    const { json, usage } = await ask(user);
    let patched = src;
    const edits = (json.edits || []).map((e) => {
      const problems = [];
      const n = e.find ? patched.split(e.find).length - 1 : 0;
      if (n !== 1) problems.push(`find occurs ${n} times`);
      problems.push(...lint(e.replace || '', 'replace'));
      if (/class=|href=|data-|import |<script|<style/.test(e.find || '') && !/class=|href=|data-/.test(e.replace || '')) problems.push('touches markup attributes');
      if (!problems.length) patched = patched.replace(e.find, () => e.replace);
      return { ...e, ok: !problems.length, problems };
    });
    const counts = { keyword: brief.keyword, before: countKw(src, brief.keyword), after: countKw(patched, brief.keyword) };
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({ brief: name, file: brief.file, mode: 'edits', counts, edits }, null, 2));
    fs.writeFileSync(path.join(OUT, `${name}.patched${path.extname(brief.file)}`), patched);
    const bad = edits.filter((e) => !e.ok);
    console.log(`  ${edits.length} edits, ${bad.length} rejected, '${brief.keyword}' ${counts.before} -> ${counts.after}, ${Math.round((Date.now() - t) / 1000)} s, tokens ${usage?.total_tokens ?? '?'}`);
    report.push(`## ${name} (edits ${brief.file}) '${brief.keyword}' ${counts.before} -> ${counts.after}\n\n` + edits.map((e) =>
      `- ${e.ok ? 'OK' : 'REJECTED: ' + e.problems.join(', ')} | ${e.why || ''}\n  - was: ${e.find}\n  - now: ${e.replace}`).join('\n') + '\n');
    continue;
  }
  const data = load(brief.file);
  const current = data[brief.key] ?? null;
  const reference = brief.reference ? data[brief.reference] : null;
  const context = (brief.context || []).map((c) => `## ${c.file} → "${c.key}"\n${JSON.stringify(load(c.file)[c.key], null, 1)}`).join('\n\n');
  const user = [
    `# Copy requirements\n${RULES}`,
    `# Site facts\n${FACTS}`,
    `# Mode: ${brief.mode}. Target: ${brief.file} → "${brief.key}"`,
    reference ? `# Reference entry "${brief.reference}" (shape and tone; do not copy its sentences)\n${JSON.stringify(reference, null, 1)}` : '',
    current ? `# Current entry "${brief.key}"\n${JSON.stringify(current, null, 1)}` : '',
    context ? `# Related data\n${context}` : '',
    `# Keyword\nExact: ${brief.keyword}\nVariants: ${(brief.variants || []).join(', ')}`,
    brief.queries?.length ? `# Search queries this page gets (Google Search Console, 90 days)\n${brief.queries.join('\n')}` : '',
    `# Tasks\n${brief.tasks.map((t, i) => `${i + 1}. ${t}`).join('\n')}`,
  ].filter(Boolean).join('\n\n');

  console.log(`${name}: asking ${MODEL}...`);
  const t = Date.now();
  const { json, usage } = await ask(user);
  const value = brief.mode === 'create' ? json.value : json.set;
  const problems = !value || typeof value !== 'object' ? ['no value in answer'] : [
    ...(brief.mode === 'create' ? shapeProblems(value, reference, brief.newFields || []) : Object.keys(value).filter((k) => current && !(k in current) && !(brief.newFields || []).includes(k)).map((k) => `unexpected new field ${k}`)),
    ...lint(value),
  ];
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({ brief: name, file: brief.file, key: brief.key, mode: brief.mode, problems, value }, null, 2));
  console.log(`  ${problems.length} problems, ${Math.round((Date.now() - t) / 1000)} s, tokens ${usage?.total_tokens ?? '?'}`);
  report.push(`## ${name} (${brief.mode} ${brief.file} → ${brief.key})\n\n${problems.length ? problems.map((p) => `- ${p}`).join('\n') : '- no problems found by the script'}\n`);
}
fs.writeFileSync(path.join(OUT, 'REVIEW.md'), `# DeepSeek drafts ${new Date().toISOString().slice(0, 10)}\n\n${report.join('\n')}`);
console.log('\nDone. Review: outputs/content-drafts/REVIEW.md');
