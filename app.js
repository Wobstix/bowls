/* Bowls Competition Manager — app screens (Stage 2) */
(function () {
  'use strict';
  const E = window.BowlsEngine;
  const VERSION = '0.9.2';
  const MODE_NAMES = { tabsin: 'Tabs-in', fixed: 'Fixed teams', cards: 'Draw cards' };
  const KEY = 'bowls.v1';
  const FORMAT_NAMES = { pairs: 'Pairs', trips: 'Trips', fours: 'Fours' };
  const GROUP_ORDER = ['S', 'STS', 'TS', 'SL', 'L'];

  // ---------- Storage ----------
  let state;
  function blank() { return { club: null, members: [], memory: {}, competitions: [], ladder: null }; }
  function load() {
    try { state = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); }
    catch (e) { state = blank(); }
    if (!state.ladder) state.ladder = E.newLadder();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('Could not save on this device'); }
  }
  if (navigator.storage && navigator.storage.persist) { try { navigator.storage.persist(); } catch (e) {} }

  // ---------- Helpers ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const go = h => { if (location.hash === h) render(); else location.hash = h; };
  const comp = id => state.competitions.find(c => c.id === id);
  const groupLabel = g => (E.GROUPS[g] || {}).label || '';
  const byName = (a, b) => a.name.localeCompare(b.name);
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }
  function clubRinks() { return (state.club ? state.club.greens : []).flatMap(g => Array.from({ length: g.rinks }, (_, i) => g.name + (i + 1))); }
  function greenOrder() { return state.club ? state.club.greens.map(g => g.name) : []; }
  function dayName() { return new Date().toLocaleDateString('en-GB', { weekday: 'long' }); }
  function fmtDate(t) { return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }

  // ---------- Dialog ----------
  function dialog(html, onReady) {
    const d = document.createElement('dialog'); d.innerHTML = html; document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    d.showModal(); if (onReady) onReady(d); return d;
  }
  function confirmBox(text, yes, cb) {
    const d = dialog(`<p style="margin-top:0">${esc(text)}</p><div class="btns"><button class="btn alt" data-x>Cancel</button><button class="btn" data-y>${esc(yes)}</button></div>`);
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelector('[data-y]').onclick = () => { d.close(); cb(); };
  }

  // ---------- Router ----------
  let screen = {};
  window.addEventListener('hashchange', render);
  function render() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    if (parts[0] !== 'setup' && state.club) setupDraft = null;
    if (parts[0] !== 'new') newDraft = null;
    let r;
    if (!state.club) r = setupScreen(true);
    else if (parts[0] === 'setup') r = setupScreen(false);
    else if (parts[0] === 'members') r = membersScreen();
    else if (parts[0] === 'new') r = newScreen();
    else if (parts[0] === 'backup') r = backupScreen();
    else if (parts[0] === 'ladder') r = ladderScreen();
    else if (parts[0] === 'about') r = aboutScreen();
    else if (parts[0] === 'comp' && comp(parts[1])) r = compScreen(comp(parts[1]), parts[2] || 'entries');
    else r = homeScreen();
    screen = r;
    $('#app').innerHTML = `
      <header class="bar">${r.back ? `<button class="back" data-act="back" aria-label="Back">‹</button>` : ''}
        <div class="titles"><div class="t">${esc(r.title)}</div>${r.sub ? `<div class="s">${esc(r.sub)}</div>` : ''}</div></header>
      <main>${r.body}</main>${r.bottom ? `<div class="bottom"><div class="inner">${r.bottom}</div></div>` : ''}`;
    if (r.after) r.after();
    window.scrollTo(0, r.keepScroll ? window.scrollY : 0);
  }
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el || el.closest('dialog')) return;
    const act = el.dataset.act;
    if (act === 'back') { go(screen.back); return; }
    if (act === 'go') { go(el.dataset.to); return; }
    if (screen.actions && screen.actions[act]) screen.actions[act](el, e);
  });

  // ---------- Home ----------
  function homeScreen() {
    const comps = state.competitions.slice().sort((a, b) => b.created - a.created);
    const active = state.members.filter(m => !m.left).length;
    const list = comps.length ? comps.map(c => `
      <div class="row tap" data-act="go" data-to="#comp/${c.id}">
        <div class="main"><b>${esc(c.settings.name)}</b><div class="sub">${MODE_NAMES[c.settings.mode]} · ${FORMAT_NAMES[c.settings.format]} · ${c.settings.rounds} × ${c.settings.ends} ends · ${fmtDate(c.created)}</div></div>
        <span class="chip ${c.status === 'entries' ? 'grey' : ''}">${statusLabel(c)}</span><span class="chev">›</span></div>`).join('')
      : `<div class="empty">No competitions yet.</div>`;
    return {
      title: state.club.name || 'Bowls Competition Manager', sub: state.club.greens.map(g => `Green ${g.name} · ${g.rinks}`).join('   '),
      body: `
        <button class="btn" data-act="go" data-to="#new" style="margin:0 0 14px">+ New competition</button>
        <div class="card"><div class="lbl">Competitions</div>${list}</div>
        <div class="card"><div class="lbl">Club ladder</div>
          <div class="row tap" data-act="go" data-to="#ladder"><div class="main">Club ladder<div class="sub">${state.ladder.players.length} players${(() => { const n = state.ladder.challenges.filter(c => c.status === 'open').length; return n ? ` · ${n} challenge${n > 1 ? 's' : ''} to play` : ''; })()}</div></div><span class="chev">›</span></div>
        </div>
        <div class="card"><div class="lbl">Club</div>
          <div class="row tap" data-act="go" data-to="#members"><div class="main">Members<div class="sub">${active} active</div></div><span class="chev">›</span></div>
          <div class="row tap" data-act="go" data-to="#setup"><div class="main">Greens &amp; rinks<div class="sub">Change greens or number of rinks</div></div><span class="chev">›</span></div>
          <div class="row tap" data-act="go" data-to="#backup"><div class="main">Backup / restore</div><span class="chev">›</span></div>
        </div>
        <div class="version">Version ${VERSION} · <a href="#about" class="about-link">About this app</a></div>`,
    };
  }

  // ---------- Club set-up ----------
  let setupDraft = null;
  function setupScreen(first) {
    if (!setupDraft) setupDraft = state.club ? JSON.parse(JSON.stringify(state.club)) : { name: '', greens: [{ name: 'A', rinks: 6 }, { name: 'B', rinks: 6 }] };
    const d = setupDraft, total = d.greens.reduce((a, g) => a + g.rinks, 0);
    return {
      title: first ? 'Welcome — club set-up' : 'Greens & rinks', sub: first ? 'Done once. You can change it later.' : 'Club set-up', back: first ? null : '#home', keepScroll: true,
      body: `
        <div class="card"><div class="field"><label for="clubname">Club name</label><input type="text" id="clubname" value="${esc(d.name)}" placeholder="e.g. Queens Bowling Club"></div></div>
        <div class="card"><div class="lbl">Greens</div>
          ${d.greens.map((g, i) => `<div class="row">
              <input type="text" class="gname" data-i="${i}" value="${esc(g.name)}" style="width:110px" aria-label="Green name">
              <div class="stepper"><button data-act="rk" data-i="${i}" data-d="-1">−</button><b>${g.rinks}</b><button data-act="rk" data-i="${i}" data-d="1">+</button></div>
              <span class="small muted">rinks</span>
              ${d.greens.length > 1 ? `<button class="back" style="color:var(--err);font-size:22px;background:none;border:0;cursor:pointer" data-act="delg" data-i="${i}" aria-label="Remove green">✕</button>` : ''}</div>`).join('')}
          <button class="btn alt" data-act="addg">+ Add green</button>
          <p class="small muted">Name greens with a letter (A, B, C) or a short name. Rinks show as A1, A2…</p>
        </div>
        ${d.greens.length > 1 ? `<div class="card"><div class="lbl">Second game</div>
          <div class="seg"><button data-act="sg" data-v="other" class="${d.secondGame !== 'same' ? 'on' : ''}">Move to the other green</button><button data-act="sg" data-v="same" class="${d.secondGame === 'same' ? 'on' : ''}">Stay on the same green</button></div>
          <p class="small muted" style="margin:8px 0 0">Used when the app works out where winners and losers go for game 2.</p></div>` : ''}
        <div class="msg ok">${total} rinks in total — room for up to ${total * 2} teams.</div>`,
      bottom: `<button class="btn" data-act="save">Save</button>`,
      after() {
        $('#clubname').oninput = e => d.name = e.target.value;
        document.querySelectorAll('.gname').forEach(inp => inp.oninput = e => d.greens[+e.target.dataset.i].name = e.target.value.trim());
      },
      actions: {
        rk(el) { const g = d.greens[+el.dataset.i]; g.rinks = Math.max(1, Math.min(20, g.rinks + +el.dataset.d)); render(); },
        addg() { const used = d.greens.map(g => g.name); const n = 'ABCDEFGH'.split('').find(c => !used.includes(c)) || 'G' + (d.greens.length + 1); d.greens.push({ name: n, rinks: 6 }); render(); },
        delg(el) { d.greens.splice(+el.dataset.i, 1); render(); },
        sg(el) { d.secondGame = el.dataset.v; render(); },
        save() {
          if (!d.name.trim()) { toast('Please enter the club name'); return; }
          const names = d.greens.map(g => g.name);
          if (names.some(n => !n || /\d$/.test(n))) { toast('Each green needs a name that does not end in a number'); return; }
          if (new Set(names).size !== names.length) { toast('Two greens have the same name'); return; }
          state.club = { name: d.name.trim(), greens: d.greens, secondGame: d.secondGame === 'same' ? 'same' : 'other' }; save(); setupDraft = null; toast('Saved'); go('#home'); setTimeout(regCheck, 400);
        },
      },
    };
  }

  // ---------- Members ----------
  function memberDialog(m, onSaved) {
    const isNew = !m; m = m ? Object.assign({}, m) : { id: uid(), name: '', group: 'STS', seed: false, left: false };
    const d = dialog(`
      <h3 style="margin:0 0 12px">${isNew ? 'Add member' : 'Edit member'}</h3>
      <div class="field"><label>Name</label><input type="text" id="mname" value="${esc(m.name)}" autocomplete="off"></div>
      <div class="field"><label>Preferred positions</label><div class="groups">${GROUP_ORDER.map(g => `<button data-g="${g}" class="${m.group === g ? 'on' : ''}">${groupLabel(g)}</button>`).join('')}</div></div>
      <div class="row"><div class="main">Seeded player<div class="sub">Used only when a tabs-in draw is seeded</div></div><button class="tog ${m.seed ? 'on' : ''}" data-t="seed"></button></div>
      ${isNew ? '' : `<div class="row"><div class="main">Has left the club<div class="sub">Hidden from entries; kept for past results</div></div><button class="tog ${m.left ? 'on' : ''}" data-t="left"></button></div>`}
      <div class="btns" style="margin-top:8px"><button class="btn alt" data-x>Cancel</button><button class="btn" data-s>Save</button></div>
      ${isNew ? '' : `<button class="btn danger" data-del>Delete member</button>`}`, dd => { if (isNew) dd.querySelector('#mname').focus(); });
    d.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { m.group = b.dataset.g; d.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('on', x === b)); });
    d.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { m[b.dataset.t] = !m[b.dataset.t]; b.classList.toggle('on', m[b.dataset.t]); });
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelector('[data-s]').onclick = () => {
      m.name = d.querySelector('#mname').value.trim(); if (!m.name) { toast('Please enter a name'); return; }
      const i = state.members.findIndex(x => x.id === m.id); if (i >= 0) state.members[i] = m; else state.members.push(m);
      save(); d.close(); if (onSaved) onSaved(m); else render();
    };
    const del = d.querySelector('[data-del]');
    if (del) del.onclick = () => { d.close(); confirmBox(`Delete ${m.name}? Past results keep the name.`, 'Delete', () => { state.members = state.members.filter(x => x.id !== m.id); save(); render(); }); };
  }
  function membersScreen() {
    const act = state.members.filter(m => !m.left).sort(byName), left = state.members.filter(m => m.left).sort(byName);
    const row = m => `<div class="row tap mrow" data-act="edit" data-id="${m.id}" data-n="${esc(m.name.toLowerCase())}">
        <div class="main">${esc(m.name)} ${m.seed ? '<span class="seed" title="Seeded">★</span>' : ''}</div><span class="chip">${groupLabel(m.group)}</span><span class="chev">›</span></div>`;
    return {
      title: 'Members', sub: `${act.length} active${left.length ? ` · ${left.length} left` : ''}`, back: '#home',
      body: `
        ${state.members.length > 8 ? `<input type="search" id="msearch" placeholder="Search names" style="margin-bottom:12px">` : ''}
        <div class="card">${act.length ? act.map(row).join('') : '<div class="empty">No members yet. Add them in your own time; tabs-in entry is then just ticking names.</div>'}</div>
        ${left.length ? `<div class="card"><div class="lbl">Left the club</div>${left.map(row).join('')}</div>` : ''}
        <p class="small muted">One person should keep this list and send a backup to anyone else using the app.</p>`,
      bottom: `<button class="btn" data-act="add">+ Add member</button>`,
      after() { const s = $('#msearch'); if (s) s.oninput = () => { const q = s.value.toLowerCase(); document.querySelectorAll('.mrow').forEach(r => r.style.display = r.dataset.n.includes(q) ? '' : 'none'); }; },
      actions: {
        add() { memberDialog(null); },
        edit(el) { memberDialog(state.members.find(m => m.id === el.dataset.id)); },
      },
    };
  }

  // ---------- New competition ----------
  let newDraft = null;
  function newScreen() {
    if (!newDraft) { newDraft = E.newCompetitionSettings(state.memory); if (!newDraft.name) newDraft.name = `${dayName()} ${FORMAT_NAMES[newDraft.format]}`; }
    const s = newDraft;
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-act="set" data-k="${key}" data-v="${v}" class="${String(s[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    return {
      title: 'New competition', sub: 'Remembers your last settings for each format', back: '#home', keepScroll: true,
      body: `
        <div class="card">
          <div class="lbl">Format</div>${seg('format', [['pairs', 'Pairs'], ['trips', 'Trips'], ['fours', 'Fours']])}
          <div class="field" style="margin-top:12px"><label for="cname">Name</label><input type="text" id="cname" value="${esc(s.name)}"></div>
        </div>
        <div class="card">
          <div class="lbl">Teams</div>${seg('mode', [['tabsin', 'Tabs-in'], ['fixed', 'Fixed teams'], ['cards', 'Draw cards']])}
          ${s.mode === 'cards' ? `<p class="small muted" style="margin:10px 0 0">Enter only the number of teams. Cards are printed with a letter and rinks but no names; teams pick a card and write their names on it.</p>` : ''}
          ${s.mode === 'tabsin' ? `<div class="lbl" style="margin-top:12px">Draw</div>${seg('draw', [['random', 'Random'], ['seeded', 'Seeded']])}` : ''}
        </div>
        <div class="card">
          <div class="row">Games<div style="width:140px">${seg('rounds', [[1, '1'], [2, '2']])}</div></div>
          <div class="row">Ends per game<div class="stepper"><button data-act="ends" data-d="-1">−</button><b>${s.ends}</b><button data-act="ends" data-d="1">+</button></div></div>
          <div class="row"><div class="main">Play skins<div class="sub">Extra points for winning each set of ends</div></div><button class="tog ${s.skins ? 'on' : ''}" data-act="tog" data-k="skins"></button></div>
          ${s.skins ? (() => { const sc = E.skinConfig(s), n = sc.plan.length, last = sc.plan[n - 1], lastLen = last.to - last.from + 1;
            const sizes = sc.plan.map(p => p.to - p.from + 1);
            return `<div class="row">Ends per skin<div class="stepper"><button data-act="num" data-k="skinEnds" data-d="-1" data-min="1" data-max="${s.ends}">−</button><b>${Math.min(s.skinEnds, s.ends)}</b><button data-act="num" data-k="skinEnds" data-d="1" data-min="1" data-max="${s.ends}">+</button></div></div>
            <p class="small" style="margin:4px 0 8px;font-weight:700">${n} skin${n > 1 ? 's' : ''}: ${sizes.length > 1 ? sizes.slice(0, -1).join(', ') + ' and ' + sizes[sizes.length - 1] : sizes[0]} end${sizes[sizes.length - 1] === 1 ? '' : 's'}</p>
            <div class="row"><div class="main">Points per skin<div class="sub">Level skin: ${s.skinPts / 2} each</div></div><div class="stepper"><button data-act="num" data-k="skinPts" data-d="-1" data-min="0" data-max="10">−</button><b>${s.skinPts}</b><button data-act="num" data-k="skinPts" data-d="1" data-min="0" data-max="10">+</button></div></div>
            ${sc.uneven ? `<div class="row"><div class="main">Points for the last skin<div class="sub">The last ${lastLen} end${lastLen > 1 ? 's' : ''} · level: ${s.lastSkinPts / 2} each</div></div><div class="stepper"><button data-act="num" data-k="lastSkinPts" data-d="-1" data-min="0" data-max="10">−</button><b>${s.lastSkinPts}</b><button data-act="num" data-k="lastSkinPts" data-d="1" data-min="0" data-max="10">+</button></div></div>` : ''}`; })() : ''}
        </div>
        <div class="card"><div class="lbl">Scoring &amp; prizes</div>
          <div class="row">Points for a win / draw<button class="tog ${s.bonusOn ? 'on' : ''}" data-act="tog" data-k="bonusOn"></button></div>
          ${s.bonusOn ? `<div class="row"><div class="main">Win points<div class="sub">A draw gives ${s.bonus / 2} each</div></div><div class="stepper"><button data-act="bonus" data-d="-1">−</button><b>${s.bonus}</b><button data-act="bonus" data-d="1">+</button></div></div>` : ''}
          <div class="row">Booby prize<button class="tog ${s.booby ? 'on' : ''}" data-act="tog" data-k="booby"></button></div>
        </div>`,
      bottom: `<button class="btn" data-act="create">Create competition</button>`,
      after() { $('#cname').oninput = e => s.name = e.target.value; },
      actions: {
        set(el) {
          const k = el.dataset.k, v = k === 'rounds' ? +el.dataset.v : el.dataset.v;
          if (k === 'format' && v !== s.format) {
            newDraft = E.switchFormat(state.memory, v);
            if (!newDraft.name) newDraft.name = `${dayName()} ${FORMAT_NAMES[v]}`;
          } else s[k] = v;
          render();
        },
        tog(el) { s[el.dataset.k] = !s[el.dataset.k]; render(); },
        ends(el) { s.ends = Math.max(1, Math.min(30, s.ends + +el.dataset.d)); s.skinEnds = Math.min(s.skinEnds || 1, s.ends); render(); },
        num(el) { const k = el.dataset.k; s[k] = Math.max(+el.dataset.min, Math.min(+el.dataset.max, (+s[k] || 0) + +el.dataset.d)); render(); },
        bonus(el) { s.bonus = Math.max(1, Math.min(10, s.bonus + +el.dataset.d)); render(); },
        create() {
          if (!s.name.trim()) s.name = `${dayName()} ${FORMAT_NAMES[s.format]}`;
          const settings = Object.assign({}, s, { name: s.name.trim() });
          state.memory = E.rememberSettings(state.memory, settings);
          const c = { id: uid(), created: Date.now(), settings, status: 'entries', present: [], visitors: [], fixedTeams: [], teamCount: 0, rinks: [], draw: null };
          state.competitions.push(c); save(); newDraft = null; go(`#comp/${c.id}/entries`);
        },
      },
    };
  }

  // ---------- Competition ----------
  function entrants(c) { // tabs-in players
    const ms = c.present.map(id => state.members.find(m => m.id === id)).filter(Boolean);
    return ms.concat(c.visitors);
  }
  function teamCountOf(c) { return c.settings.mode === 'tabsin' ? E.tabsInCount(entrants(c).length, c.settings.format).teams : c.settings.mode === 'cards' ? (c.teamCount || 0) : c.fixedTeams.length; }
  function checks(c) {
    return E.checkEntries({ format: c.settings.format, mode: c.settings.mode, playerCount: entrants(c).length, teamCount: teamCountOf(c),
      rinksInUse: c.rinks.length, rounds: c.settings.rounds });
  }
  function clearDraw(c) { c.draw = null; c.scores = {}; c.status = 'entries'; }
  function hasScores(c) { return Object.values(c.scores || {}).some(g => (g || []).some(e => e && (Number.isInteger(e.f) || Number.isInteger(e.a) || (e.sk || []).some(x => x && (Number.isInteger(x.f) || Number.isInteger(x.a)))))); }
  function guardDrawn(c, fn) {
    if (!c.draw) { fn(); return; }
    confirmBox(`The draw has been made${hasScores(c) ? ' and scores entered' : ''}. Changing this clears the draw${hasScores(c) ? ' and all scores' : ''} so it can be made again.`, 'Change', () => { clearDraw(c); fn(); save(); render(); });
  }
  function winPts(c) { return c.settings.bonusOn ? c.settings.bonus : 0; }
  const skinsOf = c => E.skinConfig(c.settings);
  function statusLabel(c) {
    if (!c.draw) return 'Entries';
    const n = E.cardsEntered(c.draw.teams, c.scores || {}, c.settings.rounds, skinsOf(c));
    return n === c.draw.teams.length ? 'Finished' : hasScores(c) ? 'Scoring' : 'Drawn';
  }

  function compScreen(c, tab) {
    const s = c.settings;
    const tabs = [['entries', 'Entries'], ['rinks', 'Rinks'], ['draw', 'Draw'], ['cards', 'Cards'], ['scores', 'Scores'], ['results', 'Results']];
    const head = `<div class="tabs">${tabs.map(([k, l]) => `<button data-act="go" data-to="#comp/${c.id}/${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const sk = E.skinConfig(s);
    const sub = `${MODE_NAMES[s.mode]} · ${FORMAT_NAMES[s.format]} · ${s.rounds} × ${s.ends} ends${s.bonusOn ? ` · ${s.bonus} pts a win` : ''}${sk ? ` · ${sk.plan.length} skins` : ''}`;
    const r = tab === 'rinks' ? rinksTab(c) : tab === 'draw' ? drawTab(c) : tab === 'cards' ? cardsTab(c) : tab === 'scores' ? scoresTab(c) : tab === 'results' ? resultsTab(c) : (s.mode === 'tabsin' ? tabsInEntries(c) : s.mode === 'cards' ? cardsEntries(c) : fixedEntries(c));
    r.title = s.name; r.sub = sub; r.back = '#home'; r.body = head + r.body;
    return r;
  }

  function countBar(c) {
    const s = c.settings, size = E.FORMATS[s.format].size;
    if (s.mode === 'tabsin') {
      const n = entrants(c).length, k = E.tabsInCount(n, s.format);
      return `<div class="count"><b>${n}</b> player${n === 1 ? '' : 's'} → <b>${k.teams}</b> teams on <b>${k.rinks}</b> rink${k.rinks === 1 ? '' : 's'}${k.leftover ? ` · <b>${k.leftover}</b> left over (add ${k.needForNextRink} for another rink)` : ''}</div>`;
    }
    const t = teamCountOf(c);
    return `<div class="count"><b>${t}</b> team${t === 1 ? '' : 's'} → <b>${Math.floor(t / 2)}</b> rink${Math.floor(t / 2) === 1 ? '' : 's'}${t % 2 ? ' · <b>odd number</b> — one more team needed' : ''}</div>`;
  }

  function tabsInEntries(c) {
    const seeded = c.settings.draw === 'seeded';
    const active = state.members.filter(m => !m.left).sort(byName);
    const ticked = new Set(c.present);
    const row = (id, name, group, seed, visitor) => `<div class="row tap prow" data-act="${visitor ? 'delv' : 'tick'}" data-id="${id}" data-n="${esc(name.toLowerCase())}">
        ${visitor ? '<span class="check on">✓</span>' : `<span class="check ${ticked.has(id) ? 'on' : ''}">${ticked.has(id) ? '✓' : ''}</span>`}
        <div class="main">${esc(name)} ${seeded && seed ? '<span class="seed">★</span>' : ''}${visitor ? ' <span class="small muted">(visitor — tap to remove)</span>' : ''}</div><span class="chip">${groupLabel(group)}</span></div>`;
    return {
      keepScroll: true,
      body: `
        ${c.draw ? `<div class="msg warn">The draw has been made. Changing entries will clear it.</div>` : ''}
        ${active.length > 8 ? `<input type="search" id="psearch" placeholder="Search names" style="margin-bottom:12px">` : ''}
        <div class="card"><div class="lbl">Tick the players present</div>
          ${active.length ? active.map(m => row(m.id, m.name, m.group, m.seed)).join('') : `<div class="empty">No members on the list yet. Add players as visitors, or set up the members list from the home screen.</div>`}
        </div>
        ${c.visitors.length ? `<div class="card"><div class="lbl">Visitors</div>${c.visitors.map(v => row(v.id, v.name, v.group, v.seed, true)).join('')}</div>` : ''}
        <div class="btns"><button class="btn alt" data-act="visitor">+ Add visitor</button>${active.length ? `<button class="btn alt" data-act="none">Untick all</button>` : ''}</div>
        <button class="btn danger" data-act="delcomp" style="margin-top:28px">Delete this competition</button>`,
      bottom: countBar(c) + `<button class="btn" data-act="go" data-to="#comp/${c.id}/rinks" style="margin-top:0">Next: rinks</button>`,
      after() { const sb = $('#psearch'); if (sb) sb.oninput = () => { const q = sb.value.toLowerCase(); document.querySelectorAll('.prow').forEach(r => r.style.display = r.dataset.n.includes(q) ? '' : 'none'); }; },
      actions: {
        tick(el) { guardDrawn(c, () => { const id = el.dataset.id; c.present = c.present.includes(id) ? c.present.filter(x => x !== id) : c.present.concat(id); save(); render(); }); },
        none() { guardDrawn(c, () => { c.present = []; save(); render(); }); },
        delv(el) { guardDrawn(c, () => { c.visitors = c.visitors.filter(v => v.id !== el.dataset.id); save(); render(); }); },
        visitor() { guardDrawn(c, () => visitorDialog(c)); },
        delcomp() { confirmBox(`Delete “${c.settings.name}”? This cannot be undone.`, 'Delete', () => { state.competitions = state.competitions.filter(x => x.id !== c.id); save(); go('#home'); }); },
      },
    };
  }
  function visitorDialog(c) {
    const v = { id: uid(), name: '', group: 'STS', seed: false }; let keep = false;
    const d = dialog(`<h3 style="margin:0 0 12px">Add visitor</h3>
      <div class="field"><label>Name</label><input type="text" id="vname" autocomplete="off"></div>
      <div class="field"><label>Preferred positions</label><div class="groups">${GROUP_ORDER.map(g => `<button data-g="${g}" class="${v.group === g ? 'on' : ''}">${groupLabel(g)}</button>`).join('')}</div></div>
      <div class="row"><div class="main">Also save to the members list</div><button class="tog" data-keep></button></div>
      <div class="btns"><button class="btn alt" data-x>Cancel</button><button class="btn" data-s>Add</button></div>`, dd => dd.querySelector('#vname').focus());
    d.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { v.group = b.dataset.g; d.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('on', x === b)); });
    d.querySelector('[data-keep]').onclick = e => { keep = !keep; e.target.classList.toggle('on', keep); };
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelector('[data-s]').onclick = () => {
      v.name = d.querySelector('#vname').value.trim(); if (!v.name) { toast('Please enter a name'); return; }
      if (keep) { const m = { id: v.id, name: v.name, group: v.group, seed: false, left: false }; state.members.push(m); c.present.push(m.id); }
      else c.visitors.push(v);
      save(); d.close(); render();
    };
  }

  function fixedEntries(c) {
    const names = state.members.filter(m => !m.left).map(m => m.name).sort();
    return {
      keepScroll: true,
      body: `
        ${c.draw ? `<div class="msg warn">The draw has been made. Changing teams will clear it.</div>` : ''}
        <div class="card"><div class="lbl">Add a team</div>
          <div class="nextletter">Next: Team ${E.teamLetter(c.fixedTeams.length)}</div>
          <input type="text" id="tname" list="mnames" placeholder="Names (skip first) or team name" autocomplete="off">
          <button class="btn" data-act="addt">Add Team ${E.teamLetter(c.fixedTeams.length)}</button>
          <p class="small muted" style="margin:8px 0 0">The letter is given automatically. Type only the names, e.g. Mike Naidoo, John Pillay, Mary van Wyk, or a team name such as Queens A.</p>
          <datalist id="mnames">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        </div>
        <div class="card"><div class="lbl">Teams</div>
          ${c.fixedTeams.length ? c.fixedTeams.map((t, i) => `<div class="row"><span class="chip">${E.teamLetter(i)}</span><div class="main">${esc(t.name)}</div><button style="background:none;border:0;color:var(--err);font-size:20px;cursor:pointer" data-act="delt" data-i="${i}" aria-label="Remove">✕</button></div>`).join('') : '<div class="empty">No teams yet.</div>'}
        </div>
        <button class="btn danger" data-act="delcomp" style="margin-top:28px">Delete this competition</button>`,
      bottom: countBar(c) + `<button class="btn" data-act="go" data-to="#comp/${c.id}/rinks" style="margin-top:0">Next: rinks</button>`,
      after() { const t = $('#tname'); t.onkeydown = e => { if (e.key === 'Enter') screen.actions.addt(); }; },
      actions: {
        addt() { const t = $('#tname'), n = t.value.trim(); if (!n) return; guardDrawn(c, () => { c.fixedTeams.push({ name: n }); save(); render(); setTimeout(() => $('#tname') && $('#tname').focus(), 0); }); },
        delt(el) { guardDrawn(c, () => { c.fixedTeams.splice(+el.dataset.i, 1); save(); render(); }); },
        delcomp() { confirmBox(`Delete “${c.settings.name}”? This cannot be undone.`, 'Delete', () => { state.competitions = state.competitions.filter(x => x.id !== c.id); save(); go('#home'); }); },
      },
    };
  }

  function cardsEntries(c) {
    c.cardTeams = c.cardTeams || [];
    const n = c.teamCount || 0, max = clubRinks().length * 2, list = c.cardTeams;
    const names = state.members.filter(m => !m.left).map(m => m.name).sort();
    const setN = v => guardDrawn(c, () => { c.teamCount = Math.max(0, Math.min(max, v)); save(); render(); });
    // The number of teams and the team list are separate. The list is only used to link teams to cards.
    const linked = new Set(c.draw ? c.draw.teams.filter(t => Number.isInteger(t.link)).map(t => t.link) : []);
    const cardsN = c.draw ? c.draw.teams.length : n, mismatch = list.length && cardsN && list.length !== cardsN;
    return {
      keepScroll: true,
      body: `
        ${c.draw ? `<div class="msg warn">The draw has been made. Changing the number of teams will clear it. The team list can still be changed.</div>` : ''}
        ${mismatch ? `<div class="msg warn">The team list has ${list.length} team${list.length > 1 ? 's' : ''}; ${c.draw ? `${cardsN} cards were drawn` : `the number of teams is ${cardsN}`}.</div>` : ''}
        <div class="card"><div class="lbl">Number of teams</div>
          <div class="row"><div class="main">Teams<div class="sub">Two teams to a rink</div></div><div class="stepper"><button data-act="tn" data-d="-2" aria-label="Fewer">−</button><input type="text" id="tcount" inputmode="numeric" maxlength="2" value="${n || ''}" style="width:70px;text-align:center;font-size:21px;font-weight:700;padding:8px 4px"><button data-act="tn" data-d="2" aria-label="More">+</button></div></div>
          <p class="small muted" style="margin:8px 0 0">The cards come out with a team letter, the starting rink and where winners and losers go, but no names. Lay them face down; each team picks one.</p>
        </div>
        <div class="card"><div class="lbl">Team list (optional)</div>
          <p class="small muted" style="margin:0 0 8px">If you know the teams beforehand, add them here. After the draw, link each team to its card on the Draw tab or the Scores tab. Without a list, type the names off the cards.</p>
          <input type="text" id="ctname" list="mnames" placeholder="Names, skip first" autocomplete="off">
          <button class="btn" data-act="addct">Add team</button>
          <datalist id="mnames">${names.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
          ${list.length ? `<div style="margin-top:10px">${list.map((t, i) => `<div class="row"><span class="chip ${linked.has(i) ? '' : 'grey'}">${i + 1}</span><div class="main">${esc(t.name)}${linked.has(i) ? `<div class="sub">Card ${c.draw.teams.find(x => x.link === i).id}</div>` : ''}</div><button style="background:none;border:0;color:var(--err);font-size:20px;cursor:pointer" data-act="delct" data-i="${i}" aria-label="Remove">✕</button></div>`).join('')}</div>` : ''}
        </div>
        <button class="btn danger" data-act="delcomp" style="margin-top:28px">Delete this competition</button>`,
      bottom: countBar(c) + `<button class="btn" data-act="go" data-to="#comp/${c.id}/rinks" style="margin-top:0">Next: rinks</button>`,
      after() {
        const t = $('#tcount'); t.onchange = () => { const v = parseInt(t.value.replace(/\D/g, ''), 10) || 0; if (v !== n) setN(v); }; t.onkeydown = e => { if (e.key === 'Enter') t.blur(); };
        const ct = $('#ctname'); ct.onkeydown = e => { if (e.key === 'Enter') screen.actions.addct(); };
      },
      actions: {
        tn(el) { setN(n + +el.dataset.d); },
        addct() {
          const v = $('#ctname').value.trim(); if (!v) return;
          list.push({ name: v }); save(); render(); setTimeout(() => $('#ctname') && $('#ctname').focus(), 0);
        },
        delct(el) {
          const i = +el.dataset.i, card = c.draw && c.draw.teams.find(x => x.link === i);
          const doIt = () => {
            list.splice(i, 1);
            if (c.draw) c.draw.teams.forEach(x => { if (x.link === i) { x.name = ''; delete x.link; } else if (Number.isInteger(x.link) && x.link > i) x.link--; });
            save(); render();
          };
          if (card) confirmBox(`This team is linked to card ${card.id}. Remove it and unlink the card?`, 'Remove', doIt); else doIt();
        },
        delcomp() { confirmBox(`Delete “${c.settings.name}”? This cannot be undone.`, 'Delete', () => { state.competitions = state.competitions.filter(x => x.id !== c.id); save(); go('#home'); }); },
      },
    };
  }

  // Club rule for game 2: move every team to another green (default), or keep them on the same green.
  function moveGreen() { return !state.club || state.club.secondGame !== 'same'; }
  // Picks rinks for the club's game-2 green rule: fewest teams breaking it, then the most even spread
  // (moving greens) or the fewest greens (staying).
  function pickRinks(need, rounds) {
    const greens = state.club.greens, mg = moveGreen(); let best = null;
    (function rec(i, left, alloc) {
      if (i === greens.length) {
        if (left) return;
        const rinks = greens.flatMap((g, k) => Array.from({ length: alloc[k] }, (_, j) => g.name + (j + 1)));
        let cost = 0;
        if (rounds === 2 && need >= 3) { try { const t = E.round2Table(rinks, E.makeRng(1), mg ? undefined : 30, { moveGreen: mg }); cost = mg ? t.sameGreenMoves : t.crossGreenMoves; } catch (e) { cost = 999; } }
        const used = alloc.filter(x => x).length, spread = Math.max(...alloc) - Math.min(...alloc.filter(x => x));
        const score = mg ? [cost, spread] : [cost, used, spread];
        const better = !best || (() => { for (let k = 0; k < score.length; k++) if (score[k] !== best.score[k]) return score[k] < best.score[k]; return false; })();
        if (better) best = { score, rinks };
        return;
      }
      for (let k = Math.min(greens[i].rinks, left); k >= 0; k--) rec(i + 1, left - k, alloc.concat(k));
    })(0, need, []);
    return best ? best.rinks : [];
  }
  function rinksTab(c) {
    const need = Math.floor(teamCountOf(c) / 2), chosen = new Set(c.rinks), res = checks(c);
    const msgs = res.msgs;
    const blocked = res.msgs.some(m => m.code === 'leftover') && c.settings.mode === 'tabsin';
    return {
      keepScroll: true,
      body: `
        <div class="msg ${chosen.size === need && need ? 'ok' : 'warn'}">${need ? `${need} rink${need > 1 ? 's' : ''} needed · ${chosen.size} ticked` : 'Add entries first.'}</div>
        ${state.club.greens.map(g => `<div class="card"><div class="lbl">Green ${esc(g.name)}</div><div class="rinks">
          ${Array.from({ length: g.rinks }, (_, i) => g.name + (i + 1)).map(r => `<button class="rink ${chosen.has(r) ? 'on' : ''}" data-act="rink" data-r="${r}">${r}</button>`).join('')}</div></div>`).join('')}
        <div class="btns"><button class="btn alt" data-act="auto" ${need ? '' : 'disabled'}>Pick ${need || ''} for me</button><button class="btn alt" data-act="clear">Clear</button></div>
        ${msgs.map(m => `<div class="msg ${m.level === 'error' ? 'error' : 'warn'}" style="margin-top:12px">${esc(m.text)}</div>`).join('')}`,
      bottom: `${blocked ? '<div class="small muted" style="text-align:center">Sort out the left-over players on the Entries tab first.</div>' : ''}<button class="btn" data-act="draw" ${res.ok && !blocked && chosen.size === need && need ? '' : 'disabled'}>${c.draw ? 'Make the draw again' : 'Make the draw'}</button>`,
      actions: {
        rink(el) { guardDrawn(c, () => { const r = el.dataset.r; c.rinks = chosen.has(r) ? c.rinks.filter(x => x !== r) : c.rinks.concat(r); save(); render(); }); },
        auto() { guardDrawn(c, () => { c.rinks = pickRinks(need, c.settings.rounds); save(); render(); }); },
        clear() { guardDrawn(c, () => { c.rinks = []; save(); render(); }); },
        draw() { const doIt = () => { makeDraw(c); go(`#comp/${c.id}/draw`); }; if (c.draw) confirmBox('Make a new draw? The current one will be replaced.', 'New draw', doIt); else doIt(); },
      },
    };
  }

  function makeDraw(c) {
    const s = c.settings; let teams, oop = 0;
    if (s.mode === 'tabsin') {
      const all = entrants(c), k = E.tabsInCount(all.length, s.format);
      if (k.leftover) { toast(`${k.leftover} player(s) left over — adjust entries first`); return; }
      const players = all.map(p => ({ id: p.id, name: p.name, group: p.group, seed: s.draw === 'seeded' && !!p.seed }));
      const f = E.formTabsInTeams(players, s.format); teams = f.teams.map(t => ({ id: t.id, name: t.name, players: t.players.map(p => ({ name: p.name, group: p.group, position: p.position, out: p.outOfPosition })) })); oop = f.outOfPosition;
    } else if (s.mode === 'cards') teams = Array.from({ length: c.teamCount }, (_, i) => ({ id: E.teamLetter(i), name: '' }));
    else teams = c.fixedTeams.map((t, i) => ({ id: E.teamLetter(i), name: t.name }));
    const rinks = E.sortRinks(c.rinks, greenOrder());
    const round1 = E.drawRound1(teams, rinks);
    const mg = moveGreen(), t2 = s.rounds === 2 ? E.round2Table(rinks, undefined, undefined, { moveGreen: mg }) : null;
    c.draw = { made: Date.now(), teams, round1, table: t2 ? t2.table : null, crossGreen: t2 ? t2.crossGreenMoves : 0, sameGreen: t2 ? t2.sameGreenMoves : 0, moveGreen: mg, outOfPosition: oop };
    c.scores = {}; c.status = 'drawn'; save();
  }

  // Draw cards: link a card letter to a team on the list, or type its names
  function linkDialog(c, t, done) {
    const dt = c.draw.teams.find(x => x.id === t), pool = c.cardTeams || [];
    const used = new Set(c.draw.teams.filter(x => Number.isInteger(x.link)).map(x => x.link));
    const free = pool.map((p, i) => ({ i, name: p.name })).filter(p => !used.has(p.i));
    const typed = !pool.length || (!Number.isInteger(dt.link) && dt.name);
    const d = dialog(`<h3 style="margin:0 0 12px">Card ${t}</h3>
      ${Number.isInteger(dt.link) ? `<p style="margin:0 0 10px"><b>${esc(dt.name)}</b></p><div class="btns"><button class="btn alt" data-x>Close</button><button class="btn danger" data-unlink style="margin-top:8px">Unlink</button></div>`
      : `${pool.length ? `<div class="lbl">Which team?</div>${free.length ? `<div class="groups pick">${free.map(p => `<button data-i="${p.i}">${esc(p.name)}</button>`).join('')}</div>` : '<p class="muted">Every team on the list is linked.</p>'}` : ''}
        <div class="field" style="margin-top:12px"><label>${pool.length ? 'Or type the names (skip first)' : 'Names (skip first)'}</label><input type="text" id="tn" value="${typed ? esc(dt.name) : ''}" autocomplete="off"></div>
        <div class="btns"><button class="btn alt" data-x>Cancel</button><button class="btn" data-s>Save names</button></div>`}`);
    const fin = () => { save(); d.close(); done(); };
    d.querySelectorAll('[data-x]').forEach(b => b.onclick = () => d.close());
    const un = d.querySelector('[data-unlink]'); if (un) un.onclick = () => { dt.name = ''; delete dt.link; fin(); };
    d.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const i = +b.dataset.i; dt.link = i; dt.name = pool[i].name; fin(); });
    const sv = d.querySelector('[data-s]'); if (sv) sv.onclick = () => { dt.name = d.querySelector('#tn').value.trim(); delete dt.link; fin(); };
  }

  function drawTab(c) {
    const s = c.settings, d = c.draw;
    if (!d) return { body: `<div class="empty">No draw yet. Tick the entries and rinks, then tap Make the draw.</div>`, bottom: `<button class="btn" data-act="go" data-to="#comp/${c.id}/rinks">Go to rinks</button>` };
    const order = E.sortRinks(d.round1.map(m => m.rink), greenOrder());
    const byRink = Object.fromEntries(d.round1.map(m => [m.rink, m]));
    const two = s.rounds === 2 && d.table;
    const moved = s.mode === 'tabsin' ? d.teams.reduce((a, t) => a + t.players.filter(p => p.out).length, 0) : 0;
    return {
      keepScroll: true,
      body: `
        ${two && d.moveGreen && state.club.greens.length > 1 ? (d.sameGreen ? `<div class="msg warn">${d.sameGreen} team${d.sameGreen > 1 ? 's stay' : ' stays'} on the same green for game 2 — the ticked rinks don’t allow every team to move. An even number of rinks on each green (e.g. 4 + 4) lets everyone move.</div>` : `<div class="msg ok">Every team moves to the other green for game 2.</div>`) : ''}
        ${moved ? `<div class="msg warn">${moved} player${moved > 1 ? 's are' : ' is'} placed outside their usual group because a position was short (filled from the nearest group). Teams sort out positions themselves on the day.</div>` : ''}
        <div class="card"><div class="lbl">Rinks${two ? ' · same details on both teams’ cards' : ''}</div>
          <table><tr><th>Start</th><th>Teams</th>${two ? '<th class="c">Winners to</th><th class="c">Losers to</th>' : ''}</tr>
          ${order.map(r => `<tr><td><b>${r}</b></td><td>${byRink[r].teams.join(' v ')}</td>${two ? `<td class="c">${d.table[r].winnersTo}</td><td class="c">${d.table[r].losersTo}</td>` : ''}</tr>`).join('')}</table>
        </div>
        <div class="card"><div class="lbl">Teams${s.mode === 'tabsin' ? ' · skip listed first' : ''}</div>
          ${d.teams.map(t => `<div class="row tap" data-act="editteam" data-id="${t.id}"><span class="chip">${t.id}</span><div class="main">${t.name ? esc(t.name) : '<span class="muted">No names yet</span>'}</div><span class="small muted">${startOf(d, t.id)}</span><span class="chev">›</span></div>`).join('')}
          <p class="small muted">${s.mode === 'cards' ? 'Tap a card to link it to a team from the list, or to type its names. This can also be done on the Scores tab.' : 'Tap a team to change a name (e.g. a late replacement).'}</p>
        </div>
        `,
      bottom: `<div class="btns"><button class="btn alt" data-act="redraw">New draw</button><button class="btn" data-act="go" data-to="#comp/${c.id}/cards">Skip cards</button></div>`,
      actions: {
        redraw() { confirmBox(`Make a new draw? The current one${hasScores(c) ? ' and all scores entered' : ''} will be replaced.`, 'New draw', () => { makeDraw(c); render(); toast('New draw made'); }); },
        editteam(el) {
          if (s.mode === 'cards') { linkDialog(c, el.dataset.id, render); return; }
          const t = d.teams.find(x => x.id === el.dataset.id);
          const dd = dialog(`<h3 style="margin:0 0 12px">Team ${t.id}</h3><div class="field"><label>Names (skip first)</label><input type="text" id="tn" value="${esc(t.name)}"></div>
            <div class="btns"><button class="btn alt" data-x>Cancel</button><button class="btn" data-s>Save</button></div>`);
          dd.querySelector('[data-x]').onclick = () => dd.close();
          dd.querySelector('[data-s]').onclick = () => { const v = dd.querySelector('#tn').value.trim(); if (v || s.mode === 'cards') { t.name = v; save(); } dd.close(); render(); };
        },
      },
    };
  }
  // ---------- Skip cards ----------
  function cardList(c) {
    const s = c.settings, d = c.draw;
    const pos = E.FORMATS[s.format].positions;
    return E.sortRinks(d.round1.map(m => m.rink), greenOrder()).flatMap(r => {
      const m = d.round1.find(x => x.rink === r);
      return m.teams.slice().sort().map(id => {
        const t = d.teams.find(x => x.id === id);
        return { title: s.name, team: id, names: t.name, positions: pos, start: r,
          winnersTo: d.table ? d.table[r].winnersTo : '', losersTo: d.table ? d.table[r].losersTo : '', rounds: s.rounds, showPoints: !!s.bonusOn, skins: skinsOf(c) };
      });
    });
  }
  function cardsTab(c) {
    if (!c.draw) return { body: `<div class="empty">Make the draw first; the cards are filled in from it.</div>`, bottom: `<button class="btn" data-act="go" data-to="#comp/${c.id}/rinks">Go to rinks</button>` };
    const cards = cardList(c), sheets = window.BowlsCards.sheets(cards);
    const fileName = c.settings.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') + '_cards.pdf';
    return {
      keepScroll: true,
      body: `
        <div class="msg ok">${cards.length} cards on ${sheets.length} A4 page${sheets.length > 1 ? 's' : ''} · the two cards for each rink sit side by side.</div>
        <div class="sheets">${sheets.map(sh => `<div class="sheetwrap">${window.BowlsCards.sheetSvg(sh)}</div>`).join('')}</div>`,
      bottom: `<div class="btns"><button class="btn alt" data-act="print">Print</button><button class="btn" data-act="pdf">Share PDF</button></div>`,
      actions: {
        print() {
          let pa = document.getElementById('printArea'); if (!pa) { pa = document.createElement('div'); pa.id = 'printArea'; document.body.appendChild(pa); }
          pa.innerHTML = sheets.map(sh => window.BowlsCards.sheetSvg(sh)).join('');
          setTimeout(() => window.print(), 50);
        },
        async pdf() {
          let blob; try { blob = window.BowlsCards.pdf(cards); } catch (e) { toast('Could not make the PDF'); return; }
          const file = new File([blob], fileName, { type: 'application/pdf' });
          try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: c.settings.name + ' skip cards' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
          const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
          toast('PDF saved to Downloads');
        },
      },
    };
  }
  // ---------- Scores: typed card by card ----------
  const teamOrder = (a, b) => a.id.length - b.id.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  function warnText(c, w, me) {
    const other = w.teams.find(t => t !== me), g = w.game - 1, sc = c.scores || {};
    const fmt = id => { const e = (sc[id] || [])[g]; return e.sk ? e.sk.map(x => `${x.f}–${x.a}`).join(', ') : `${e.f}–${e.a}`; };
    return `Game ${w.game} doesn’t match Team ${other}’s card (${me}: ${fmt(me)}, ${other}: ${fmt(other)})`;
  }
  function scoresTab(c) {
    if (!c.draw) return { body: `<div class="empty">Make the draw first.</div>`, bottom: `<button class="btn" data-act="go" data-to="#comp/${c.id}/rinks">Go to rinks</button>` };
    c.scores = c.scores || {};
    const teams = c.draw.teams.slice().sort(teamOrder), games = c.settings.rounds;
    const val = (t, g, k) => { const e = (c.scores[t] || [])[g]; return e && Number.isInteger(e[k]) ? e[k] : ''; };
    const inp = (t, g, k) => `<td class="in g${g}"><input class="sc" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" enterkeyhint="next" autocomplete="off" data-t="${t}" data-g="${g}" data-k="${k}" value="${val(t, g, k)}" aria-label="Team ${t} game ${g + 1} ${k === 'f' ? 'for' : 'against'}"></td>`;
    const gname = ['First game', 'Second game'];
    const sk = skinsOf(c), half = v => String(v).replace('.5', '½').replace(/^0½/, '½');
    const gsum = (t, g) => { const e = (c.scores[t] || [])[g]; if (!sk || !E.gameDone(e, sk)) return '—';
      const l = E.standingsFromCards([{ id: t }], { [t]: [e] }, 1, winPts(c), { skins: sk }).rows[0].rounds[0];
      return `${l.for}–${l.against}<div class="ptsl">${half(l.points)} pts</div>`; };
    function refresh() {
      const n = E.cardsEntered(c.draw.teams, c.scores, games, skinsOf(c)), warns = E.checkCards(c.draw.round1, c.draw.table, c.scores, skinsOf(c));
      document.querySelectorAll('tr.srow').forEach(r => {
        const t = r.dataset.t;
        r.querySelector('.dn').textContent = E.cardsEntered([{ id: t }], c.scores, games, skinsOf(c)) === 1 ? '✓' : '';
        if (sk) for (let g = 0; g < games; g++) { const td = r.querySelector('td.gs' + g); if (td) td.innerHTML = gsum(t, g); }
        for (let g = 0; g < games; g++) r.querySelectorAll('td.g' + g).forEach(td => td.classList.toggle('bad', warns.some(w => w.game === g + 1 && w.teams.includes(t))));
      });
      $('#swarns').innerHTML = warns.length ? `<div class="msg error">${warns.map(w => `⚠ ${esc(warnText(c, w, w.teams[0]))}`).join('<br>')}</div>` : '';
      const noNames = c.settings.mode === 'cards' ? c.draw.teams.filter(x => !x.name).length : 0;
      const cnt = $('#scount'); if (cnt) cnt.innerHTML = `<b>${n}</b> of <b>${teams.length}</b> cards entered${warns.length ? ` · <b>${warns.length}</b> to check` : ''}${noNames ? ` · <b>${noNames}</b> without names` : ''}`;
    }
    return {
      keepScroll: true,
      body: sk ? `
        <table class="sheet-t skins ${games === 1 ? 'one' : ''}">
          <colgroup><col class="c-tm">${'<col class="c-gs">'.repeat(games)}<col class="c-dn"></colgroup>
          <thead><tr class="h1"><th rowspan="2" class="tm">Team</th>${Array.from({ length: games }, (_, g) => `<th class="gh">${gname[g]}</th>`).join('')}<th rowspan="2" class="dn">Done</th></tr>
          <tr class="h2">${Array.from({ length: games }, () => '<th>Shots · points</th>').join('')}</tr></thead>
          <tbody>${teams.map(t => `<tr class="srow" data-t="${t.id}"><td class="tm" data-act="names" data-t="${t.id}">${t.id}</td>${Array.from({ length: games }, (_, g) => `<td class="gs gs${g} g${g}" data-act="names" data-t="${t.id}">${gsum(t.id, g)}</td>`).join('')}<td class="dn"></td></tr>`).join('')}</tbody>
        </table>
        <p class="small muted">Tap a team to open its card. Type the running score at the end of each skin, as written down the card.</p>
        <div id="swarns" style="margin-top:12px"></div>` : `
        <table class="sheet-t ${games === 1 ? 'one' : ''}">
          <colgroup><col class="c-tm">${'<col class="c-sc">'.repeat(2 * games)}<col class="c-dn"></colgroup>
          <thead><tr class="h1"><th rowspan="2" class="tm">Team</th>${Array.from({ length: games }, (_, g) => `<th colspan="2" class="gh">${gname[g]}</th>`).join('')}<th rowspan="2" class="dn">Done</th></tr>
          <tr class="h2">${Array.from({ length: games }, () => '<th>For</th><th>Against</th>').join('')}</tr></thead>
          <tbody>${teams.map(t => `<tr class="srow" data-t="${t.id}"><td class="tm" data-act="names" data-t="${t.id}">${t.id}</td>${Array.from({ length: games }, (_, g) => inp(t.id, g, 'f') + inp(t.id, g, 'a')).join('')}<td class="dn"></td></tr>`).join('')}</tbody>
        </table>
        <div id="swarns" style="margin-top:12px"></div>`,
      bottom: `<div class="count" id="scount"></div><button class="btn" data-act="go" data-to="#comp/${c.id}/results" style="margin-top:0">Results</button>`,
      after() {
        // freeze the two heading rows just under the title bar
        const top = document.querySelector('header.bar').offsetHeight, h1 = document.querySelector('.sheet-t tr.h1');
        document.querySelectorAll('.sheet-t tr.h1 th').forEach(th => th.style.top = top + 'px');
        document.querySelectorAll('.sheet-t tr.h2 th').forEach(th => th.style.top = (top + h1.offsetHeight) + 'px');
        const all = [...document.querySelectorAll('input.sc')];
        // names of the team you are working on, shown in a line under its row
        const cols = sk ? 2 + games : 2 + 2 * games;
        const cardsMode = c.settings.mode === 'cards', pool = c.cardTeams || [];
        const firstScore = t => sk ? document.querySelector(`tr.namesrow input.skin`) : document.querySelector(`input.sc[data-t="${t}"][data-g="0"][data-k="f"]`);
        // Skins: the card for one team, opened under its row
        const nextTeam = t => { const i = teams.findIndex(x => x.id === t); return teams[i + 1] ? teams[i + 1].id : null; };
        const fillSkins = (tr, t) => {
          const box = tr.querySelector('.skarea'); if (!box) return;
          const v = (g, i, k) => { const e = (c.scores[t] || [])[g]; const x = e && e.sk && e.sk[i]; return x && Number.isInteger(x[k]) ? x[k] : ''; };
          box.innerHTML = Array.from({ length: games }, (_, g) => `<div class="skgame"><div class="skhead">${gname[g]}</div>
            <table class="sktab"><tr><th>Skin</th><th>For</th><th>Against</th><th>Pts</th></tr>
            ${sk.plan.map((p, i) => `<tr><td class="skl">${i + 1}<span>ends ${p.from === p.to ? p.from : p.from + '–' + p.to}</span></td>
              <td><input class="skin" type="text" inputmode="numeric" maxlength="2" enterkeyhint="next" autocomplete="off" data-g="${g}" data-i="${i}" data-k="f" value="${v(g, i, 'f')}" aria-label="${gname[g]} skin ${i + 1} for"></td>
              <td><input class="skin" type="text" inputmode="numeric" maxlength="2" enterkeyhint="next" autocomplete="off" data-g="${g}" data-i="${i}" data-k="a" value="${v(g, i, 'a')}" aria-label="${gname[g]} skin ${i + 1} against"></td>
              <td class="skp" data-g="${g}" data-i="${i}"></td></tr>`).join('')}</table>
            <div class="sksum" data-g="${g}"></div></div>`).join('');
          const upd = () => {
            for (let g = 0; g < games; g++) {
              const e = (c.scores[t] || [])[g], pts = e ? E.skinPoints(e, sk) : null, drop = E.skinDrop(e, sk);
              box.querySelectorAll(`td.skp[data-g="${g}"]`).forEach(td => { const i = +td.dataset.i; td.textContent = pts ? half(pts[i]) : ''; });
              box.querySelectorAll(`input.skin[data-g="${g}"]`).forEach(inp => inp.parentElement.classList.toggle('bad', drop >= 0 && +inp.dataset.i === drop));
              const sum = box.querySelector(`.sksum[data-g="${g}"]`);
              if (drop >= 0) sum.innerHTML = `<b class="err">Skin ${drop + 1}: the running score can’t be lower than the skin before.</b>`;
              else if (E.gameDone(e, sk)) { const l = E.standingsFromCards([{ id: t }], { [t]: [e] }, 1, winPts(c), { skins: sk }).rows[0].rounds[0];
                sum.innerHTML = `Shots ${l.for}–${l.against} · skins ${half(l.skinPoints)}${winPts(c) ? ` + ${l.drawn ? 'draw' : l.won ? 'win' : 'loss'} ${half(l.winPoints)}` : ''} = <b>${half(l.points)} pts</b>`; }
              else sum.textContent = '';
            }
          };
          const ins = [...box.querySelectorAll('input.skin')];
          ins.forEach((el, i) => {
            el.addEventListener('input', () => {
              el.value = el.value.replace(/\D/g, '').slice(0, 2);
              const g = +el.dataset.g, si = +el.dataset.i, k = el.dataset.k;
              const arr = c.scores[t] = c.scores[t] || []; const e = arr[g] = arr[g] || {}; e.sk = e.sk || [];
              e.sk[si] = e.sk[si] || {}; e.sk[si][k] = el.value === '' ? null : parseInt(el.value, 10);
              const lastS = e.sk[sk.plan.length - 1] || {}; e.f = Number.isInteger(lastS.f) ? lastS.f : null; e.a = Number.isInteger(lastS.a) ? lastS.a : null;
              c.status = statusLabel(c).toLowerCase(); save(); upd(); refresh();
            });
            el.addEventListener('focus', () => el.select());
            el.addEventListener('keydown', ev => {
              if (ev.key !== 'Enter') return; ev.preventDefault();
              if (ins[i + 1]) { ins[i + 1].focus(); return; }
              const nt = nextTeam(t); if (nt) { if (cardsMode) focusNames(nt); else { showNames(nt); const f = firstScore(nt); if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); } } } else el.blur();
            });
          });
          upd();
        };
        // Draw cards: the line under the row links the card to a team from the list, or takes typed names
        const fillNames = (tr, t) => {
          const dt = c.draw.teams.find(x => x.id === t), td = tr.querySelector('.nmarea') || tr.querySelector('td');
          const used = new Set(c.draw.teams.filter(x => Number.isInteger(x.link)).map(x => x.link));
          const free = pool.map((p, i) => ({ i, name: p.name })).filter(p => !used.has(p.i));
          if (Number.isInteger(dt.link)) {
            td.innerHTML = `<div class="nmline"><span>Card ${t}: ${esc(dt.name)}</span><button class="nmbtn" data-unlink>Unlink</button></div>`;
            td.querySelector('[data-unlink]').onclick = () => { dt.name = ''; delete dt.link; save(); fillNames(tr, t); refresh(); };
          } else if (pool.length && !tr.dataset.typing) {
            td.innerHTML = `<div class="nmhead">Card ${t}: which team? <button class="nmbtn" data-type>Type names</button></div>
              ${free.length ? `<div class="nmpick">${free.map(p => `<button data-i="${p.i}">${esc(p.name)}</button>`).join('')}</div>` : '<div>Every team on the list is linked.</div>'}`;
            td.querySelectorAll('.nmpick [data-i]').forEach(bt => bt.onclick = () => { const i = +bt.dataset.i; dt.link = i; dt.name = pool[i].name; save(); fillNames(tr, t); refresh(); const f = firstScore(t); if (f) f.focus(); });
            td.querySelector('[data-type]').onclick = () => { tr.dataset.typing = '1'; fillNames(tr, t); const ni = td.querySelector('input.nm'); if (ni) ni.focus(); };
          } else {
            td.innerHTML = `<label>Card ${t} names (skip first)<input type="text" class="nm" autocomplete="off" enterkeyhint="next" value="${esc(dt.name)}" placeholder="Type the names off the card"></label>`;
            const ni = td.querySelector('input.nm');
            ni.addEventListener('input', () => { dt.name = ni.value.trim(); save(); refresh(); });
            ni.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const f = firstScore(t); if (f) f.focus(); } });
          }
        };
        const showNames = t => {
          const cur = document.querySelector('tr.namesrow');
          if (cur && cur.dataset.t === t) return;
          if (cur) cur.remove();
          document.querySelectorAll('tr.srow.cur').forEach(r => r.classList.remove('cur'));
          const row = document.querySelector(`tr.srow[data-t="${t}"]`); if (!row) return;
          const team = teams.find(x => x.id === t);
          row.classList.add('cur');
          if (sk) {
            row.insertAdjacentHTML('afterend', `<tr class="namesrow skrow" data-t="${t}"><td colspan="${cols}"><div class="nmarea">${cardsMode ? '' : `Team ${t}: ${esc(team.name)}`}</div><div class="skarea"></div></td></tr>`);
            if (cardsMode) fillNames(row.nextElementSibling, t);
            fillSkins(row.nextElementSibling, t);
          } else if (cardsMode) {
            row.insertAdjacentHTML('afterend', `<tr class="namesrow" data-t="${t}"><td colspan="${cols}"></td></tr>`);
            fillNames(row.nextElementSibling, t);
          } else row.insertAdjacentHTML('afterend', `<tr class="namesrow" data-t="${t}"><td colspan="${cols}">Team ${t}: ${esc(team.name)}</td></tr>`);
        };
        // Draw cards: each card is entered top to bottom, names (or team) first, then the scores
        const focusNames = t => {
          showNames(t);
          const tr = document.querySelector('tr.namesrow'), ni = tr && tr.querySelector('input.nm');
          if (ni) { ni.focus(); ni.scrollIntoView({ block: 'center' }); return; }
          const dt = c.draw.teams.find(x => x.id === t);
          if (Number.isInteger(dt.link)) { const f = firstScore(t); if (f) f.focus(); return; }
          if (document.activeElement) document.activeElement.blur();
          if (tr) tr.scrollIntoView({ block: 'center' });
        };
        screen.actions = Object.assign(screen.actions || {}, { names(el) {
          if (cardsMode) focusNames(el.dataset.t);
          else { showNames(el.dataset.t); if (sk) { const f = [...document.querySelectorAll('tr.namesrow input.skin')].find(x => x.value === '') || firstScore(el.dataset.t); if (f) f.focus(); } }
        } });
        all.forEach((el, i) => {
          el.addEventListener('input', () => {
            el.value = el.value.replace(/\D/g, '').slice(0, 2);
            const t = el.dataset.t, g = +el.dataset.g, k = el.dataset.k;
            const arr = c.scores[t] = c.scores[t] || [];
            arr[g] = arr[g] || {}; arr[g][k] = el.value === '' ? null : parseInt(el.value, 10);
            c.status = statusLabel(c).toLowerCase(); save(); refresh();
          });
          el.addEventListener('keydown', e => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const nx = all[i + 1];
            if (cardsMode && (!nx || nx.dataset.t !== el.dataset.t)) { if (nx) focusNames(nx.dataset.t); else el.blur(); return; }
            if (nx) nx.focus(); else el.blur();
          });
          el.addEventListener('focus', () => { el.select(); showNames(el.dataset.t); });
        });
        refresh();
      },
    };
  }

  // ---------- Results ----------
  function resultsData(c) {
    const s = c.settings, teams = c.draw.teams, wp = winPts(c);
    const st = E.standingsFromCards(teams, c.scores || {}, s.rounds, wp, { booby: s.booby, skins: skinsOf(c) });
    const n = E.cardsEntered(teams, c.scores || {}, s.rounds, skinsOf(c)), warns = E.checkCards(c.draw.round1, c.draw.table, c.scores || {}, skinsOf(c));
    const name = id => (teams.find(t => t.id === id) || {}).name || '';
    return { st, n, warns, wp, name, total: teams.length };
  }
  const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  function prizeText(p, wp) {
    const r = p.row || p.line;
    return `${wp ? `${r.points} pts, ` : ''}${signed(r.score)}${p.line ? ' in game 2' : ''}`;
  }
  // Only one prize per team is a club rule, not the app's: the clash is shown, the organisers decide.
  function clashText(cl, name, wp) {
    const nm = id => name(id) ? ` (${name(id)})` : '';
    const nx = cl.next ? `Next best game ${cl.game}: Team ${cl.next.team}${nm(cl.next.team)}, ${wp ? `${cl.next.line.points} pts, ` : ''}${signed(cl.next.line.score)}.` : `No other team for best game ${cl.game}.`;
    return { lead: `Team ${cl.team} also won ${cl.prize}.`, next: nx };
  }
  function resultsTab(c) {
    if (!c.draw) return { body: `<div class="empty">Make the draw first.</div>` };
    const { st, n, warns, wp, name, total } = resultsData(c);
    if (!n && !hasScores(c)) return { body: `<div class="empty">No scores yet. Enter the cards on the Scores tab.</div>`, bottom: `<button class="btn" data-act="go" data-to="#comp/${c.id}/scores">Enter scores</button>` };
    const rows = st.rows.filter(r => r.played);
    return {
      keepScroll: true,
      body: `
        ${n < total ? `<div class="msg warn">Results so far — ${total - n} card${total - n > 1 ? 's' : ''} still to enter.</div>` : '<div class="msg ok">All cards entered.</div>'}
        ${warns.length ? `<div class="msg error">${warns.length} pair${warns.length > 1 ? 's' : ''} of cards don’t agree. Check them on the Scores tab.</div>` : ''}
        <div class="card"><div class="lbl">Prizes</div>
          ${st.prizes.map(p => `<div class="row"><div class="main"><b>${esc(p.prize)}</b><div class="sub">Team ${p.team}${name(p.team) ? ` · ${esc(name(p.team))}` : ''}</div></div><b>${prizeText(p, wp)}</b></div>${st.clash && p.line ? (t => `<div class="msg warn" style="margin:8px 0">${esc(t.lead)} ${esc(t.next)}</div>`)(clashText(st.clash, name, wp)) : ''}`).join('') || '<div class="muted">—</div>'}
        </div>
        <div class="card" style="overflow-x:auto"><div class="lbl">Placings</div>
          <table><tr><th>#</th><th>Team</th>${wp ? '<th class="c">Pts</th>' : ''}<th class="c">For</th><th class="c">Agst</th><th class="c">Diff</th></tr>
          ${rows.map(r => `<tr><td>${r.place}</td><td><b>${r.team}</b><div class="small muted">${esc(r.name)}</div></td>${wp ? `<td class="c"><b>${r.points}</b></td>` : ''}<td class="c">${r.for}</td><td class="c">${r.against}</td><td class="c"><b>${signed(r.score)}</b></td></tr>`).join('')}</table>
          <p class="small muted">Ranked on ${wp ? 'points, then ' : ''}difference, then fewest shots against.</p>
        </div>`,
      bottom: `<div class="btns"><button class="btn alt" data-act="print">Print</button><button class="btn" data-act="share">Share</button></div>`,
      actions: {
        async share() {
          const lines = [`${c.settings.name} — results${n < total ? ' (so far)' : ''}`, ''];
          st.prizes.forEach(p => { lines.push(`${p.prize}: Team ${p.team}${name(p.team) ? ` (${name(p.team)})` : ''} ${prizeText(p, wp)}`); if (st.clash && p.line) { const t = clashText(st.clash, name, wp); lines.push(`  Note: ${t.lead} ${t.next}`); } });
          lines.push('', 'Placings:');
          rows.forEach(r => lines.push(`${r.place}. Team ${r.team} – ${wp ? `${r.points} pts, ` : ''}${signed(r.score)} (${r.for}–${r.against})${r.name ? ` – ${r.name}` : ''}`));
          const text = lines.join('\n');
          try { if (navigator.share) { await navigator.share({ title: c.settings.name + ' results', text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
          try { await navigator.clipboard.writeText(text); toast('Results copied — paste into WhatsApp'); } catch (e) { toast('Could not share'); }
        },
        print() {
          let pa = document.getElementById('printArea'); if (!pa) { pa = document.createElement('div'); pa.id = 'printArea'; document.body.appendChild(pa); }
          pa.innerHTML = `<div class="printres"><h1>${esc(c.settings.name)} — results</h1><p>${esc(state.club.name)} · ${fmtDate(c.created)}${n < total ? ' · results so far' : ''}</p>
            <h2>Prizes</h2><table>${st.prizes.map(p => `<tr><td><b>${esc(p.prize)}</b></td><td class="c">Team ${p.team}</td><td>${esc(name(p.team))}</td><td>${prizeText(p, wp)}</td></tr>`).join('')}</table>
            ${st.clash ? (t => `<p style="margin:3mm 0 0"><b>Note:</b> ${esc(t.lead)} ${esc(t.next)}</p>`)(clashText(st.clash, name, wp)) : ''}
            <h2>Placings</h2><table><tr><th class="c">#</th><th class="c">Team</th><th>Players</th>${wp ? '<th class="c">Pts</th>' : ''}<th class="c">For</th><th class="c">Agst</th><th class="c">Diff</th></tr>
            ${rows.map(r => `<tr><td class="c">${r.place}</td><td class="c"><b>${r.team}</b></td><td>${esc(r.name)}</td>${wp ? `<td class="c">${r.points}</td>` : ''}<td class="c">${r.for}</td><td class="c">${r.against}</td><td class="c">${signed(r.score)}</td></tr>`).join('')}</table></div>`;
          setTimeout(() => window.print(), 50);
        },
      },
    };
  }

  function startOf(d, id) { const m = d.round1.find(x => x.teams.includes(id)); return m ? m.rink : ''; }

  // ---------- Club ladder ----------
  function todayISO() { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function shortDate(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
  let ladderEdit = false;
  const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  const ladderName = id => { const m = state.members.find(x => x.id === id); return m ? m.name : '(removed)'; };
  const lplace = r => r.place;
  const isoDate = iso => fmtDate(new Date(iso + 'T12:00:00').getTime());
  // One view of a ladder (current or a past season) used for Share and Print.
  function currentLadderView() {
    const L = state.ladder, nm = ladderName;
    const played = L.challenges.filter(c => c.status === 'played');
    return {
      period: L.seasonStart ? `Season from ${isoDate(L.seasonStart)}` : '', stamp: `Updated ${fmtDate(Date.now())}`,
      rows: E.ladderTable(L).map(r => Object.assign({}, r, { name: nm(r.id) })),
      results: played.map(c => { const l = c.winner === c.challenger ? c.defender : c.challenger;
        return { date: c.resultDate, winner: nm(c.winner), loser: nm(l), ws: Math.max(c.shotsC, c.shotsD), ls: Math.min(c.shotsC, c.shotsD) }; })
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
      open: L.challenges.filter(c => c.status === 'open').sort((a, b) => a.date < b.date ? -1 : 1)
        .map(c => ({ a: nm(c.challenger), b: nm(c.defender), date: c.date, due: E.dueDate(c) })),
    };
  }
  function seasonView(se) {
    return { period: `Season ${isoDate(se.start)} – ${isoDate(se.end)} · final table`, stamp: '', rows: se.table, results: se.results, open: [] };
  }
  function ladderShareText(v) {
    const lines = [`*${state.club.name} – Singles Ladder*`]; if (v.period) lines.push(`_${v.period}_`); if (v.stamp) lines.push(`_${v.stamp}_`); lines.push('');
    v.rows.forEach(r => lines.push(`*${lplace(r)}. ${r.name}* – ${r.points} pts, ${sgn(r.diff)} (P${r.played} W${r.won} L${r.lost})`));
    if (v.results.length) {
      lines.push('', '*Results* (most recent first)'); let day = null;
      v.results.forEach(x => { if (x.date !== day) { day = x.date; lines.push(`_${shortDate(day)}_`); } lines.push(`${x.winner} ${x.ws}–${x.ls} ${x.loser} (2–${E.ladderPoints(x.ls, x.ws)} pts)`); });
    }
    if (v.open.length) { lines.push('', '*Games to play*'); v.open.forEach(o => lines.push(`${o.a} v ${o.b} – by ${shortDate(o.due)}`)); }
    lines.push('', '_Win 2 pts · lose by 3 or fewer 1 pt · points, then shot difference_');
    return lines.join('\n');
  }
  async function shareLadderText(text) {
    try { if (navigator.share) { await navigator.share({ title: 'Club ladder', text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Ladder copied'); } catch (e) { toast('Could not share'); }
  }
  function printLadder(v) {
    let pa = document.getElementById('printArea'); if (!pa) { pa = document.createElement('div'); pa.id = 'printArea'; document.body.appendChild(pa); }
    pa.innerHTML = `<div class="printres ladderprint"><h1>${esc(state.club.name)} — Singles Ladder</h1><p>${[v.period, v.stamp].filter(Boolean).map(esc).join(' · ')}<br>Win 2 points · lose by 3 shots or fewer 1 point · ordered on points, then shot difference</p>
      <table><tr><th class="c">#</th><th>Name</th><th class="c">Played</th><th class="c">Won</th><th class="c">Lost</th><th class="c">Points</th><th class="c">For</th><th class="c">Against</th><th class="c">Diff</th></tr>
      ${v.rows.map(r => `<tr><td class="c"><b>${lplace(r)}</b></td><td><b>${esc(r.name)}</b></td><td class="c">${r.played}</td><td class="c">${r.won}</td><td class="c">${r.lost}</td><td class="c"><b>${r.points}</b></td><td class="c">${r.for}</td><td class="c">${r.against}</td><td class="c">${sgn(r.diff)}</td></tr>`).join('')}</table>
      ${v.open.length ? `<h2>Games to play</h2><table>${v.open.map(o => `<tr><td>${esc(o.a)} v ${esc(o.b)}</td><td class="c">challenged ${shortDate(o.date)}</td><td class="c">play by ${shortDate(o.due)}</td></tr>`).join('')}</table>` : ''}
      <p style="margin-top:6mm">Anyone may challenge anyone. Singles, first to 21 (24 at most). Play within 2 weeks. Give both scores to the ladder organiser.</p></div>`;
    setTimeout(() => window.print(), 50);
  }
  function newSeasonDialog() {
    const L = state.ladder, n = L.challenges.filter(c => c.status === 'played').length, op = L.challenges.filter(c => c.status === 'open').length;
    const d = dialog(`<h3 style="margin:0 0 10px">Start a new season</h3>
      <p style="margin:0 0 10px">Everyone goes back to 0 points. The current table and its ${n} result${n === 1 ? '' : 's'} are saved under <b>Past seasons</b>, where they can be printed or shared.</p>
      <p class="small muted" style="margin:0 0 10px">Players stay on the ladder, in the current order, until games are played.${op ? ` The ${op} game${op === 1 ? '' : 's'} still to play carr${op === 1 ? 'ies' : 'y'} over and will count in the new season.` : ''}</p>
      <div class="field"><label>New season starts</label><input type="date" id="sdate" value="${todayISO()}"></div>
      <div class="btns"><button class="btn alt" data-x>Cancel</button><button class="btn" data-s>Start new season</button></div>`);
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelector('[data-s]').onclick = () => { const day = d.querySelector('#sdate').value || todayISO(); E.newSeason(L, day, ladderName); save(); d.close(); render(); toast('New season started'); };
  }
  function pastSeasonsDialog() {
    const L = state.ladder, list = (L.seasons || []).map((se, i) => ({ se, i })).reverse();
    const d = dialog(`<h3 style="margin:0 0 10px">Past seasons</h3>
      ${list.map(({ se, i }) => `<div class="lres" data-i="${i}"><div class="row tap"><div class="main"><b>${isoDate(se.start)} – ${isoDate(se.end)}</b>
        <div class="sub">${se.table[0] ? `Top: ${esc(se.table[0].name)} (${se.table[0].points} pts)` : 'No players'} · ${se.results.length} result${se.results.length === 1 ? '' : 's'}</div></div></div>
        <div class="lresact btns"><button class="btn alt" data-v="${i}">View</button><button class="btn alt" data-p="${i}">Print</button><button class="btn alt" data-sh="${i}">Share</button></div></div>`).join('')}
      <button class="btn alt" data-x>Close</button>`);
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelectorAll('.lres > .row').forEach(r => r.onclick = () => { const b = r.parentElement, on = !b.classList.contains('sel'); d.querySelectorAll('.lres.sel').forEach(x => x.classList.remove('sel')); if (on) b.classList.add('sel'); });
    d.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { d.close(); printLadder(seasonView(L.seasons[+b.dataset.p])); });
    d.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => shareLadderText(ladderShareText(seasonView(L.seasons[+b.dataset.sh]))));
    d.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { const se = L.seasons[+b.dataset.v]; d.close();
      const v = dialog(`<h3 style="margin:0 0 4px">Final table</h3><p class="small muted" style="margin:0 0 8px">${isoDate(se.start)} – ${isoDate(se.end)}</p>
        <table class="ltab"><tr><th class="c">#</th><th>Name</th><th class="c">Pl</th><th class="c">Pts</th><th class="c">+/−</th></tr>
        ${se.table.map(r => `<tr><td class="c"><b>${lplace(r)}</b></td><td>${esc(r.name)}</td><td class="c">${r.played}</td><td class="c"><b>${r.points}</b></td><td class="c">${sgn(r.diff)}</td></tr>`).join('')}</table>
        <button class="btn alt" data-x>Back</button>`);
      v.querySelector('[data-x]').onclick = () => { v.close(); pastSeasonsDialog(); }; });
  }
  function ladderScreen() {
    const L = state.ladder, today = todayISO(), nm = ladderName;
    const table = E.ladderTable(L);
    const open = L.challenges.filter(c => c.status === 'open').sort((a, b) => a.date < b.date ? -1 : 1);
    const chRows = open.map(c => {
      const od = E.isOverdue(c, today);
      return `<div class="row tap" data-act="ch" data-id="${c.id}"><div class="main"><b>${esc(nm(c.challenger))}</b> v <b>${esc(nm(c.defender))}</b>
        <div class="sub ${od ? 'overdue' : ''}">${od ? 'OVERDUE — ' : ''}challenged ${shortDate(c.date)} · play by ${shortDate(E.dueDate(c))}</div></div><span class="chev">›</span></div>`;
    }).join('');
    const rows = table.map(r => `<tr><td class="c"><b>${lplace(r)}</b></td><td>${esc(nm(r.id))}</td><td class="c">${r.played}</td><td class="c"><b>${r.points}</b></td><td class="c">${sgn(r.diff)}</td>
        ${ladderEdit ? `<td class="c"><span class="ledit"><button data-act="lrem" data-id="${r.id}" class="lx" aria-label="Remove">✕</button></span></td>` : ''}</tr>`).join('');
    return {
      title: 'Club ladder', sub: `${L.seasonStart ? `Season from ${shortDate(L.seasonStart)} · ` : ''}${L.players.length} players · win 2 · lose by 3 or fewer 1`, back: '#home', keepScroll: true,
      body: `
        ${open.length ? `<div class="card"><div class="lbl">Games to play (${open.length})</div>${chRows}<p class="small muted">Tap a game to enter the result or cancel it.</p></div>` : ''}
        <div class="card"><div class="lbl">Ladder${ladderEdit ? ' · remove players' : ''}</div>
          ${L.players.length ? `<table class="ltab"><tr><th class="c">#</th><th>Name</th><th class="c">Pl</th><th class="c">Pts</th><th class="c">+/−</th>${ladderEdit ? '<th></th>' : ''}</tr>${rows}</table>
            <p class="small muted">Win 2 points; lose by 3 shots or fewer (e.g. 18–21, 20–23) 1 point. Ordered on points, then shot difference.</p>`
          : `<div class="empty">No players yet. Tap Add players.</div>`}
        </div>
        <div class="btns"><button class="btn alt" data-act="ladd">Add players</button><button class="btn alt" data-act="ledit">${ladderEdit ? 'Done' : 'Remove players'}</button></div>
        <div class="btns"><button class="btn alt" data-act="lhist">Results</button><button class="btn alt" data-act="lprint">Print</button><button class="btn alt" data-act="lshare">Share</button></div>
        <div class="btns">${(L.seasons || []).length ? '<button class="btn alt" data-act="lpast">Past seasons</button>' : ''}${L.players.length ? '<button class="btn alt" data-act="lseason">New season</button>' : ''}</div>`,
      bottom: L.players.length > 1 ? `<button class="btn" data-act="lnew">+ New challenge</button>` : '',
      actions: {
        ledit() { ladderEdit = !ladderEdit; render(); },
        lrem(el) { const id = el.dataset.id, busy = !!E.openChallengeOf(L, id); confirmBox(`Take ${nm(id)} off the ladder?${busy ? ' Their games still to play are cancelled.' : ''}`, 'Remove', () => { E.ladderRemove(L, id); save(); render(); }); },
        ladd() { ladderAddDialog(); },
        lnew() { challengeDialog(); },
        ch(el) { challengeActionDialog(L.challenges.find(c => c.id === el.dataset.id)); },
        lhist() { ladderHistoryDialog(); },
        lprint() { printLadder(currentLadderView()); },
        lshare() { shareLadderText(ladderShareText(currentLadderView())); },
        lseason() { newSeasonDialog(); },
        lpast() { pastSeasonsDialog(); },
      },
    };
  }
  function ladderAddDialog() {
    const L = state.ladder, avail = state.members.filter(m => !m.left && !L.players.includes(m.id)).sort(byName);
    const picked = new Set();
    const d = dialog(`<h3 style="margin:0 0 6px">Add players</h3>
      <p class="small muted" style="margin:0 0 8px">New players start on 0 points.</p>
      ${avail.length ? `<div class="pick">${avail.map(m => `<div class="row tap" data-m="${m.id}"><span class="check"></span><div class="main">${esc(m.name)}</div></div>`).join('')}</div>` : '<div class="empty">Everyone on the members list is already on the ladder.</div>'}
      <div class="btns"><button class="btn alt" data-x>Cancel</button><button class="btn" data-s>Add</button></div>`);
    d.querySelectorAll('[data-m]').forEach(r => r.onclick = () => { const id = r.dataset.m, ck = r.querySelector('.check');
      if (picked.has(id)) picked.delete(id); else picked.add(id); ck.classList.toggle('on', picked.has(id)); ck.textContent = picked.has(id) ? '✓' : ''; });
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelector('[data-s]').onclick = () => { if (!picked.size) { d.close(); return; } E.ladderAdd(L, [...picked]); save(); d.close(); render(); toast(`${picked.size} added`); };
  }
  function challengeDialog() {
    const L = state.ladder, nm = ladderName;
    const players = L.players.slice().sort((a, b) => nm(a).localeCompare(nm(b)));
    let ch = null, def = null;
    const d = dialog(`<h3 style="margin:0 0 10px">New challenge</h3>
      <div class="field"><label>Challenger</label><select id="chsel"><option value="">Choose…</option>${players.map(id => `<option value="${id}">${esc(nm(id))}</option>`).join('')}</select></div>
      <div class="field"><label>Plays</label><div id="defs" class="groups pick"><div class="small muted">Choose the challenger first.</div></div></div>
      <div class="field"><label>Date of challenge</label><input type="date" id="chdate" value="${todayISO()}"></div>
      <div class="btns"><button class="btn alt" data-x>Cancel</button><button class="btn" data-s disabled>Issue</button></div>`);
    const go = d.querySelector('[data-s]');
    d.querySelector('#chsel').onchange = e => {
      ch = e.target.value || null; def = null; go.disabled = true;
      const defs = ch ? E.eligibleDefenders(L, ch).sort((a, b) => nm(a).localeCompare(nm(b))) : [];
      d.querySelector('#defs').innerHTML = defs.map(id => `<button data-d="${id}">${esc(nm(id))}</button>`).join('') || '<div class="small muted">Nobody available.</div>';
      d.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { def = b.dataset.d; d.querySelectorAll('[data-d]').forEach(x => x.classList.toggle('on', x === b)); go.disabled = false; });
    };
    d.querySelector('[data-x]').onclick = () => d.close();
    go.onclick = () => { const date = d.querySelector('#chdate').value || todayISO();
      try { E.issueChallenge(L, ch, def, date, uid); save(); d.close(); render(); toast(`Play by ${shortDate(E.addDays(date, E.LADDER_DAYS))}`); } catch (e) { toast(e.message); } };
  }
  function challengeActionDialog(c) {
    const L = state.ladder, nm = ladderName;
    if (!c) return;
    const d = dialog(`<h3 style="margin:0 0 4px">${esc(nm(c.challenger))} v ${esc(nm(c.defender))}</h3>
      <p class="small muted" style="margin:0 0 10px">Play by ${shortDate(E.dueDate(c))} · first to 21 (24 at most)</p>
      <div class="lscore"><label>${esc(nm(c.challenger))}<input class="sc" id="sC" type="text" inputmode="numeric" maxlength="2"></label>
      <label>${esc(nm(c.defender))}<input class="sc" id="sD" type="text" inputmode="numeric" maxlength="2"></label></div>
      <div id="lpts" class="small" style="min-height:22px;margin:-4px 0 8px;font-weight:700"></div>
      <div class="field"><label>Date played</label><input type="date" id="rdate" value="${todayISO()}"></div>
      <button class="btn" data-s>Save result</button>
      <button class="btn danger" data-c>Cancel challenge</button>
      <button class="btn alt" data-x>Close</button>`);
    const num = id => { const v = d.querySelector(id).value.replace(/\D/g, ''); return v === '' ? null : parseInt(v, 10); };
    const showPts = () => { const a = num('#sC'), b = num('#sD'), out = d.querySelector('#lpts');
      out.textContent = a !== null && b !== null && E.validLadderScore(a, b) ? `Points: ${nm(c.challenger)} ${E.ladderPoints(a, b)}, ${nm(c.defender)} ${E.ladderPoints(b, a)}` : ''; };
    d.querySelectorAll('input.sc').forEach(i => i.oninput = () => { i.value = i.value.replace(/\D/g, '').slice(0, 2); showPts(); });
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelector('[data-s]').onclick = () => {
      const a = num('#sC'), b = num('#sD'), date = d.querySelector('#rdate').value || todayISO();
      if (a === null || b === null || !E.validLadderScore(a, b)) { toast('The winner must have 21 to 24, the loser less than 21'); return; }
      const r = E.recordResult(L, c.id, a, b, date); save(); d.close(); render();
      toast(`${nm(r.winner)} wins · ${nm(c.challenger)} ${r.pointsC} pt${r.pointsC === 1 ? '' : 's'}, ${nm(c.defender)} ${r.pointsD} pt${r.pointsD === 1 ? '' : 's'}`);
    };
    d.querySelector('[data-c]').onclick = () => { d.close(); confirmBox('Cancel this challenge? The ladder does not change.', 'Cancel challenge', () => { E.cancelChallenge(L, c.id); save(); render(); }); };
  }
  function ladderHistoryDialog() {
    const L = state.ladder, nm = ladderName;
    const done = L.challenges.filter(c => c.status === 'played').sort((a, b) => (b.resultDate || '').localeCompare(a.resultDate || ''));
    const d = dialog(`<h3 style="margin:0 0 10px">Ladder results</h3>
      ${done.length ? done.map(c => { const w = c.winner, l = w === c.challenger ? c.defender : c.challenger;
        const ws = Math.max(c.shotsC, c.shotsD), ls = Math.min(c.shotsC, c.shotsD);
        return `<div class="lres" data-r="${c.id}"><div class="row tap"><div class="main"><b>${esc(nm(w))}</b> beat ${esc(nm(l))} ${ws}–${ls}<div class="sub">${shortDate(c.resultDate)} · ${esc(nm(w))} 2 pts, ${esc(nm(l))} ${E.ladderPoints(ls, ws)} pt${E.ladderPoints(ls, ws) === 1 ? '' : 's'}</div></div></div>
          <div class="lresact btns"><button class="btn alt" data-ed="${c.id}">Edit</button><button class="btn danger" data-del="${c.id}">Delete</button></div></div>`; }).join('') : '<div class="empty">No results yet.</div>'}
      ${done.length ? '<p class="small muted">Tap a result to edit or delete it.</p>' : ''}
      <button class="btn alt" data-x>Close</button>`);
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelectorAll('.lres > .row').forEach(r => r.onclick = () => {
      const box = r.parentElement, on = !box.classList.contains('sel');
      d.querySelectorAll('.lres.sel').forEach(x => x.classList.remove('sel'));
      if (on) box.classList.add('sel');
    });
    d.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const c = L.challenges.find(x => x.id === b.dataset.del); if (!c) return;
      const w = c.winner, l = w === c.challenger ? c.defender : c.challenger;
      d.close();
      confirmBox(`Delete the result ${nm(w)} beat ${nm(l)} ${Math.max(c.shotsC, c.shotsD)}–${Math.min(c.shotsC, c.shotsD)} (${shortDate(c.resultDate)})? The ladder is worked out again without it. This cannot be undone.`, 'Delete', () => { E.deleteGame(L, c.id); save(); render(); toast('Result deleted'); ladderHistoryDialog(); });
    });
    d.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { const c = L.challenges.find(x => x.id === b.dataset.ed); if (!c) return; d.close(); editResultDialog(c); });
  }
  function editResultDialog(c) {
    const L = state.ladder, nm = ladderName;
    const ids = [...new Set(L.players.concat([c.challenger, c.defender]))].sort((a, b) => nm(a).localeCompare(nm(b)));
    const sel = (id, cur) => `<select id="${id}">${ids.map(x => `<option value="${x}" ${x === cur ? 'selected' : ''}>${esc(nm(x))}</option>`).join('')}</select>`;
    const d = dialog(`<h3 style="margin:0 0 10px">Edit result</h3>
      <div class="lscore"><label>Player${sel('eA', c.challenger)}<input class="sc" id="sA" type="text" inputmode="numeric" maxlength="2" value="${c.shotsC}"></label>
      <label>Player${sel('eB', c.defender)}<input class="sc" id="sB" type="text" inputmode="numeric" maxlength="2" value="${c.shotsD}"></label></div>
      <div id="lpts" class="small" style="min-height:22px;margin:-4px 0 8px;font-weight:700"></div>
      <div class="field"><label>Date played</label><input type="date" id="edate" value="${c.resultDate || todayISO()}"></div>
      <div class="btns"><button class="btn alt" data-x>Cancel</button><button class="btn" data-s>Save</button></div>`);
    const num = id => { const v = d.querySelector(id).value.replace(/\D/g, ''); return v === '' ? null : parseInt(v, 10); };
    const showPts = () => { const a = num('#sA'), b = num('#sB'), out = d.querySelector('#lpts'), A = d.querySelector('#eA').value, B = d.querySelector('#eB').value;
      out.textContent = a !== null && b !== null && E.validLadderScore(a, b) ? `Points: ${nm(A)} ${E.ladderPoints(a, b)}, ${nm(B)} ${E.ladderPoints(b, a)}` : ''; };
    d.querySelectorAll('input.sc').forEach(i => i.oninput = () => { i.value = i.value.replace(/\D/g, '').slice(0, 2); showPts(); });
    d.querySelectorAll('select').forEach(s => s.onchange = showPts); showPts();
    d.querySelector('[data-x]').onclick = () => { d.close(); ladderHistoryDialog(); };
    d.querySelector('[data-s]').onclick = () => {
      try { E.editResult(L, c.id, d.querySelector('#eA').value, d.querySelector('#eB').value, num('#sA'), num('#sB'), d.querySelector('#edate').value); }
      catch (e) { toast(e.message); return; }
      save(); d.close(); render(); toast('Result changed'); ladderHistoryDialog();
    };
  }

  // ---------- About ----------
  const CONTACT = 'robmolliere@proton.me';
  const GROUP_URL = 'https://chat.whatsapp.com/F4jWmIMxH0SJgMOU5loEgI';
  function aboutScreen() {
    const subject = encodeURIComponent('Bowls Competition Manager – suggestion');
    const body = encodeURIComponent(`App version: ${VERSION}\nClub: ${state.club ? state.club.name : ''}\nPhone: ${navigator.userAgent.includes('iPhone') ? 'iPhone' : navigator.userAgent.includes('Android') ? 'Android' : 'other'}\n\nYour suggestion or problem:\n`);
    return {
      title: 'About this app', back: '#home',
      body: `
        <div class="card" style="text-align:center">
          <img src="icons/icon-192.png" alt="" width="96" height="96" style="border-radius:22px;margin:6px auto 8px;display:block">
          <div style="font-size:21px;font-weight:800">Bowls Competition Manager</div>
          <div class="muted">Version ${VERSION}</div>
          <div style="margin-top:8px">Made by <b>Wobstix</b></div>
        </div>
        <div class="card"><div class="lbl" style="text-align:center;font-size:15px;line-height:1.35">Property of<br>Queens Bowling Club, Durban</div>
          <p class="small" style="margin:0">This app was created for, and first used by, Queens Bowling Club. It is shared free of charge and may not be sold or charged for.</p>
        </div>
        <div class="card"><div class="lbl">Suggestions and problems</div>
          <p class="small" style="margin-top:0">Would you like something changed or added, or has something gone wrong? Send a note — your app version and club name are filled in for you.</p>
          <a class="btn" href="mailto:${CONTACT}?subject=${subject}&body=${body}" style="text-decoration:none">Suggest a change / report a problem</a>
          <p class="small muted" style="margin-bottom:0">Or email <b>${CONTACT}</b></p>
        </div>
        <div class="card"><div class="lbl">WhatsApp group</div>
          <p class="small" style="margin-top:0">Join the <b>Bowls Management App</b> group for help, questions and ideas from other clubs using the app.</p>
          <button class="btn alt" data-act="joingroup">Join the WhatsApp group</button>
          <p class="small muted" style="margin-bottom:0">When you join, please say hello with your club name. Members of a WhatsApp group can see each other’s phone numbers.</p>
        </div>
        <div class="card"><div class="lbl">Your information</div>
          <p class="small" style="margin:0">Everything you enter stays on this phone. The only thing the app sends is your <b>club’s name</b>, once (and again if you rename the club), so that Wobstix has a record of the clubs using it. Nothing else is sent unless you share a backup, skip cards or results yourself.</p>
        </div>`,
      actions: {
        joingroup() {
          const club = state.club && state.club.name ? state.club.name : '';
          const intro = club ? `Hi everyone – ${club} here, using the Bowls Competition Manager.` : 'Hi everyone – a new club here, using the Bowls Competition Manager.';
          try { if (navigator.clipboard) navigator.clipboard.writeText(intro).catch(() => {}); } catch (e) {}
          const d = dialog(`<h3 style="margin:0 0 10px">Join the WhatsApp group</h3>
            <p style="margin:0 0 8px">Your introduction has been copied. Once you’ve joined, <b>paste it in the group</b> so others know which club you’re from:</p>
            <div class="card" style="margin:0 0 12px;font-weight:600">${esc(intro)}</div>
            <a class="btn" href="${GROUP_URL}" target="_blank" rel="noopener" style="text-decoration:none" data-go>Open WhatsApp</a>
            <button class="btn alt" data-x>Cancel</button>`);
          d.querySelector('[data-x]').onclick = () => d.close();
          d.querySelector('[data-go]').onclick = () => setTimeout(() => d.close(), 300);
        },
      },
    };
  }

  // ---------- Backup ----------
  function backupScreen() {
    return {
      title: 'Backup / restore', sub: 'Keep a copy, or pass the club to another phone', back: '#home',
      body: `
        <div class="card"><div class="lbl">Save a backup</div>
          <p class="small">One file holds the club set-up, members and all competitions. Send it to yourself or to the other organiser by WhatsApp or email.</p>
          <button class="btn" data-act="backup">Save / share backup</button></div>
        <div class="card"><div class="lbl">Restore</div>
          <p class="small">Loads a backup file into this app. <b>The Bowls app's club set-up, members and competitions are replaced</b> by what is in the file. Nothing else on the phone is touched.</p>
          <input type="file" id="restore" accept=".json,application/json" style="display:none">
          <button class="btn alt" data-act="restore">Choose backup file</button></div>`,
      after() {
        $('#restore').onchange = e => {
          const f = e.target.files[0]; if (!f) return;
          const rd = new FileReader();
          rd.onload = () => {
            let data; try { data = JSON.parse(rd.result); } catch (err) { toast('That file is not a backup'); return; }
            if (!data || data.app !== 'bowls' || !data.state || !data.state.club) { toast('That file is not a Bowls backup'); return; }
            confirmBox(`Replace this app's club set-up, members and competitions with the backup of “${data.state.club.name}” (${fmtDate(data.saved)})? Nothing else on the phone is affected.`, 'Replace', () => {
              state = Object.assign(blank(), data.state); if (!state.ladder) state.ladder = E.newLadder(); save(); toast('Backup restored'); go('#home'); setTimeout(regCheck, 400);
            });
          };
          rd.readAsText(f);
        };
      },
      actions: {
        restore() { $('#restore').click(); },
        async backup() {
          const body = JSON.stringify({ app: 'bowls', version: VERSION, saved: Date.now(), state }, null, 1);
          const name = `bowls-backup-${new Date().toISOString().slice(0, 10)}.json`;
          const file = new File([body], name, { type: 'application/json' });
          try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Bowls backup' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
          const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
          toast('Backup saved to Downloads');
        },
      },
    };
  }

  // ---------- Registration ----------
  // The club's name is sent once (and again if it is renamed) to the app maker's own Google script,
  // which emails it and keeps a list. Nothing else is sent. Offline phones send it when next online.
  const REG_URL = '';
  function regRid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function regCheck() {
    if (!state.club || !state.club.name) return;
    state.reg = state.reg || { id: regRid() };
    const name = state.club.name;
    if (state.reg.club === name) { regSend(); return; }
    const prev = state.reg.club || '';
    state.reg.club = name; state.reg.pending = { club: name, previous: prev, date: new Date().toISOString() }; save();
    const d = dialog(`<h3 style="margin:0 0 10px">${prev ? 'Club name changed' : 'Welcome'}</h3>
      <p style="margin:0 0 14px">Your club name, <b>${esc(name)}</b>, will be added to the Bowls Competition Manager records for registration purposes only. Nothing else you enter leaves this phone.</p>
      <button class="btn" data-x>OK</button>`);
    d.querySelector('[data-x]').onclick = () => d.close();
    regSend();
  }
  let regBusy = false;
  function regSend() {
    const r = state.reg; if (!REG_URL || !r || !r.pending || regBusy || navigator.onLine === false) return;
    regBusy = true;
    fetch(REG_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ id: r.id, version: VERSION }, r.pending)) })
      .then(res => { if (res.ok || res.type === 'opaque' || res.type === 'opaqueredirect') { if (state.reg.pending && state.reg.pending.club === r.pending.club) { delete state.reg.pending; save(); } } })
      .catch(() => {}).finally(() => { regBusy = false; });
  }
  window.addEventListener('online', regSend);

  // ---------- Start ----------
  load(); render(); setTimeout(regCheck, 800);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
