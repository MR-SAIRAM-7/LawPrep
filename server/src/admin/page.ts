/**
 * The admin page served at /admin: a small dependency-free single-page app over
 * /admin/api. The admin token is kept in sessionStorage for the tab only.
 */

export const ADMIN_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>LawPrep Admin</title>
<link rel="stylesheet" href="/admin/app.css">
<link rel="manifest" href="/admin/manifest.webmanifest">
<link rel="icon" href="/admin/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/admin/icon.svg">
<meta name="theme-color" content="#2b3f9e">
</head>
<body>
<header class="top">
  <div class="brand"><strong>LawPrep</strong><span>TG LAWCET content admin</span></div>
  <nav id="tabs" hidden>
    <button data-tab="overview">Overview</button>
    <button data-tab="generate">Generate</button>
    <button data-tab="review">Review</button>
    <button data-tab="pyq">PYQ papers</button>
    <button data-tab="coverage">Coverage</button>
    <button data-tab="reports">Reports</button>
    <button data-tab="announcements">Announcements</button>
    <button data-tab="runs">Runs</button>
    <button data-tab="settings">Settings</button>
    <button data-tab="blueprint">Exam blueprint</button>
    <button id="logout" class="ghost">Sign out</button>
  </nav>
</header>
<main id="app"></main>
<div id="toast" role="status" aria-live="polite"></div>
<script src="/admin/app.js"></script>
</body>
</html>`;

export const ADMIN_CSS = `
:root{--bg:#f6f7fb;--surface:#fff;--text:#16181d;--muted:#5d6472;--border:#dfe3ea;--primary:#2b3f9e;--primary-soft:#e4e8f9;--ok:#1f7a4d;--ok-soft:#e3f4ea;--warn:#9a5b00;--warn-soft:#fdf0db;--bad:#b3261e;--bad-soft:#fbe4e2;--radius:10px}
@media (prefers-color-scheme:dark){:root{--bg:#111318;--surface:#1b1e25;--text:#e8eaf0;--muted:#a0a7b6;--border:#2e333d;--primary:#9fb0ff;--primary-soft:#262d4d;--ok:#7fd3a3;--ok-soft:#1d3327;--warn:#f0c070;--warn-soft:#3a2e16;--bad:#ffa59e;--bad-soft:#3d1f1d}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Telugu",sans-serif}
.top{background:var(--surface);border-bottom:1px solid var(--border);padding:12px 16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;position:sticky;top:0;z-index:2}
.brand{display:flex;flex-direction:column}.brand span{color:var(--muted);font-size:13px}
nav{display:flex;flex-wrap:wrap;gap:4px}
nav button{background:none;border:0;color:var(--muted);padding:8px 10px;border-radius:8px;cursor:pointer;font:inherit}
nav button.active{background:var(--primary-soft);color:var(--primary);font-weight:600}
main{max-width:1100px;margin:0 auto;padding:16px}
h2{font-size:18px;margin:8px 0 12px}h3{font-size:15px;margin:16px 0 8px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:16px;margin-bottom:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}
.stat .n{font-size:24px;font-weight:700}.stat .l{color:var(--muted);font-size:13px}
label{display:block;font-size:13px;color:var(--muted);margin:10px 0 4px}
input,select,textarea{width:100%;padding:9px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--text);font:inherit}
textarea{min-height:140px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.row>*{flex:0 0 auto}
button.btn{background:var(--primary);color:#fff;border:0;padding:9px 14px;border-radius:8px;font:inherit;font-weight:600;cursor:pointer;min-height:40px}
button.btn.secondary{background:var(--primary-soft);color:var(--primary)}
button.btn.danger{background:var(--bad-soft);color:var(--bad)}
button.btn:disabled{opacity:.5;cursor:default}
button.ghost{border:1px solid var(--border)!important}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--border);vertical-align:top}
th{color:var(--muted);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.03em}
.scroll{overflow-x:auto}
.pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;background:var(--primary-soft);color:var(--primary)}
.pill.ok{background:var(--ok-soft);color:var(--ok)}.pill.warn{background:var(--warn-soft);color:var(--warn)}.pill.bad{background:var(--bad-soft);color:var(--bad)}
.muted{color:var(--muted)}.small{font-size:13px}
.q{border-top:1px solid var(--border);padding:12px 0}
.q ol{margin:6px 0 6px 20px;padding:0}.q li.correct{color:var(--ok);font-weight:600}
pre.log{background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:10px;max-height:420px;overflow:auto;font-size:12px;white-space:pre-wrap}
.bar{height:8px;background:var(--primary-soft);border-radius:4px;overflow:hidden}.bar>i{display:block;height:100%;background:var(--primary)}
#toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--text);color:var(--bg);padding:10px 16px;border-radius:8px;opacity:0;transition:opacity .2s;pointer-events:none;max-width:90vw}
#toast.show{opacity:1}
.login{max-width:420px;margin:60px auto}
`;

export const ADMIN_JS = String.raw`(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const app = $('#app');
  const SECTIONS = { GK_MA: 'Part A · GK & Mental Ability', CURRENT_AFFAIRS: 'Part B · Current Affairs', LAW_APTITUDE: 'Part C · Aptitude for Law' };
  let token = sessionStorage.getItem('lawprep.admin') || '';
  let topics = null;

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3500); };
  const pill = (s) => {
    const tone = { published: 'ok', succeeded: 'ok', reviewed: 'ok', draft: 'warn', running: 'warn', partial: 'warn', skipped: '', open: 'warn', failed: 'bad', retired: 'bad', ai_verified: '' }[s] ?? '';
    return '<span class="pill ' + tone + '">' + esc(String(s).replace('_', ' ')) + '</span>';
  };

  async function api(path, opts = {}) {
    const res = await fetch('/admin/api' + path, {
      method: opts.method || 'GET',
      headers: { Authorization: 'Bearer ' + token, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { logout(); throw new Error('Signed out: the token was not accepted'); }
    if (!res.ok && res.status !== 422) {
      const issues = (data.issues || []).slice(0, 3).map((i) => (i.path ? i.path + ': ' : '') + i.message).join('; ');
      throw new Error((data.message || ('Request failed (' + res.status + ')')) + (issues ? ' — ' + issues : ''));
    }
    return data;
  }

  function logout() { token = ''; sessionStorage.removeItem('lawprep.admin'); $('#tabs').hidden = true; renderLogin(); }
  $('#logout').addEventListener('click', logout);

  function renderLogin() {
    app.innerHTML = '<div class="card login"><h2>Sign in</h2><p class="muted small">Enter the ADMIN_TOKEN set on the server.</p>' +
      '<form id="login"><label for="tok">Admin token</label><input id="tok" type="password" autocomplete="current-password" required>' +
      '<div class="row" style="margin-top:12px"><button class="btn" type="submit">Sign in</button></div></form></div>';
    $('#login').addEventListener('submit', async (e) => {
      e.preventDefault();
      token = $('#tok').value.trim();
      try { await api('/overview'); sessionStorage.setItem('lawprep.admin', token); $('#tabs').hidden = false; go('overview'); }
      catch (err) { toast(err.message); }
    });
  }

  const tabs = { overview, generate, review, pyq, coverage, reports, announcements, runs, settings: settingsTab, blueprint: blueprintTab };
  function go(name) {
    document.querySelectorAll('nav button[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    app.innerHTML = '<p class="muted">Loading…</p>';
    tabs[name]().catch((e) => { app.innerHTML = '<div class="card"><p>' + esc(e.message) + '</p></div>'; });
  }
  document.querySelectorAll('nav button[data-tab]').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));

  async function topicOptions(section) {
    if (!topics) topics = await api('/coverage');
    const s = topics.find((x) => x.section === section);
    return '<option value="">Auto (thinnest topic vs. TG mix)</option>' + (s ? s.topics.map((t) => '<option value="' + t.topic + '">' + esc(t.label) + '</option>').join('') : '');
  }

  async function overview() {
    const o = await api('/overview');
    const sum = (rows, f) => rows.filter(f).reduce((n, r) => n + r.n, 0);
    const g = o.generation;
    app.innerHTML =
      '<h2>' + esc(o.exam) + '</h2>' +
      '<div class="grid">' +
      [['Published sets', sum(o.sets, (r) => r.status === 'published')], ['Previous-year papers', sum(o.sets, (r) => r.kind === 'pyq_paper')],
       ['Waiting for review', sum(o.sets, (r) => r.status === 'draft') + sum(o.cards, (r) => r.status === 'draft') + sum(o.materials, (r) => r.status === 'draft')],
       ['Concept cards', sum(o.cards, (r) => r.status === 'published')], ['Study notes', sum(o.materials, (r) => r.status === 'published')],
       ['Open reports', o.openReports], ['Devices (push)', o.devices], ['News headlines', o.newsItems]]
        .map(([l, n]) => '<div class="card stat"><div class="n">' + n + '</div><div class="l">' + l + '</div></div>').join('') +
      '</div>' +
      '<div class="card"><h3>Published questions by part</h3>' +
      Object.keys(SECTIONS).map((s) => { const n = (o.publishedQuestionsBySection.find((r) => r.section === s) || { n: 0 }).n; return '<div class="row"><span style="min-width:240px">' + SECTIONS[s] + '</span><strong>' + n + '</strong></div>'; }).join('') + '</div>' +
      '<div class="card"><h3>Automatic generation</h3>' +
      (!g.writer ? '<p><span class="pill bad">No model</span> Add at least one API key on the server: <code>ANTHROPIC_API_KEY</code>, <code>GEMINI_API_KEY</code>, <code>GROQ_API_KEY</code> or <code>OPENAI_API_KEY</code>.</p>'
        : '<p class="small"><strong>Writes:</strong> ' + esc(g.writer) + '<br><strong>Checks:</strong> ' + esc(g.checker) + '</p>') +
      (g.missingKeys.length ? '<p class="small"><span class="pill warn">No key</span> ' + esc(g.missingKeys.join(', ')) + ' (listed in Settings)</p>' : '') +
      '<p class="small muted">' + (g.enabled ? 'Every day at ' + esc(g.dailyTime) + ' (' + esc(g.timezone) + ')' + (g.nextRun ? ' · next ' + fmt(g.nextRun) : '') : 'Automatic runs are off') +
      ' · daily: ' + g.daily.cards + ' cards, ' + g.daily.notes + ' notes, ' + g.daily.practiceSets + ' practice sets' +
      ' · model papers: ' + (g.papers.days.length && g.papers.perDay ? g.papers.perDay + ' on ' + esc(g.papers.days.join(', ')) : 'none') +
      ' · ' + (g.autoPublish ? 'publishes after checks' : 'waits for your review') + ' · Telugu ' + (g.telugu ? 'on' : 'off') +
      ' · <a href="#" id="toSettings">change</a></p>' +
      (g.running ? '<p><span class="pill warn">Running</span> since ' + fmt(g.running.startedAt) + '</p>' : '') + '</div>' +
      '<div class="card"><h3>Recent runs</h3>' + runsTable(o.recentRuns) + '</div>';
    bindRunLinks();
    $('#toSettings').onclick = (e) => { e.preventDefault(); go('settings'); };
  }

  function runsTable(list) {
    if (!list.length) return '<p class="muted">No runs yet.</p>';
    return '<div class="scroll"><table><tr><th>Started</th><th>Plan</th><th>Trigger</th><th>Status</th><th>Result</th></tr>' +
      list.map((r) => '<tr><td><a href="#" data-run="' + r.id + '">' + fmt(r.startedAt) + '</a></td><td>' + esc(r.planKey) + '</td><td>' + esc(r.trigger) + '</td><td>' + pill(r.status) + '</td><td class="small">' +
        (r.stats ? r.stats.sets + ' sets · ' + r.stats.questions + ' q · ' + r.stats.cards + ' cards · ' + r.stats.materials + ' notes' : '') + (r.error ? '<div class="muted">' + esc(r.error) + '</div>' : '') + '</td></tr>').join('') + '</table></div>';
  }
  function bindRunLinks() { document.querySelectorAll('[data-run]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); showRun(a.dataset.run); })); }

  async function showRun(id) {
    const { run } = await api('/runs/' + id);
    app.innerHTML = '<div class="card"><div class="row"><h2 style="flex:1">Run ' + esc(run.planKey) + '</h2>' + pill(run.status) + '</div>' +
      '<p class="small muted">Started ' + fmt(run.startedAt) + ' · finished ' + fmt(run.finishedAt) + ' · trigger ' + esc(run.trigger) + '</p>' +
      (run.stats ? '<p>' + (run.stats.papers || 0) + ' model papers, ' + run.stats.cards + ' cards, ' + run.stats.materials + ' notes, ' + run.stats.sets + ' sets (' + run.stats.questions + ' questions) · ' + run.stats.rejected + ' rejected by checks · tokens ' + run.stats.inputTokens + ' in / ' + run.stats.outputTokens + ' out</p>' +
        (run.stats.models && Object.keys(run.stats.models).length ? '<div class="scroll"><table><tr><th>Model</th><th>Calls</th><th>Tokens in</th><th>Tokens out</th></tr>' + Object.entries(run.stats.models).map(([m, u]) => '<tr><td>' + esc(m) + '</td><td>' + u.calls + '</td><td>' + u.inputTokens + '</td><td>' + u.outputTokens + '</td></tr>').join('') + '</table></div>' : '') : '') +
      (run.error ? '<p><span class="pill bad">Error</span> ' + esc(run.error) + '</p>' : '') +
      '<pre class="log">' + esc((run.log || []).map((l) => l.at.slice(11, 19) + ' ' + l.level.toUpperCase().padEnd(5) + ' ' + l.message).join('\n')) + '</pre>' +
      '<div class="row"><button class="btn secondary" id="back">Back</button><button class="btn secondary" id="refresh">Refresh</button></div></div>';
    $('#back').onclick = () => go('runs');
    $('#refresh').onclick = () => showRun(id);
    if (run.status === 'running') setTimeout(() => { if ($('#refresh')) showRun(id); }, 5000);
  }

  async function generate() {
    app.innerHTML = '<h2>Generate content</h2>' +
      '<div class="card"><h3>Today’s plan</h3><p class="small muted">Runs the daily plan now (it also runs on its own schedule). Running it twice on the same day never duplicates content.</p><button class="btn" id="daily">Run today’s plan</button></div>' +
      '<div class="card"><h3>Something specific</h3><div class="grid">' +
      '<div><label for="type">What</label><select id="type"><option value="set">Practice set</option><option value="card">Concept card</option><option value="material">Study note</option><option value="mock">Full TG LAWCET model paper (120 Q)</option></select></div>' +
      '<div><label for="section">Part</label><select id="section">' + Object.entries(SECTIONS).map(([k, v]) => '<option value="' + k + '"' + (k === 'LAW_APTITUDE' ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></div>' +
      '<div><label for="topic">Topic</label><select id="topic"></select></div>' +
      '<div><label for="count">Questions</label><input id="count" type="number" min="5" max="40" value="15"></div></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn" id="custom">Generate</button></div></div>';
    const refreshTopics = async () => { $('#topic').innerHTML = await topicOptions($('#section').value); };
    $('#section').onchange = refreshTopics; await refreshTopics();
    $('#type').onchange = () => { const mock = $('#type').value === 'mock'; $('#section').disabled = mock; $('#topic').disabled = mock; $('#count').disabled = mock || $('#type').value !== 'set'; };
    const start = async (body) => { try { const r = await api('/generate', { method: 'POST', body }); toast('Started'); showRun(r.runId); } catch (e) { toast(e.message); } };
    $('#daily').onclick = () => start({ plan: 'daily' });
    $('#custom').onclick = () => {
      const type = $('#type').value;
      const task = type === 'mock' ? { type } : { type, section: $('#section').value, ...($('#topic').value ? { topic: $('#topic').value } : {}), ...(type === 'set' ? { count: Number($('#count').value) } : {}) };
      start({ plan: 'custom', tasks: [task] });
    };
  }

  async function review() {
    const [sets, cards, mats] = await Promise.all([api('/sets?status=draft&limit=50'), api('/cards?status=draft&limit=50'), api('/materials?status=draft&limit=50')]);
    const recent = await api('/sets?origin=ai&status=published&limit=15');
    const setRows = (list) => list.items.map((s) => '<tr><td><a href="#" data-set="' + esc(s.id) + '">' + esc(s.title) + '</a><div class="small muted">' + esc(s.id) + '</div></td><td>' + s.questionCount + '</td><td>' + pill(s.status) + '</td><td>' + fmt(s.createdAt) + '</td></tr>').join('');
    const docRows = (list, kind) => list.items.map((d) => '<tr><td><a href="#" data-doc="' + kind + ':' + esc(d.id) + '">' + esc(d.title) + '</a><div class="small muted">' + esc(d.id) + '</div></td><td>' + esc(d.topic) + '</td><td>' + pill(d.reviewStatus) + '</td></tr>').join('');
    app.innerHTML = '<h2>Review</h2>' +
      '<div class="card"><h3>Sets waiting for review (' + sets.total + ')</h3>' + (sets.items.length ? '<div class="scroll"><table><tr><th>Set</th><th>Q</th><th>Status</th><th>Created</th></tr>' + setRows(sets) + '</table></div>' : '<p class="muted">Nothing waiting. With CONTENT_AUTO_PUBLISH on, checked content is published directly; you can still review it below.</p>') + '</div>' +
      '<div class="card"><h3>Cards and notes waiting (' + (cards.total + mats.total) + ')</h3>' + (cards.items.length + mats.items.length ? '<div class="scroll"><table><tr><th>Title</th><th>Topic</th><th>Review</th></tr>' + docRows(cards, 'cards') + docRows(mats, 'materials') + '</table></div>' : '<p class="muted">Nothing waiting.</p>') + '</div>' +
      '<div class="card"><h3>Recently published AI sets</h3>' + (recent.items.length ? '<div class="scroll"><table><tr><th>Set</th><th>Q</th><th>Status</th><th>Created</th></tr>' + setRows(recent) + '</table></div>' : '<p class="muted">None yet.</p>') + '</div>';
    document.querySelectorAll('[data-set]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); showSet(a.dataset.set); }));
    document.querySelectorAll('[data-doc]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const [k, id] = a.dataset.doc.split(':'); showDoc(k, id); }));
  }

  const loc = (t) => (t ? esc(t.en) + (t.te ? '<div class="muted small">' + esc(t.te) + '</div>' : '') : '');

  async function showSet(id) {
    const { set } = await api('/sets/' + encodeURIComponent(id));
    app.innerHTML = '<div class="card"><div class="row"><h2 style="flex:1">' + esc(set.title) + '</h2>' + pill(set.status) + '</div>' +
      '<p class="small muted">' + esc(set.id) + ' · v' + set.version + ' · ' + set.questions.length + ' questions · ' + esc(set.kind) + ' · ' + esc(set.meta.origin) + '</p>' +
      '<div class="row"><button class="btn" id="approve">Approve all &amp; publish</button><button class="btn secondary" id="publish">Publish</button><button class="btn secondary" id="draft">Back to draft</button><button class="btn danger" id="retire">Retire</button>' +
      (set.kind === 'pyq_paper' && set.questions.some((q) => !q.explanation) ? '<button class="btn secondary" id="explain">Write missing explanations with AI</button>' : '') +
      '<button class="btn secondary" id="back">Back</button></div>' +
      set.questions.map((q) => {
        const keyIdx = q.options.findIndex((o) => o.key === q.correct);
        return '<div class="q"><div class="small muted">Q' + q.position + ' · ' + esc(q.topic) + ' · ' + esc(q.difficulty || '') + ' · ' + pill(q.reviewStatus) + ' · ' + esc(q.id) + '</div>' +
          (q.passage ? '<details><summary>Passage</summary>' + loc(q.passage.text) + '</details>' : '') +
          '<div><strong>' + loc(q.question) + '</strong></div>' +
          (q.match ? '<div class="small">List I: ' + q.match.left.map((x, i) => 'abcdef'[i] + ') ' + esc(x.en)).join('; ') + '<br>List II: ' + q.match.right.map((x, i) => ['i', 'ii', 'iii', 'iv', 'v', 'vi'][i] + ') ' + esc(x.en)).join('; ') + '</div>' : '') +
          '<ol>' + q.options.map((o, i) => '<li class="' + (i === keyIdx ? 'correct' : '') + '">' + loc(o.text) + '</li>').join('') + '</ol>' +
          (q.explanation ? '<div class="small">' + loc(q.explanation) + '</div>' : '<div class="small muted">No explanation</div>') +
          (q.lawVersionNote ? '<div class="small"><span class="pill warn">Law note</span> ' + esc(q.lawVersionNote) + '</div>' : '') +
          '<div class="small muted">' + esc(q.source || '') + '</div>' +
          '<div class="row" style="margin-top:6px"><label class="small" style="margin:0">Correct option</label><select data-key="' + esc(q.id) + '" style="width:auto">' + q.options.map((o, i) => '<option value="' + o.key + '"' + (i === keyIdx ? ' selected' : '') + '>' + (i + 1) + '</option>').join('') + '</select></div></div>';
      }).join('') + '</div>';
    const act = (path, body, msg) => async () => { try { await api(path, { method: 'POST', body }); toast(msg); showSet(id); } catch (e) { toast(e.message); } };
    $('#approve').onclick = act('/sets/' + encodeURIComponent(id) + '/approve', {}, 'Approved and published');
    $('#publish').onclick = act('/sets/' + encodeURIComponent(id) + '/status', { status: 'published' }, 'Published');
    $('#draft').onclick = act('/sets/' + encodeURIComponent(id) + '/status', { status: 'draft' }, 'Moved to draft');
    $('#retire').onclick = () => { if (confirm('Retire this set? It disappears from the app; past attempts stay.')) act('/sets/' + encodeURIComponent(id) + '/status', { status: 'retired' }, 'Retired')(); };
    $('#back').onclick = () => go('review');
    if ($('#explain')) $('#explain').onclick = async () => { try { const r = await api('/generate', { method: 'POST', body: { plan: 'custom', tasks: [{ type: 'explain', setId: id }] } }); toast('Writing explanations…'); showRun(r.runId); } catch (e) { toast(e.message); } };
    document.querySelectorAll('[data-key]').forEach((sel) => sel.addEventListener('change', async () => {
      if (!confirm('Change the answer key? Every past result on the phone will be re-scored with the new key.')) { showSet(id); return; }
      try { await api('/questions/' + encodeURIComponent(sel.dataset.key), { method: 'PATCH', body: { correct: sel.value } }); toast('Answer key updated'); showSet(id); } catch (e) { toast(e.message); }
    }));
  }

  async function showDoc(kind, id) {
    const { item, status } = await api('/' + kind + '/' + encodeURIComponent(id));
    const sections = (item.sections || []).map((s) => '<h3>' + loc(s.heading) + '</h3><div>' + loc(s.body) + '</div>' + (s.bullets.length ? '<ul>' + s.bullets.map((b) => '<li>' + loc(b) + '</li>').join('') + '</ul>' : '')).join('');
    app.innerHTML = '<div class="card"><div class="row"><h2 style="flex:1">' + loc(item.title) + '</h2>' + pill(status) + ' ' + pill(item.reviewStatus) + '</div>' +
      '<p class="small muted">' + esc(item.id) + ' · ' + esc(item.topic) + ' · v' + item.version + '</p>' +
      (item.explanation ? '<div>' + loc(item.explanation) + '</div>' : '') + (item.summary ? '<div>' + loc(item.summary) + '</div>' : '') + sections +
      (item.remember ? '<p><strong>Remember:</strong> ' + loc(item.remember) + '</p>' : '') + (item.trap ? '<p><strong>Trap:</strong> ' + loc(item.trap) + '</p>' : '') +
      ((item.keyReferences || []).length ? '<h3>References</h3><ul>' + item.keyReferences.map((r) => '<li><strong>' + esc(r.label) + '</strong> ' + esc(r.detail || '') + '</li>').join('') + '</ul>' : '') +
      '<p class="small muted">Sources: ' + esc((item.sources || []).join('; ')) + '</p>' +
      '<div class="row"><button class="btn" id="approve">Approve &amp; publish</button><button class="btn secondary" id="draft">Back to draft</button><button class="btn danger" id="retire">Retire</button><button class="btn secondary" id="back">Back</button></div></div>';
    const act = (path, body, msg) => async () => { try { await api(path, { method: 'POST', body }); toast(msg); showDoc(kind, id); } catch (e) { toast(e.message); } };
    $('#approve').onclick = act('/' + kind + '/' + encodeURIComponent(id) + '/approve', {}, 'Approved');
    $('#draft').onclick = act('/' + kind + '/' + encodeURIComponent(id) + '/status', { status: 'draft' }, 'Moved to draft');
    $('#retire').onclick = act('/' + kind + '/' + encodeURIComponent(id) + '/status', { status: 'retired' }, 'Retired');
    $('#back').onclick = () => go('review');
  }

  async function pyq() {
    const papers = await api('/sets?limit=100');
    const list = papers.items.filter((s) => s.kind === 'pyq_paper');
    app.innerHTML = '<h2>Previous-year TG LAWCET papers</h2>' +
      '<div class="card"><p class="small">Papers you add here become full timed papers in the app, feed PYQ-only practice, set the topic mix the generator follows, and give it real examples of the TG LAWCET style. Use the official question paper and the <strong>official final key</strong> for the right shift.</p>' +
      '<p class="small muted">CSV columns: <code>section, topic, q_en, q_te, opt_1_en … opt_4_en, opt_1_te … opt_4_te, correct</code> (1–4), optional <code>expl_en, expl_te, subtopic, difficulty, list1_en, list2_en, passage_id, passage_en, passage_te, law_version_note</code>. See docs/CONTENT_GUIDE.md.</p>' +
      '<div class="grid"><div><label for="year">Year</label><input id="year" type="number" min="2008" max="2100" value="' + (new Date().getFullYear() - 1) + '"></div><div><label for="shift">Shift</label><input id="shift" type="number" min="1" max="9" value="1"></div><div><label for="dur">Minutes</label><input id="dur" type="number" min="10" max="240" value="90"></div></div>' +
      '<label for="title">Title (optional)</label><input id="title" placeholder="TG LAWCET 2025 previous-year paper">' +
      '<label for="csv">Paste CSV (or choose a file)</label><input id="file" type="file" accept=".csv,text/csv"><textarea id="csv" spellcheck="false"></textarea>' +
      '<label class="row" style="color:var(--text)"><input id="official" type="checkbox" style="width:auto"> The answers are from the official final key</label>' +
      '<label class="row" style="color:var(--text)"><input id="publish" type="checkbox" style="width:auto" checked> Publish to the app now</label>' +
      '<div class="row" style="margin-top:12px"><button class="btn secondary" id="check">Check</button><button class="btn" id="import">Import paper</button></div><div id="result"></div></div>' +
      '<div class="card"><h3>Papers on the server</h3>' + (list.length ? '<div class="scroll"><table><tr><th>Paper</th><th>Q</th><th>Status</th><th>Version</th></tr>' + list.map((s) => '<tr><td><a href="#" data-set="' + esc(s.id) + '">' + esc(s.title) + '</a><div class="small muted">' + esc(s.id) + '</div></td><td>' + s.questionCount + '</td><td>' + pill(s.status) + '</td><td>v' + s.version + '</td></tr>').join('') + '</table></div>' : '<p class="muted">No previous-year papers yet. Until you add some, the generator uses an estimated TG LAWCET topic mix.</p>') + '</div>';
    $('#file').onchange = async () => { const f = $('#file').files[0]; if (f) $('#csv').value = await f.text(); };
    document.querySelectorAll('[data-set]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); showSet(a.dataset.set); }));
    const send = async (dryRun) => {
      if (!$('#official').checked) { toast('Confirm the answers are from the official final key'); return; }
      try {
        const r = await api('/pyq/import', { method: 'POST', body: { csv: $('#csv').value, year: Number($('#year').value), shift: Number($('#shift').value), durationMin: Number($('#dur').value) || undefined, title: $('#title').value || undefined, officialKey: true, publish: $('#publish').checked, dryRun } });
        $('#result').innerHTML = r.errors && r.errors.length
          ? '<h3>Fix these rows</h3><ul>' + r.errors.map((e) => '<li class="small">' + esc(e) + '</li>').join('') + '</ul>'
          : '<p>' + pill(dryRun ? 'checked' : 'published') + ' ' + esc(r.setId) + ': ' + r.questions + ' questions (' + Object.entries(r.bySection).map(([k, v]) => k + ' ' + v).join(', ') + ')' + (r.saved ? ', ' + r.saved.action + ' v' + r.saved.version : '') + '. ' + (r.missingExplanations ? r.missingExplanations + ' without explanations — open the paper and choose "Write missing explanations with AI".' : '') + '</p>';
        if (!dryRun && !(r.errors && r.errors.length)) toast('Paper imported');
      } catch (e) { toast(e.message); }
    };
    $('#check').onclick = () => send(true);
    $('#import').onclick = () => send(false);
  }

  async function coverage() {
    topics = await api('/coverage');
    app.innerHTML = '<h2>Coverage against the TG LAWCET mix</h2><p class="small muted">Weights come from the previous-year papers you upload (blended with an estimate until there are enough). The generator fills the topics furthest below their share first.</p>' +
      topics.map((s) => {
        const total = s.topics.reduce((n, t) => n + t.questions, 0) || 1;
        return '<div class="card"><div class="row"><h3 style="flex:1">' + SECTIONS[s.section] + '</h3><span class="pill">' + esc(s.weightSource) + ' · ' + s.pyqQuestions + ' PYQs</span></div><div class="scroll"><table><tr><th>Topic</th><th>TG share</th><th>Current share</th><th>PYQs</th><th>Questions</th><th>Cards</th><th>Notes</th></tr>' +
          s.topics.sort((a, b) => b.weight - a.weight).map((t) => '<tr><td>' + esc(t.label) + '</td><td>' + Math.round(t.weight * 100) + '%</td><td style="min-width:120px"><div class="bar"><i style="width:' + Math.min(100, Math.round((t.questions / total) * 100)) + '%"></i></div><span class="small muted">' + Math.round((t.questions / total) * 100) + '%</span></td><td>' + t.pyq + '</td><td>' + t.questions + '</td><td>' + t.cards + '</td><td>' + t.materials + '</td></tr>').join('') + '</table></div></div>';
      }).join('');
  }

  async function reports() {
    const { reports } = await api('/reports?status=open');
    app.innerHTML = '<h2>Problem reports from the app</h2><div class="card">' + (reports.length ? '<div class="scroll"><table><tr><th>When</th><th>Question</th><th>Reason</th><th>Note</th><th></th></tr>' +
      reports.map((r) => '<tr><td class="small">' + fmt(r.createdAt) + '</td><td><a href="#" data-set="' + esc(r.setId || '') + '">' + esc(r.questionId) + '</a><div class="small muted">' + esc(r.question ? r.question.en.slice(0, 120) : '') + '</div></td><td>' + esc(r.reason) + '</td><td class="small">' + esc(r.note || '') + '</td><td><button class="btn secondary" data-resolve="' + r.id + '">Resolved</button> <button class="btn secondary" data-dismiss="' + r.id + '">Dismiss</button></td></tr>').join('') + '</table></div>' : '<p class="muted">No open reports.</p>') + '</div>';
    document.querySelectorAll('[data-set]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); if (a.dataset.set) showSet(a.dataset.set); }));
    const set = (id, status) => async () => { try { await api('/reports/' + id + '/status', { method: 'POST', body: { status } }); reportsTab(); } catch (e) { toast(e.message); } };
    const reportsTab = () => go('reports');
    document.querySelectorAll('[data-resolve]').forEach((b) => (b.onclick = set(b.dataset.resolve, 'resolved')));
    document.querySelectorAll('[data-dismiss]').forEach((b) => (b.onclick = set(b.dataset.dismiss, 'dismissed')));
  }

  async function announcements() {
    const { announcements: list } = await api('/announcements');
    app.innerHTML = '<h2>Announcements</h2><div class="card"><p class="small muted">Shown as a banner on the app’s Home screen (for example the TG LAWCET notification date or a syllabus update).</p>' +
      '<label for="at">Title</label><input id="at" maxlength="120"><label for="ab">Text (optional)</label><input id="ab" maxlength="500"><label for="al">Link (optional)</label><input id="al" type="url" placeholder="https://lawcet.tgche.ac.in">' +
      '<label for="ae">Expires (optional)</label><input id="ae" type="date"><div class="row" style="margin-top:12px"><button class="btn" id="add">Publish announcement</button></div></div>' +
      '<div class="card">' + (list.length ? '<table><tr><th>Title</th><th>From</th><th>Until</th><th></th></tr>' + list.map((a) => '<tr><td>' + esc(a.title) + '<div class="small muted">' + esc(a.body || '') + '</div></td><td class="small">' + fmt(a.publishAt) + '</td><td class="small">' + fmt(a.expiresAt) + '</td><td><button class="btn danger" data-del="' + a.id + '">Delete</button></td></tr>').join('') + '</table>' : '<p class="muted">None.</p>') + '</div>';
    $('#add').onclick = async () => {
      const body = { title: $('#at').value.trim() };
      if ($('#ab').value.trim()) body.body = $('#ab').value.trim();
      if ($('#al').value.trim()) body.link = $('#al').value.trim();
      if ($('#ae').value) body.expiresAt = new Date($('#ae').value + 'T23:59:59+05:30').toISOString();
      try { await api('/announcements', { method: 'POST', body }); toast('Published'); go('announcements'); } catch (e) { toast(e.message); }
    };
    document.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => { try { await api('/announcements/' + b.dataset.del, { method: 'DELETE' }); go('announcements'); } catch (e) { toast(e.message); } }));
  }

  async function runs() {
    const { runs: list } = await api('/runs?limit=50');
    app.innerHTML = '<h2>Generation runs</h2><div class="card">' + runsTable(list) + '</div>' +
      '<div class="card"><h3>Tools</h3><div class="row"><button class="btn secondary" id="news">Refresh news now</button><button class="btn secondary" id="push">Send a test notification</button></div><div id="tool" class="small" style="margin-top:8px"></div></div>';
    bindRunLinks();
    $('#news').onclick = async () => { try { const r = await api('/news/refresh', { method: 'POST' }); $('#tool').textContent = r.added + ' new headlines from ' + r.feeds + ' feeds' + (r.failed.length ? '; failed: ' + r.failed.map((f) => f.url + ' (' + f.error + ')').join(', ') : ''); } catch (e) { toast(e.message); } };
    $('#push').onclick = async () => { try { const r = await api('/push/test', { method: 'POST' }); $('#tool').textContent = r.skipped ? 'Skipped: ' + r.skipped : r.sent + ' sent, ' + r.failed + ' failed'; } catch (e) { toast(e.message); } };
  }

  const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const num = (id) => Number($('#' + id).value);
  const list = (id) => $('#' + id).value.split(/[\s,]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);

  async function settingsTab() {
    const { settings: st, available, providers } = await api('/settings');
    const m = st.models;
    const field = (id, label, value, type = 'text', extra = '') => '<div><label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + type + '" value="' + esc(value) + '" ' + extra + '></div>';
    const check = (id, label, on) => '<label class="row" style="color:var(--text)"><input id="' + id + '" type="checkbox" style="width:auto"' + (on ? ' checked' : '') + '> ' + label + '</label>';
    app.innerHTML = '<h2>Settings</h2><p class="small muted">Saved in the database and used from the next run; nothing here needs a redeploy. API keys stay in the server environment.</p>' +
      '<div class="card"><h3>Schedule</h3>' + check('enabled', 'Run the plan automatically every day', st.enabled) +
      '<div class="grid">' + field('dailyTime', 'Time (24-hour)', st.dailyTime, 'time') + field('timezone', 'Time zone', st.timezone) + '</div></div>' +
      '<div class="card"><h3>Every day</h3><div class="grid">' +
      field('cards', 'Concept cards (each with 2 quick checks)', st.daily.cards, 'number', 'min="0" max="20"') +
      field('notes', 'Study notes', st.daily.notes, 'number', 'min="0" max="10"') +
      field('practiceSets', 'Topic practice sets', st.daily.practiceSets, 'number', 'min="0" max="10"') +
      field('questionsPerSet', 'Questions per practice set', st.daily.questionsPerSet, 'number', 'min="5" max="40"') + '</div></div>' +
      '<div class="card"><h3>Full model papers</h3><p class="small muted">Written in the pattern of the Exam blueprint tab.</p><div class="row">' +
      DAYS.map((d) => '<label class="row" style="color:var(--text);margin:0 8px 0 0"><input type="checkbox" data-day="' + d + '" style="width:auto"' + (st.papers.days.includes(d) ? ' checked' : '') + '> ' + d + '</label>').join('') + '</div>' +
      '<div class="grid">' + field('perDay', 'Papers on each chosen day', st.papers.perDay, 'number', 'min="0" max="3"') + '</div></div>' +
      '<div class="card"><h3>Content</h3>' + check('autoPublish', 'Publish automatically when every check passes (otherwise wait for review)', st.content.autoPublish) +
      check('telugu', 'Write Telugu alongside English', st.content.telugu) +
      '<div class="grid">' + field('minVerifiedRatio', 'Minimum share of questions that must pass checks', st.content.minVerifiedRatio, 'number', 'min="0.1" max="1" step="0.05"') +
      field('newsMaxAgeDays', 'Current affairs: news up to (days old)', st.content.newsMaxAgeDays, 'number', 'min="1" max="60"') +
      field('questionsPerCall', 'Questions per model call (0 = no limit; about 5 on free tiers such as Groq)', st.content.questionsPerCall, 'number', 'min="0" max="40"') + '</div>' +
      '<label for="newsFeeds">News feeds (RSS/Atom, one per line)</label><textarea id="newsFeeds" spellcheck="false">' + esc(st.content.newsFeeds.join('\n')) + '</textarea>' +
      '<label for="guidance">Writer guidance (style, focus, recent law changes; sent to every model)</label><textarea id="guidance">' + esc(st.content.guidance) + '</textarea></div>' +
      '<div class="card"><h3>Models</h3><p class="small">Keys set on the server: ' + (available.length ? available.map((p) => '<span class="pill ok">' + esc(p) + '</span>').join(' ') : '<span class="pill bad">none</span>') +
      '. Providers: ' + esc(providers.join(', ')) + '. Order matters: the first writes; if it fails, the next one takes over. Checkers answer every question without the key, so a different provider from the writer is best.</p>' +
      '<div class="grid">' + field('writers', 'Writers, in order', m.writers.join(', '), 'text', 'placeholder="anthropic, gemini, groq"') +
      field('checkers', 'Checkers, in order', m.checkers.join(', '), 'text', 'placeholder="gemini, anthropic"') + '</div><div class="grid">' +
      field('anthropicModel', 'Claude model', m.anthropicModel) + field('anthropicCheckerModel', 'Claude model when checking (optional)', m.anthropicCheckerModel) +
      '<div><label for="anthropicEffort">Claude effort</label><select id="anthropicEffort">' + ['low', 'medium', 'high', 'xhigh', 'max'].map((e) => '<option' + (e === m.anthropicEffort ? ' selected' : '') + '>' + e + '</option>').join('') + '</select></div>' +
      field('geminiModel', 'Gemini model', m.geminiModel) + field('groqModel', 'Groq model', m.groqModel) +
      field('openaiModel', 'OpenAI-compatible model', m.openaiModel) + field('openaiBaseUrl', 'OpenAI-compatible base URL', m.openaiBaseUrl, 'url') + '</div></div>' +
      '<div class="row"><button class="btn" id="save">Save settings</button><span id="saved" class="small muted"></span></div>';
    $('#save').onclick = async () => {
      const body = {
        enabled: $('#enabled').checked, dailyTime: $('#dailyTime').value, timezone: $('#timezone').value.trim(),
        daily: { cards: num('cards'), notes: num('notes'), practiceSets: num('practiceSets'), questionsPerSet: num('questionsPerSet') },
        papers: { days: [...document.querySelectorAll('[data-day]')].filter((c) => c.checked).map((c) => c.dataset.day), perDay: num('perDay') },
        content: { autoPublish: $('#autoPublish').checked, telugu: $('#telugu').checked, minVerifiedRatio: num('minVerifiedRatio'), newsMaxAgeDays: num('newsMaxAgeDays'), questionsPerCall: num('questionsPerCall'),
          newsFeeds: $('#newsFeeds').value.split('\n').map((x) => x.trim()).filter(Boolean), guidance: $('#guidance').value },
        models: { writers: list('writers'), checkers: list('checkers'), anthropicModel: $('#anthropicModel').value.trim(), anthropicCheckerModel: $('#anthropicCheckerModel').value.trim(),
          anthropicEffort: $('#anthropicEffort').value, geminiModel: $('#geminiModel').value.trim(), groqModel: $('#groqModel').value.trim(), openaiModel: $('#openaiModel').value.trim(), openaiBaseUrl: $('#openaiBaseUrl').value.trim() },
      };
      try {
        const r = await api('/settings', { method: 'PUT', body });
        $('#saved').textContent = 'Saved. Writes: ' + (r.writer || 'no model') + ' · checks: ' + (r.checker || 'no model') + (r.nextRun ? ' · next run ' + fmt(r.nextRun) : '') + (r.missingKeys.length ? ' · no key for ' + r.missingKeys.join(', ') : '');
        toast('Settings saved');
      } catch (e) { toast(e.message); }
    };
  }

  async function blueprintTab() {
    const { profile: p } = await api('/exam-profile');
    const topicRow = (t) => '<tr data-topic><td><input data-k="id" value="' + esc(t.id) + '" style="min-width:150px"></td><td><input data-k="label" value="' + esc(t.label) + '" style="min-width:160px"></td><td><input data-k="weight" type="number" min="0" step="0.5" value="' + t.weight + '" style="width:80px"></td><td><button class="btn danger" data-remove>×</button></td></tr>';
    app.innerHTML = '<div id="bp"><h2>Exam blueprint</h2><p class="small muted">The paper pattern and topic list, synced to the app (no app update needed). Model papers, prompts and the topic balance follow it. Weights are expected questions per paper; previous-year papers override them once uploaded. Saving bumps the version so phones download it.</p>' +
      '<div class="card"><div class="grid">' +
      '<div><label for="pname">Name</label><input id="pname" value="' + esc(p.name) + '"></div>' +
      '<div><label for="pdur">Duration (minutes)</label><input id="pdur" type="number" min="10" value="' + p.durationMin + '"></div>' +
      '<div><label for="pneg">Negative mark per wrong answer</label><input id="pneg" type="number" min="0" step="0.25" value="' + p.negativeMarkPerWrong + '"></div>' +
      '<div><label for="popts">Options per question</label><input id="popts" type="number" min="2" max="5" value="' + p.optionsPerQuestion + '"></div>' +
      '<div><label for="purl">Official website</label><input id="purl" value="' + esc(p.officialUrl || '') + '"></div></div>' +
      '<label for="pnotes">Notes (shown to the models)</label><textarea id="pnotes">' + esc(p.notes || '') + '</textarea>' +
      '<p class="small muted">Version ' + p.version + ' · ' + p.totalQuestions + ' questions in total</p></div>' +
      p.sections.map((s, i) => '<div class="card" data-section="' + i + '"><h3>' + esc(SECTIONS[s.id] || s.id) + '</h3><div class="grid">' +
        '<div><label>Questions in this part</label><input data-f="questionCount" type="number" min="1" value="' + s.questionCount + '"></div>' +
        '<div><label>Of which passage-based</label><input data-f="passageQuestions" type="number" min="0" value="' + (s.passageQuestions || 0) + '"></div></div>' +
        '<div class="scroll"><table><thead><tr><th>Tag</th><th>Label</th><th>Weight</th><th></th></tr></thead><tbody data-topics>' + s.topics.map(topicRow).join('') + '</tbody></table></div>' +
        '<div class="row" style="margin-top:8px"><button class="btn secondary" data-add>Add topic</button><span class="small muted" data-sum></span></div></div>').join('') +
      '<div class="row"><button class="btn" id="psave">Save blueprint</button></div></div>';
    const refreshSums = () => document.querySelectorAll('[data-section]').forEach((card) => {
      const sum = [...card.querySelectorAll('input[data-k=weight]')].reduce((n, x) => n + Number(x.value || 0), 0);
      card.querySelector('[data-sum]').textContent = 'Weights add up to ' + sum + ' (part has ' + card.querySelector('[data-f=questionCount]').value + ' questions)';
    });
    const bp = $('#bp');
    bp.addEventListener('input', refreshSums);
    bp.addEventListener('click', (e) => {
      if (e.target.matches('[data-remove]')) { e.target.closest('tr').remove(); refreshSums(); }
      if (e.target.matches('[data-add]')) { e.target.closest('[data-section]').querySelector('[data-topics]').insertAdjacentHTML('beforeend', topicRow({ id: '', label: '', weight: 1 })); refreshSums(); }
    });
    refreshSums();
    $('#psave').onclick = async () => {
      const sections = [...document.querySelectorAll('[data-section]')].map((card, i) => ({
        id: p.sections[i].id,
        questionCount: Number(card.querySelector('[data-f=questionCount]').value),
        passageQuestions: Number(card.querySelector('[data-f=passageQuestions]').value),
        topics: [...card.querySelectorAll('tr[data-topic]')].map((tr) => ({ id: tr.querySelector('[data-k=id]').value.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_'), label: tr.querySelector('[data-k=label]').value.trim(), weight: Number(tr.querySelector('[data-k=weight]').value) })).filter((t) => t.id && t.label),
      }));
      const body = { ...p, name: $('#pname').value.trim(), durationMin: Number($('#pdur').value), negativeMarkPerWrong: Number($('#pneg').value), optionsPerQuestion: Number($('#popts').value), officialUrl: $('#purl').value.trim() || undefined, notes: $('#pnotes').value.trim() || undefined, sections };
      delete body.totalQuestions;
      try { const r = await api('/exam-profile', { method: 'PUT', body }); toast(r.action === 'unchanged' ? 'No changes' : 'Saved as version ' + r.version + ' — phones update on their next sync'); blueprintTab(); }
      catch (e) { toast(e.message); }
    };
  }

  if (token) { api('/overview').then(() => { $('#tabs').hidden = false; go('overview'); }).catch(() => renderLogin()); } else renderLogin();
})();`;

export const ADMIN_MANIFEST = JSON.stringify({
  name: 'LawPrep Admin',
  short_name: 'LawPrep Admin',
  start_url: '/admin',
  scope: '/admin',
  display: 'standalone',
  background_color: '#f6f7fb',
  theme_color: '#2b3f9e',
  icons: [{ src: '/admin/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
});

export const ADMIN_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#2b3f9e"/><path d="M256 96l-24 40h-88l-48 112h32l36-84 36 84h32l-48-112h52v240h-72v40h184v-40h-72V136h52l-48 112h32l36-84 36 84h32l-48-112h-88z" fill="#fff"/></svg>`;
