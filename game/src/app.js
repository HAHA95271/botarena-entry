// BotArena UI: Arena (live duel), Replay, Leaderboard, Version comparison,
// Developer page (bot interface + duel-log JSON export/import).
// Every screen is driven by the real engine in engine.js — no mock data.
import { runDuel, runLeague, compareVersions, exportDuelLog, importDuelLog, START_CAPACITY } from './engine.js';
import { BOTS, botById } from './bots.js';

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const state = { tab: 'arena', a: 'taktik', b: 'sprint', seed: 42, step: 14, playing: false, timer: null,
  replaySeed: 42, replayA: 'taktik', replayB: 'marge', replayStep: 17,
  vx: 'taktik', vy: 'taktik-v2', log: null };
const q = new URLSearchParams(location.search);
if (q.get('shot')) { // screenshot poses: deterministic screen + step
  const s = q.get('shot');
  state.tab = { arena: 'arena', replay: 'replay', league: 'league', compare: 'compare' }[s] || 'arena';
  if (q.get('seed')) { state.seed = state.replaySeed = +q.get('seed'); }
}
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const botOptions = (sel) => BOTS.map(b => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${b.name}</option>`).join('');
const flat = (log) => [...log.halves[0].records, ...log.halves[1].records];
const seatNames = (log, half) => half === 1
  ? [botById(log.botX).name, botById(log.botY).name]
  : [botById(log.botY).name, botById(log.botX).name];

function seedBox(log) {
  return `<div class="seedbox">Seed <b>${log.seed}</b> &nbsp;·&nbsp; Duel-log hash <b>#${log.hash}</b> &nbsp;·&nbsp; ${esc(botById(log.botX).name)} vs ${esc(botById(log.botY).name)}</div>`;
}
function botPanel(seat, name, color, score, cap, bid, valid, isWinner) {
  return `<div class="bot ${seat}"><div class="nm" style="color:${color}">Seat ${seat} · ${esc(name)} ${isWinner ? '★' : ''}</div>
    <div class="mut">Bid</div><div class="big">${bid === null ? 'PASS' : bid}</div>
    <div class="mut">${bid === null ? 'no bid' : valid ? 'valid bid' : 'invalid bid'}</div>
    <div style="margin-top:10px">Score <b style="font-size:24px">${score}</b> · Capacity left <b>${cap}</b> / ${START_CAPACITY}</div>
    <div class="bar"><i style="width:${cap / START_CAPACITY * 100}%;background:${color}"></i></div></div>`;
}
function duelView(log, step, title) {
  const recs = flat(log); const r = recs[Math.min(step, recs.length - 1)];
  const [nameA, nameB] = seatNames(log, r.half);
  const colA = botById(r.half === 1 ? log.botX : log.botY).color;
  const colB = botById(r.half === 1 ? log.botY : log.botX).color;
  const rows = recs.map((x, i) => {
    const [na, nb] = seatNames(log, x.half);
    return `<tr class="${i === step ? 'cur' : ''}" data-step="${i}"><td>${x.half}.${x.index}</td>
      <td>${x.size} units</td><td>≤ ${x.ceiling}</td><td>cost ${x.cost}</td>
      <td>${esc(na)}: <b>${x.bidA ?? 'pass'}</b></td><td>${esc(nb)}: <b>${x.bidB ?? 'pass'}</b></td>
      <td>${x.winner ? `<span class="pill ${x.winner}">${esc(x.winner === 'A' ? na : nb)} +${x.earned}</span>` : '<span class="pill none">nobody</span>'}</td>
      <td class="mut">${esc(x.reason)}</td></tr>`;
  }).join('');
  return `<h1>${title}</h1><div style="margin:12px 0">${seedBox(log)}</div>
    <div class="order">Half ${r.half} of 2 (seats ${r.half === 1 ? 'as drawn' : 'swapped'}) · Order <b>${r.index} / 30</b> —
      needs <b>${r.size} capacity</b>, ceiling <b>${r.ceiling} pts</b>, cost <b>${r.cost} pts</b><br>
      <span class="mut">Why: ${esc(r.reason)}${r.winner ? ` · winner earns ${r.earned} pts` : ''}</span></div>
    <div class="vs">${botPanel('A', nameA, colA, r.scoreA, r.capA, r.bidA, r.validA, r.winner === 'A')}
      <div class="mid"><div style="font-size:34px">VS</div><div class="mut">running score</div>
      <div style="font-size:30px">${r.scoreA} : ${r.scoreB}</div>
      <div class="mut">duel total<br><b style="color:var(--ink)">${log.totalX} : ${log.totalY}</b><br>${log.winner === 'draw' ? 'draw' : esc(botById(log.winner).name) + ' wins'}</div></div>
      ${botPanel('B', nameB, colB, r.scoreB, r.capB, r.bidB, r.validB, r.winner === 'B')}</div>
    <div class="controls">
      <button class="btn" id="prev">◀ Step back</button>
      <button class="btn" id="play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
      <button class="btn" id="next">Step forward ▶</button>
      <input type="range" id="scrub" min="0" max="59" value="${step}">
      <span class="mut">order ${step + 1} / 60</span></div>
    <div class="card"><h2>Every order — click a row to jump</h2>
      <div style="max-height:380px;overflow:auto"><table><tr><th>#</th><th>Size</th><th>Ceiling</th><th>Cost</th><th>Seat A bid</th><th>Seat B bid</th><th>Winner</th><th>Why won / lost</th></tr>${rows}</table></div></div>`;
}
function wireDuel(getStep, setStep, rerender) {
  $('#prev').onclick = () => { setStep(Math.max(0, getStep() - 1)); rerender(); };
  $('#next').onclick = () => { setStep(Math.min(59, getStep() + 1)); rerender(); };
  $('#scrub').oninput = (e) => { setStep(+e.target.value); rerender(); };
  $('#play').onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) state.timer = setInterval(() => {
      if (getStep() >= 59) { state.playing = false; clearInterval(state.timer); }
      else setStep(getStep() + 1);
      rerender();
    }, 900);
    rerender();
  };
  app.querySelectorAll('tr[data-step]').forEach(tr => tr.onclick = () => { setStep(+tr.dataset.step); rerender(); });
}

function renderArena() {
  const log = runDuel(botById(state.a), botById(state.b), state.seed);
  state.log = log;
  app.innerHTML = `<div class="card"><div class="row">
      <div class="grow"><label>Bot A (Seat A first half)</label><select id="selA">${botOptions(state.a)}</select></div>
      <div class="grow"><label>Bot B</label><select id="selB">${botOptions(state.b)}</select></div>
      <div><label>Seed</label><input id="seed" type="number" value="${state.seed}" style="width:130px"></div>
      <button class="btn" id="go" style="background:var(--acc);color:#1a1400;font-weight:900">Run duel</button>
      <button class="btn" id="dice">🎲 Random seed</button></div>
    <p class="mut" style="margin:12px 0 0">${esc(botById(state.a).blurb)} · ${esc(botById(state.b).blurb)} Same seed + same bots = identical log, every time.</p></div>
    ${duelView(log, state.step, 'Arena — live duel')}`;
  $('#selA').onchange = e => { state.a = e.target.value; state.step = 0; renderArena(); };
  $('#selB').onchange = e => { state.b = e.target.value; state.step = 0; renderArena(); };
  $('#go').onclick = () => { state.seed = +$('#seed').value || 0; state.step = 0; renderArena(); };
  $('#dice').onclick = () => { state.seed = Math.floor(Math.random() * 100000); state.step = 0; renderArena(); };
  wireDuel(() => state.step, v => state.step = v, renderArena);
}
function renderReplay() {
  const log = runDuel(botById(state.replayA), botById(state.replayB), state.replaySeed);
  state.log = log;
  app.innerHTML = `<div class="card"><div class="row">
      <div class="grow"><label>Bot X</label><select id="rA">${botOptions(state.replayA)}</select></div>
      <div class="grow"><label>Bot Y</label><select id="rB">${botOptions(state.replayB)}</select></div>
      <div><label>Replay from seed</label><input id="rSeed" type="number" value="${state.replaySeed}" style="width:130px"></div>
      <button class="btn" id="rGo" style="background:var(--acc);color:#1a1400;font-weight:900">Open replay</button></div>
    <p class="mut" style="margin:12px 0 0">A finished duel is fully rebuilt from its seed. Step through all 60 orders and read why each was won or lost.</p></div>
    ${duelView(log, state.replayStep, 'Replay — move by move')}`;
  $('#rA').onchange = e => { state.replayA = e.target.value; renderReplay(); };
  $('#rB').onchange = e => { state.replayB = e.target.value; renderReplay(); };
  $('#rGo').onclick = () => { state.replaySeed = +$('#rSeed').value || 0; state.replayStep = 0; renderReplay(); };
  wireDuel(() => state.replayStep, v => state.replayStep = v, renderReplay);
}
function renderLeague() {
  const { rows, duels } = runLeague(BOTS);
  app.innerHTML = `<h1>Leaderboard — round-robin league</h1>
    <p class="mut">Every pair, seeds 11 / 42 / 97, each duel played in both seatings (${duels.length} duels). 3 pts per win, 1 per draw.</p>
    <div class="card"><table><tr><th>#</th><th>Bot</th><th>Style</th><th>W</th><th>D</th><th>L</th><th>Win %</th><th>League pts</th><th>Avg score</th></tr>
    ${rows.map((r, i) => `<tr><td>${i + 1}</td><td><b style="color:${botById(r.id).color};font-size:19px">${esc(r.name)}</b></td>
      <td class="mut">${esc(botById(r.id).blurb)}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td>
      <td>${Math.round((r.w / r.games) * 100)}%</td><td><b style="font-size:22px">${r.pts}</b></td><td>${r.avg}</td></tr>`).join('')}</table></div>
    <div class="card"><h2>Latest duel logs</h2><table><tr><th>Seed</th><th>Match</th><th>Total</th><th>Winner</th><th>Log hash</th></tr>
    ${duels.slice(-8).map(d => `<tr><td>${d.seed}</td><td>${esc(botById(d.botX).name)} vs ${esc(botById(d.botY).name)}</td>
      <td>${d.totalX} : ${d.totalY}</td><td>${d.winner === 'draw' ? 'draw' : esc(botById(d.winner).name)}</td><td>#${d.hash}</td></tr>`).join('')}</table></div>`;
}
function renderCompare() {
  const opps = BOTS.filter(b => b.id !== state.vx && b.id !== state.vy).slice(0, 3);
  const cmp = compareVersions(botById(state.vx), botById(state.vy), opps);
  app.innerHTML = `<h1>Version comparison</h1>
    <p class="mut">Two versions of your bot against the same three opponents on the same seeds (7 / 42 / 123). Identical tasks — only the bot changed.</p>
    <div class="card"><div class="row">
      <div class="grow"><label>Version X (old)</label><select id="vx">${botOptions(state.vx)}</select></div>
      <div class="grow"><label>Version Y (new)</label><select id="vy">${botOptions(state.vy)}</select></div>
      <div class="seedbox">Total diff (Y − X) <b class="${cmp.diffTotal >= 0 ? 'diff-pos' : 'diff-neg'}">${cmp.diffTotal >= 0 ? '+' : ''}${cmp.diffTotal}</b></div></div>
    <table style="margin-top:16px"><tr><th>Opponent</th><th>${esc(botById(state.vx).name)} score</th><th>${esc(botById(state.vy).name)} score</th><th>Difference</th></tr>
    ${cmp.perOpponent.map(p => `<tr><td><b>${esc(p.opponent)}</b></td><td>${p.xScore}</td><td>${p.yScore}</td>
      <td class="${p.diff >= 0 ? 'diff-pos' : 'diff-neg'}">${p.diff >= 0 ? '+' : ''}${p.diff}</td></tr>`).join('')}</table></div>
    <div class="card"><h2>Orders where the result changed (${cmp.changed.length})</h2>
    <div style="max-height:420px;overflow:auto"><table><tr><th>Opponent</th><th>Seed</th><th>Half.Order</th><th>Size / ceiling</th><th>With X</th><th>With Y</th></tr>
    ${cmp.changed.slice(0, 60).map(c => `<tr><td>${esc(c.opponent)}</td><td>${c.seed}</td><td>${c.half}.${c.order}</td>
      <td>${c.size} units / ≤${c.ceiling}</td><td>${esc(c.before)}</td><td><b>${esc(c.after)}</b></td></tr>`).join('')}</table></div></div>`;
  $('#vx').onchange = e => { state.vx = e.target.value; renderCompare(); };
  $('#vy').onchange = e => { state.vy = e.target.value; renderCompare(); };
}
function renderDev() {
  const log = state.log || runDuel(botById('taktik'), botById('sprint'), 42);
  app.innerHTML = `<h1>Developer page</h1><div class="grid2">
    <div class="card"><h2>Bot interface</h2>
      <p>A bot is a JavaScript function that receives the visible state and returns an integer bid, or <code>null</code> to pass.
      Valid: above cost (3 × size), at or below the ceiling, enough capacity left. Lowest valid bid wins; ties go to Seat A.</p>
      <pre>// game/src/bots.js — add yours to BOTS
{
  id: 'my-bot', name: 'My Bot', color: '#06d6a0',
  blurb: 'What it does, in one line.',
  bid(state) {
    // state: { seed, half, order:{index,size,ceiling,cost},
    //   ordersLeft, ownCapacity, ownScore, seat, history }
    const { order, ownCapacity } = state;
    if (ownCapacity < order.size) return null; // pass
    return order.cost + 2;                     // bid
  }
}</pre>
      <p class="mut">Determinism rule: derive any randomness from <code>state.seed</code> (see Zufall-fix), never <code>Math.random()</code>.</p></div>
    <div class="card"><h2>Duel log — JSON export / import</h2>
      <div style="margin-bottom:12px">${seedBox(log)}</div>
      <div class="controls"><button class="btn" id="exp">⬇ Export duel log JSON</button>
      <label class="btn" style="text-transform:none;letter-spacing:0;color:var(--ink)">⬆ Import log
        <input id="imp" type="file" accept=".json" hidden></label></div>
      <p id="impMsg" class="mut">Export carries seed, orders, both halves, every bid and the log hash. Import re-hashes and verifies.</p>
      <textarea id="logText" rows="12" style="width:100%">${esc(exportDuelLog(log).slice(0, 1600))}…</textarea></div></div>`;
  $('#exp').onclick = () => {
    const blob = new Blob([exportDuelLog(log)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `botarena-duel-seed${log.seed}-${log.hash}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  $('#imp').onchange = async (e) => {
    try {
      const { log: imported, hashOk } = importDuelLog(await e.target.files[0].text());
      state.log = imported;
      $('#impMsg').innerHTML = `Imported seed <b>${imported.seed}</b>, ${esc(botById(imported.botX).name)} vs ${esc(botById(imported.botY).name)},
        total ${imported.totalX}:${imported.totalY}, hash #${imported.hash} — ${hashOk ? '<b class="diff-pos">verified ✓</b>' : '<b class="diff-neg">HASH MISMATCH</b>'}`;
    } catch (err) { $('#impMsg').textContent = 'Import failed: ' + err.message; }
  };
}
const TABS = [['arena', '⚔ Arena'], ['replay', '⏪ Replay'], ['league', '🏆 Leaderboard'], ['compare', '⇄ Versions'], ['dev', '🛠 Developer']];
function render() {
  clearInterval(state.timer); state.playing = false;
  $('#tabs').innerHTML = TABS.map(([id, label]) =>
    `<button data-tab="${id}" class="${state.tab === id ? 'on' : ''}">${label}</button>`).join('');
  $('#tabs').querySelectorAll('button').forEach(b => b.onclick = () => { state.tab = b.dataset.tab; render(); });
  ({ arena: renderArena, replay: renderReplay, league: renderLeague, compare: renderCompare, dev: renderDev })[state.tab]();
}
render();
