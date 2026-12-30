/* =========================================================
   Kaizen — habit tracker, money & stats
   All data stays on this device (localStorage). Use Me → Backup.
   ========================================================= */
'use strict';

/* ---------- tiny helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = a => a.reduce((x, y) => x + y, 0);
const avg = a => a.length ? sum(a) / a.length : null;
const round1 = v => Math.round(v * 10) / 10;
const money = v => (v < -0.004 ? '-' : '') + '$' + Math.abs(Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.00$/, '');

/* ---------- dates (keys are local YYYY-MM-DD) ---------- */
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const keyOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
const dow = k => parseKey(k).getDay();
const diffDays = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
const todayKey = () => keyOf(new Date(Date.now() - (S.settings.rollover || 0) * 3600e3));
const weekStartOf = k => addDays(k, -((dow(k) - S.settings.weekStart + 7) % 7));
const fmtDate = (k, long) => { const d = parseKey(k); return (long ? DOW[d.getDay()] + ', ' : '') + MON[d.getMonth()] + ' ' + d.getDate(); };
const monthKey = k => k.slice(0, 7);
const fmtMin = m => { m = Math.max(0, m); const h = Math.floor(m / 60), mm = Math.floor(m % 60); return h ? `${h}h ${String(mm).padStart(2, '0')}m` : `${mm}m`; };

/* ---------- constants ---------- */
const TIERS = [
  { id: 'critical', name: 'Critical', cls: 'tier-crit', w: 3, xp: 30, desc: 'Must get done. Finish all of these = a Win.' },
  { id: 'important', name: 'Important', cls: 'tier-imp', w: 2, xp: 20, desc: 'Should get done.' },
  { id: 'nice', name: 'Nice-to-have', cls: 'tier-nice', w: 1, xp: 10, desc: 'If there is time.' },
  { id: 'extra', name: 'Extra', cls: 'tier-extra', w: 0, xp: 10, desc: 'Bonus points. Never counts against you.' }
];
const TIER = Object.fromEntries(TIERS.map(t => [t.id, t]));
const TYPES = [
  { id: 'check', name: 'Yes / No' }, { id: 'count', name: 'Count' }, { id: 'timer', name: 'Timed' },
  { id: 'scale', name: '1–10 Scale' }, { id: 'avoid', name: 'Avoid' }
];
const RANKS = [
  { lv: 1, name: 'Dormant' }, { lv: 2, name: 'Inconsistent' }, { lv: 4, name: 'Warming Up' }, { lv: 7, name: 'Consistent' },
  { lv: 11, name: 'Disciplined' }, { lv: 16, name: 'Determined' }, { lv: 22, name: 'Relentless' }, { lv: 29, name: 'Unbreakable' },
  { lv: 35, name: 'Batman', streak: 30 }
];
const THEMES = [
  { id: 'daylight', name: 'Light grey', c: '#dedede', nu: 1 }, { id: 'steel', name: 'Grey on black', c: '#2b2b2b', nu: 1 },
  { id: 'redcard', name: 'Red', c: '#d42420', nu: 1 }, { id: 'allred', name: 'All red', c: '#8f1511', nu: 1 },
  { id: 'mix', name: 'Color mix', c: '#ffd34d', nu: 1 },
  { id: 'midnight', name: 'Midnight', c: '#5b8cff' }, { id: 'terminal', name: 'Terminal', c: '#39e67a' },
  { id: 'gotham', name: 'Gotham', c: '#f5c518' }, { id: 'airforce', name: 'Air Force', c: '#9fb8e8' },
  { id: 'sunset', name: 'Sunset', c: '#ff7a59' }, { id: 'forest', name: 'Forest', c: '#3ecf8e' },
  { id: 'grape', name: 'Grape', c: '#a98bff' }
];
const MOODS = ['Rough', 'Meh', 'Okay', 'Good', 'Great'];
const ENERGY = ['Empty', 'Low', 'Okay', 'High', 'Full'];
const EMOJIS = '💻 🛡️ 📚 🧠 ⏰ 🌅 🥗 🍳 💪 🏋️ 🏃 🚶 🧘 🛏️ 🧹 🧼 🚿 💧 ☕ 🚭 💸 💰 📈 📝 🎯 🎸 📵 🌙 😴 🙏 🦷 🧴 🐕 🚗 🔧 🔥 ⭐ 🧪 ⚡ 📖 🗣️ 🎮 🥤 🍎 💊 ✅'.split(' ');
const PROMPTS = [
  { f: 'best', l: 'Best part of today' }, { f: 'wrong', l: 'What went wrong' },
  { f: 'grateful', l: 'Grateful for' }, { f: 'focus', l: "Tomorrow's focus" }
];
const QUOTES = [
  'Small things done daily beat big things done someday.', 'You don\'t rise to your goals. You fall to your habits.',
  'Do it tired. Do it bored. Just do it.', 'Discipline is remembering what you want.',
  'Energy and persistence conquer all things. — Benjamin Franklin', 'Well begun is half done. — Aristotle',
  'Little by little, one travels far. — Proverb', 'The days are long, but the reps add up.',
  'A win is a win. Stack them.', 'Motivation starts it. Routine finishes it.',
  'Be the person who does the thing.', 'Consistency is a superpower nobody brags about.',
  'You only have to win today.', 'Make it easy to start and hard to skip.',
  'One percent better, every day.', 'Momentum is built, not found.',
  'Your future self is watching. Give them something to thank you for.', 'Show up. Even at 50%. Especially at 50%.',
  'The streak is just a receipt for the work.', 'Hard choices, easy life. Easy choices, hard life.',
  'Do the Critical first. Everything else is a bonus.', 'Focus on the process. The results will follow.',
  'Comfort is the enemy of progress.', 'What you do every day matters more than what you do once in a while.',
  'Win the morning, win the day.', 'Don\'t break the chain.',
  'Feelings follow action.', 'Good days are built. Bad days are survived. Both count.',
  'Practice like it matters, because it does.', 'You are what you repeat.',
  'Start where you are. Use what you have. Do what you can.', 'Today\'s reps are tomorrow\'s confidence.',
  'Clean room, clear mind.', 'Earn the rest.', 'The plan is only as good as the next action.',
  'It does not matter how slowly you go as long as you do not stop. — attributed to Confucius',
  'Make the bed. Win the first battle.', 'No zero days.', 'Silence the excuses. Let the checkmarks talk.',
  'Every expert was once a beginner who kept going.'
];
const STORE = 'dailyCadence.v1';

/* ---------- state ---------- */
let S;
let VER = 0;
function defaults() {
  return {
    v: 1,
    startKey: null,
    settings: {
      name: '', theme: 'daylight', mode: 'dark', sound: true, fx3d: true, rollover: 4, weekStart: 1,
      workPct: 75, workDays: [], budget: 0, nudges: true, journal: false, split: { need: 50, extra: 30 }, shPresets: [{ s: '10:00', e: '16:00' }, { s: '16:00', e: '22:00' }], pin: null, pinSalt: null, lastBackup: null,
      caffeinePresets: [
        { label: 'Coffee', mg: 95 }, { label: 'Energy drink', mg: 200 }, { label: 'Pre-workout', mg: 250 },
        { label: 'Espresso shot', mg: 65 }, { label: 'Soda', mg: 35 }, { label: 'Tea', mg: 45 }
      ]
    },
    habits: [], days: {}, todos: [], goals: [], acc: [], income: [], savings: [], reviews: {}, timer: null, routine: null, shifts: {}
  };
}
function seed() {
  const t = keyOf(new Date(Date.now() - 4 * 3600e3));
  S.startKey = t;
  const mk = (name, emoji, tier, type, extra = {}) => ({ id: uid(), name, emoji, tier, type, target: 1, unit: '', schedule: { kind: 'daily', days: [], times: 3 }, created: t, ...extra });
  S.habits = [
    mk('Learn cyber', '🛡️', 'critical', 'timer', { target: 30, study: true }),
    mk('Wake up before 9', '⏰', 'critical', 'check'),
    mk('Spend no money', '💸', 'critical', 'avoid', { trackSpend: true }),
    mk('Eat good / hit macros', '🥗', 'important', 'check'),
    mk('Learn extra stuff', '🧠', 'important', 'timer', { target: 15, study: true }),
    mk('Clean room / bathroom / house', '🧹', 'nice', 'check')
  ];
  const g = { id: uid(), name: 'Pass Security+', deadline: '', notes: '', done: false, created: t };
  S.goals.push(g);
  S.habits[0].goalId = g.id;
}
/* First open after the redesign: switch to the new look once, and remember the old colors. */
function newLook() { const s = S.settings; if (s.look) return; s.oldTheme = s.theme || 'midnight'; s.theme = 'daylight'; s.look = 2; }
function load() {
  try { S = JSON.parse(localStorage.getItem(STORE)); } catch (e) { S = null; }
  if (!S || !S.settings) { S = defaults(); S.settings.look = 2; seed(); save(); }
  newLook();
  const d = defaults();
  S.settings = { ...d.settings, ...S.settings };
  for (const k of ['habits', 'todos', 'goals', 'acc', 'income', 'savings']) if (!Array.isArray(S[k])) S[k] = [];
  for (const k of ['days', 'reviews', 'shifts']) if (!S[k] || typeof S[k] !== 'object') S[k] = {};
  if (!S.startKey) S.startKey = todayKey();
  S.settings.simpleFrom ||= todayKey(); // earlier days keep the old Critical rule, so past streaks don't change
}
let saveTimer = null;
function save() {
  VER++;
  try { localStorage.setItem(STORE, JSON.stringify(S)); }
  catch (e) { toast('Could not save. Export a backup from Me → Backup.'); }
}
function saveSoon() { VER++; clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); }

/* ---------- day + habit logic ---------- */
const dayRec = k => (S.days[k] ||= { h: {} });
const hRec = (h, k) => S.days[k]?.h?.[h.id] || null;
function hSet(h, k, patch) { const d = dayRec(k); d.h ||= {}; d.h[h.id] = { ...(d.h[h.id] || {}), ...patch }; }
const existsOn = (h, k) => h.created <= k && (!h.archivedOn || k < h.archivedOn);
const jOn = () => !!S.settings.journal; // journal is optional; entries stay saved while it is off
const isWeekly = h => h.schedule?.kind === 'weekly';
function scheduledOn(h, k) {
  if (!existsOn(h, k)) return false;
  if (h.schedule?.kind === 'days') return (h.schedule.days || []).includes(dow(k));
  return true;
}
function timerMins(h, k) {
  let v = hRec(h, k)?.v || 0;
  if (S.timer && S.timer.hid === h.id && S.timer.k === k) v += (Date.now() - S.timer.start) / 60000;
  return v;
}
function isDone(h, k) {
  const r = hRec(h, k);
  switch (h.type) {
    case 'check': return !!r?.v;
    case 'count': return (r?.v || 0) >= (h.target || 1);
    case 'timer': return timerMins(h, k) >= (h.target || 1);
    case 'scale': return r?.v != null && r.v >= (h.target || 1);
    case 'avoid': return r?.v === true;
  }
  return false;
}
const isFailed = (h, k) => h.type === 'avoid' && hRec(h, k)?.v === false;
function weeklyCount(h, k) {
  const ws = weekStartOf(k); let c = 0;
  for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (existsOn(h, d) && isDone(h, d)) c++; }
  return c;
}
function isWorkDay(k) {
  const d = S.days[k];
  if (d && d.work != null) return d.work;
  if (S.shifts?.[k]) return S.shifts[k].length > 0;
  return S.settings.workDays.includes(dow(k));
}
function dayEval(k) {
  const all = S.habits.filter(h => scheduledOn(h, k));
  const hs = all.filter(h => !isWeekly(h));
  const by = { critical: [], important: [], nice: [], extra: [] };
  hs.forEach(h => by[h.tier].push(h));
  let tw = 0, dw = 0, total = 0, done = 0, extraDone = 0;
  hs.forEach(h => {
    const ok = isDone(h, k);
    if (h.tier === 'extra') { if (ok) extraDone++; return; }
    tw += TIER[h.tier].w; total++;
    if (ok) { dw += TIER[h.tier].w; done++; }
  });
  all.filter(isWeekly).forEach(h => { if (isDone(h, k)) extraDone++; });
  const critDone = by.critical.filter(h => isDone(h, k)).length;
  const impDone = by.important.filter(h => isDone(h, k)).length;
  const work = isWorkDay(k);
  const pct = total ? done / total : 0;
  const needed = Math.ceil(total * S.settings.workPct / 100 - 1e-9);
  const simple = k >= (S.settings.simpleFrom || '9999'), goal = work ? needed : total;
  let win = false;
  if (hs.length) {
    if (simple) win = total ? done >= goal : extraDone > 0;
    else if (work) win = total ? done >= needed : extraDone > 0;
    else if (by.critical.length) win = critDone === by.critical.length;
    else win = total ? done >= needed : extraDone > 0;
  }
  const score = Math.min(100, (simple ? Math.round(pct * 100) : tw ? Math.round(dw / tw * 100) : 0) + extraDone * 5);
  const double = simple ? total > 0 && done === total : (by.critical.length + by.important.length) > 0 && critDone === by.critical.length && impDone === by.important.length;
  const full = total > 0 && done === total;
  return { hs, by, critDone, impDone, total, done, pct, needed, goal, score, win, work, double, full, extraDone, has: hs.length > 0 };
}
function journalWritten(k) {
  const j = S.days[k]?.j; if (!j) return false;
  return Object.values(j).some(v => String(v || '').trim().length > 0);
}

/* ---------- history: streaks, tokens, XP ---------- */
let HIST = null;
function history() {
  const t = todayKey();
  if (HIST && HIST.ver === VER && HIST.t === t) return HIST;
  const days = []; let k = S.startKey;
  if (k > t) k = t;
  while (k <= t) { days.push(k); k = addDays(k, 1); }
  const xpDay = {}, streakDay = {};
  const ev = {}; days.forEach(d => ev[d] = dayEval(d));
  const status = {};
  let streak = 0, best = 0, winRun = 0, earned = 0, xp = 0, wins = 0;
  days.forEach((d, i) => {
    const e = ev[d]; let st;
    if (d === t) st = e.win ? 'win' : 'pending';
    else if (!e.has) st = 'none';
    else if (e.win) st = 'win';
    else if (S.days[d]?.repair === 'token') st = 'repaired';
    else {
      const nk = days[i + 1];
      if (nk && ev[nk].double && nk !== t) st = 'repaired';
      else if (nk && ev[nk].double && nk === t) st = 'repaired';
      else if (nk === t) st = 'atrisk';
      else st = 'miss';
    }
    status[d] = st;
    if (st === 'win') { streak++; winRun++; wins++; if (winRun % 7 === 0) earned++; }
    else if (st === 'repaired' || st === 'atrisk') { streak++; }
    else if (st === 'miss') { streak = 0; winRun = 0; }
    best = Math.max(best, streak); streakDay[d] = st === 'win' ? streak : 0;
    // XP
    const xp0 = xp;
    S.habits.forEach(h => { if (existsOn(h, d) && isDone(h, d)) xp += isWeekly(h) ? 15 : TIER[h.tier].xp; });
    if (st === 'win') xp += 50;
    if (e.full) xp += 25;
    if (journalWritten(d)) xp += 10;
    xpDay[d] = xp - xp0;
  });
  const spent = Object.values(S.days).filter(d => d.repair === 'token').length;
  xp += S.todos.filter(x => x.done).length * 5 + S.goals.filter(g => g.done).length * 100;
  HIST = { ver: VER, t, days, ev, status, streak, best, tokens: Math.max(0, earned - spent), earned, xp, wins, xpDay, streakDay };
  return HIST;
}
const dayStatus = k => history().status[k] || (k > todayKey() ? 'future' : 'none');
function habitStreak(h) {
  const t = todayKey();
  if (isWeekly(h)) {
    let ws = weekStartOf(t), s = 0;
    if (weeklyCount(h, t) >= h.schedule.times) s++;
    ws = addDays(ws, -7);
    while (ws >= weekStartOf(h.created)) { if (weeklyCount(h, ws) >= h.schedule.times) { s++; ws = addDays(ws, -7); } else break; }
    return { cur: s, best: s, unit: 'wk' };
  }
  let k = t, s = 0;
  if (!isDone(h, k)) k = addDays(k, -1);
  while (k >= h.created) {
    if (scheduledOn(h, k)) { if (isDone(h, k)) s++; else break; }
    k = addDays(k, -1);
  }
  let best = 0, run = 0; k = h.created;
  while (k <= t) {
    if (scheduledOn(h, k)) { if (isDone(h, k)) { run++; best = Math.max(best, run); } else if (k !== t) run = 0; }
    k = addDays(k, 1);
  }
  return { cur: s, best: Math.max(best, s), unit: 'd' };
}
function habitRate(h, n = 30) {
  const t = todayKey(); let sched = 0, done = 0;
  for (let i = 0; i < n; i++) {
    const k = addDays(t, -i);
    if (k < h.created) break;
    if (!scheduledOn(h, k)) continue;
    if (k === t && !isDone(h, k)) continue;
    sched++; if (isDone(h, k)) done++;
  }
  return sched ? Math.round(done / sched * 100) : null;
}

/* ---------- levels ---------- */
function xpForLevel(L) { let x = 0; for (let l = 1; l < L; l++) x += 100 + 40 * l; return x; }
function levelInfo() {
  const H = history(); let L = 1;
  while (H.xp >= xpForLevel(L + 1)) L++;
  const cur = xpForLevel(L), nxt = xpForLevel(L + 1);
  return { L, xp: H.xp, into: H.xp - cur, need: nxt - cur, rank: rankFor(L, H.streak) };
}
function rankFor(L, streak) {
  let r = RANKS[0];
  for (const x of RANKS) if (L >= x.lv && (!x.streak || streak >= x.streak)) r = x;
  return r.name;
}

/* ---------- sound (Web Audio, synthesized) ---------- */
let AC = null;
function ac() {
  if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, start, dur, vol, type = 'sine') {
  const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + start;
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
}
function bell(f, s, dur, vol) { tone(f, s, dur, vol); tone(f * 2.01, s, dur * 0.55, vol * 0.22); tone(f * 3.03, s, dur * 0.25, vol * 0.07); }
const SFX = {
  critical: () => { bell(1046.5, 0, 0.55, 0.12); bell(1567.98, 0.075, 0.65, 0.085); },
  important: () => bell(880, 0, 0.5, 0.11),
  nice: () => bell(1318.5, 0, 0.32, 0.075),
  extra: () => { bell(1760, 0, 0.25, 0.055); bell(2093, 0.06, 0.32, 0.05); },
  win: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(f, i * 0.09, 0.95, 0.09)),
  level: () => [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => bell(f, i * 0.075, 1.1, 0.08)),
  undo: () => tone(330, 0, 0.14, 0.05, 'triangle'),
  slip: () => { tone(294, 0, 0.18, 0.06, 'triangle'); tone(220, 0.1, 0.25, 0.06, 'triangle'); },
  tap: () => tone(1500, 0, 0.04, 0.03),
  todo: () => bell(1174.66, 0, 0.35, 0.085)
};
function sfx(n) { if (!S.settings.sound) return; try { SFX[n] && SFX[n](); } catch (e) { } }

/* ---------- visual fx (particles) ---------- */
const FX = { parts: [], running: false };
function fxCanvas() {
  const c = $('#fx'), dpr = window.devicePixelRatio || 1;
  if (c.width !== innerWidth * dpr) { c.width = innerWidth * dpr; c.height = innerHeight * dpr; }
  return c;
}
function cssVar(n) { return getComputedStyle(document.body).getPropertyValue(n).trim() || '#5b8cff'; }
function burst(x, y, color, n = 12) {
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.4, sp = 2 + Math.random() * 2.5;
    FX.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, r: 2 + Math.random() * 2, c: color, g: 0.05 });
  }
  runFx();
}
function confetti(n = 46) {
  const cols = [cssVar('--accent'), cssVar('--accent2'), cssVar('--good'), cssVar('--warn'), cssVar('--extra')];
  for (let i = 0; i < n; i++) {
    FX.parts.push({ x: innerWidth * (0.2 + Math.random() * 0.6), y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 9, vy: -4 - Math.random() * 6, life: 1.4, r: 3 + Math.random() * 3, c: cols[i % cols.length], g: 0.22, sq: true, rot: Math.random() * 6 });
  }
  runFx();
}
function runFx() {
  if (FX.running) return; FX.running = true;
  const c = fxCanvas(), ctx = c.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const step = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight);
    FX.parts = FX.parts.filter(p => p.life > 0);
    for (const p of FX.parts) {
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.98; p.life -= 0.025;
      ctx.globalAlpha = clamp(p.life, 0, 1); ctx.fillStyle = p.c;
      if (p.sq) { p.rot += 0.15; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    }
    if (FX.parts.length) requestAnimationFrame(step);
    else { ctx.clearRect(0, 0, innerWidth, innerHeight); FX.running = false; }
  };
  requestAnimationFrame(step);
}

/* ---------- toast & sheet ---------- */
let toastT = null;
function toast(msg, cls = '') {
  const t = $('#toast'); t.className = cls; t.textContent = msg;
  clearTimeout(toastT); toastT = setTimeout(() => t.className = 'hidden', 2600);
}
let SHEET = null;
function openSheet(html, ctx = {}) {
  SHEET = ctx;
  $('#sheet').innerHTML = '<div class="grab"></div>' + html;
  $('#sheet').classList.remove('hidden'); $('#sheet-backdrop').classList.remove('hidden');
  $('#sheet').scrollTop = 0;
}
function closeSheet() {
  SHEET = null;
  $('#sheet').classList.add('hidden'); $('#sheet-backdrop').classList.add('hidden'); TW.sel = null;
  render();
}
function refreshSheet() { if (SHEET && SHEET.re) { const st = $('#sheet').scrollTop; SHEET.re(); $('#sheet').scrollTop = st; } }

/* ---------- UI state ---------- */
const UI = { tab: 'today', date: null, statsTab: 'overview', planTab: 'todos', range: 30, barWeek: null, month: null, reviewWeek: null, showDoneTodos: false };
let JUST = null;

/* ---------- change tracking & celebration ---------- */
function snap(k) { return { win: dayEval(k).win, L: levelInfo().L, rank: levelInfo().rank }; }
function afterChange(before, k, opts = {}) {
  save();
  const e = dayEval(k), li = levelInfo();
  if (opts.sound) sfx(opts.sound);
  if (opts.el && opts.burst) { const r = opts.el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, opts.color || cssVar('--accent')); }
  if (!before.win && e.win) setTimeout(() => { sfx('win'); confetti(); toast(`${e.full ? 'All done' : 'Enough for today'}! ${history().streak} day${history().streak === 1 ? '' : 's'} in a row`, 'lvl'); }, 260);
  if (li.L > before.L) setTimeout(() => { sfx('level'); confetti(30); toast(`Level ${li.L}${li.rank !== before.rank ? ' — you are now ' + li.rank : ''}!`, 'lvl'); }, e.win && !before.win ? 1400 : 300);
  render(); refreshSheet();
}
const tierColor = h => cssVar({ critical: '--crit', important: '--imp', nice: '--nice', extra: '--extra' }[h.tier]);

/* ---------- habit actions ---------- */
const habitById = id => S.habits.find(h => h.id === id);
function setHabitVal(h, k, v, el) {
  if (k > todayKey()) return;
  const before = snap(k), wasDone = isDone(h, k);
  hSet(h, k, { v });
  const nowDone = isDone(h, k);
  JUST = nowDone && !wasDone ? h.id : null;
  afterChange(before, k, { sound: nowDone && !wasDone ? h.tier : (!nowDone && wasDone ? 'undo' : 'tap'), el, burst: nowDone && !wasDone, color: tierColor(h) });
}
function toggleTimer(h, k, el) {
  const before = snap(k);
  if (S.timer && S.timer.hid === h.id) {
    const mins = (Date.now() - S.timer.start) / 60000;
    const tk = S.timer.k; const hh = habitById(S.timer.hid);
    S.timer = null;
    if (hh) hSet(hh, tk, { v: (hRec(hh, tk)?.v || 0) + mins });
    sfx('tap'); afterChange(before, k, {});
  } else {
    if (S.timer) { const o = habitById(S.timer.hid); if (o) hSet(o, S.timer.k, { v: (hRec(o, S.timer.k)?.v || 0) + (Date.now() - S.timer.start) / 60000 }); }
    if (k !== todayKey()) { toast('Timers run on today. Tap the habit to enter minutes for past days.'); return; }
    S.timer = { hid: h.id, k, start: Date.now(), wasDone: isDone(h, k) };
    sfx('tap'); afterChange(before, k, {});
  }
}
function tickTimer() {
  if (!S.timer) return;
  const h = habitById(S.timer.hid); if (!h) { S.timer = null; return; }
  const el = document.querySelector(`[data-timer="${h.id}"]`);
  const m = timerMins(h, S.timer.k);
  if (el) el.textContent = `${fmtMin(m)} / ${fmtMin(h.target)}`;
  const bar = document.querySelector(`[data-tbar="${h.id}"]`);
  if (bar) bar.style.width = clamp(m / h.target * 100, 0, 100) + '%';
  if (!S.timer.wasDone && m >= h.target) {
    S.timer.wasDone = true; save();
    const before = { win: false, L: levelInfo().L, rank: levelInfo().rank };
    // recompute properly: we only know it just crossed target
    before.win = (() => { const v = S.timer; S.timer = null; const w = dayEval(v.k).win; S.timer = v; return w; })();
    JUST = h.id;
    afterChange(before, S.timer.k, { sound: h.tier, el, burst: true, color: tierColor(h) });
    toast(`${h.name}: target reached. Timer keeps running.`);
  }
}

/* ---------- money ---------- */
function daySpend(k) { return sum((S.days[k]?.spend || []).map(x => +x.amt || 0)); }
function monthSpend(mk) { return sum(Object.keys(S.days).filter(k => k.startsWith(mk)).map(daySpend)); }
const slipSpend = k => (S.days[k]?.spend || []).some(x => x.cat !== 'need');
function syncSpendHabits(k) {
  const has = slipSpend(k); // necessities never break the no-spend habit
  S.habits.filter(h => h.trackSpend && scheduledOn(h, k)).forEach(h => {
    const r = hRec(h, k);
    if (has) hSet(h, k, { v: false });
    else if (r && r.v === false) hSet(h, k, { v: null });
  });
}
function addSpend(k, amt, desc, cat) {
  const before = snap(k);
  const d = dayRec(k); d.spend ||= [];
  d.spend.push({ id: uid(), amt: Math.round(amt * 100) / 100, desc: desc || '', cat });
  syncSpendHabits(k); sfx(cat === 'need' ? 'tap' : 'slip');
  afterChange(before, k, {});
  const b = S.settings.budget;
  if (b > 0) { const m = monthSpend(monthKey(k)); if (m > b) toast(`Over your spending limit: ${money(m)} / ${money(b)}`); else if (m >= b * 0.8) toast(`Heads up: ${Math.round(m / b * 100)}% of your spending limit used`); }
}
function spendSheet(k) {
  openSheet(`<h2>Spent</h2>
    <label class="f" for="sp-amt">Amount</label><input id="sp-amt" class="amt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="$0">
    <label class="f" for="sp-desc">What for? (optional)</label><input id="sp-desc" placeholder="e.g. lunch, gas, game">
    <label class="f" for="sp-date">Day</label><input id="sp-date" type="date" value="${k}" max="${todayKey()}">
    <div class="sub mt">Tap one to save it</div>
    <div class="two"><button class="fatb dark" data-act="saveSpend" data-v="need">Necessity</button><button class="fatb" data-act="saveSpend" data-v="extra">Extra</button></div>
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button></div>`);
  setTimeout(() => $('#sp-amt')?.focus(), 250);
}

/* ---------- caffeine / study ---------- */
const dayCaf = k => sum((S.days[k]?.caf || []).map(x => +x.mg || 0));
function studyMinsAuto(k) { return sum(S.habits.filter(h => h.study && h.type === 'timer' && existsOn(h, k)).map(h => timerMins(h, k))); }
const studyHours = k => (studyMinsAuto(k) + (S.days[k]?.studyExtra || 0)) / 60;

/* =========================================================
   RENDER
   ========================================================= */
function applyTheme() {
  const s = S.settings;
  let light = s.mode === 'light';
  if (s.mode === 'auto') light = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches;
  const T = THEMES.find(x => x.id === s.theme) || THEMES[0];
  document.body.className = T.nu ? `nu t-${T.id}` : `t-${T.id}${light ? ' light' : ''}`;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = cssVar('--bg');
}
function render(keepScroll = true) {
  const y = window.scrollY;
  $('#view').innerHTML = (VIEWS[UI.tab] || VIEWS.today)();
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.tab));
  $('#tabs [data-tab=journal]').classList.toggle('hidden', !jOn());
  if (keepScroll) window.scrollTo(0, y);
  JUST = null;
  twDraw();
}
const VIEWS = {};

/* ---------- TODAY ---------- */
function ring(pct, label, sub) {
  const r = 36, c = 2 * Math.PI * r, off = c * (1 - clamp(pct, 0, 100) / 100);
  return `<div class="ring"><svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r="${r}" fill="none" stroke="var(--card2)" stroke-width="8"/>
    <circle cx="42" cy="42" r="${r}" fill="none" stroke="url(#rg)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" style="transition:stroke-dashoffset .5s"/>
    <defs><linearGradient id="rg"><stop offset="0" stop-color="var(--accent)"/><stop offset="1" stop-color="var(--accent2)"/></linearGradient></defs></svg>
    <div class="v">${label}<small>${sub}</small></div></div>`;
}
function hoursLeft() {
  const now = new Date(); const reset = new Date(now); reset.setHours(S.settings.rollover, 0, 0, 0);
  if (reset <= now) reset.setDate(reset.getDate() + 1);
  return (reset - now) / 3600e3;
}
const CK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13l5 5L20 6"/></svg>';
const fatBox = (on, attrs, label) => `<button class="fat ${on ? 'on' : ''}" ${attrs} role="checkbox" aria-checked="${!!on}" aria-label="${label}">${on ? CK : ''}</button>`;
function habitCard(h, k) {
  const r = hRec(h, k) || {}, done = isDone(h, k), run = S.timer && S.timer.hid === h.id && S.timer.k === k, meta = [];
  if (h.type === 'count') meta.push(`${r.v || 0} of ${h.target}${h.unit ? ' ' + esc(h.unit) : ''}`);
  if (h.type === 'timer') meta.push(`<span data-timer="${h.id}">${fmtMin(timerMins(h, k))} / ${fmtMin(h.target)}</span>`);
  if (h.type === 'scale' && r.v != null) meta.push(`${r.v} of 10`);
  if (isFailed(h, k)) meta.push('Slipped');
  if (isWeekly(h)) meta.push(`${weeklyCount(h, k)} of ${h.schedule.times} this week`);
  if (r.note) meta.push(esc(r.note.slice(0, 40)) + (r.note.length > 40 ? '…' : ''));
  return `<div class="ck ${done ? 'done' : ''}" ${k > todayKey() ? 'style="opacity:.5;pointer-events:none"' : ''}>${fatBox(done, `data-act="hCheck" data-h="${h.id}"`, esc(h.name))}
    <button class="ck-t" data-act="habitSheet" data-h="${h.id}"><span class="ck-n">${emo(h.emoji)} ${esc(h.name)}</span>${meta.length ? `<span class="sub">${meta.join(' · ')}</span>` : ''}</button>
    ${h.type === 'timer' && (!done || run) ? `<button class="timer-btn ${run ? 'run' : ''}" aria-label="${run ? 'Pause' : 'Start'} timer" data-act="timer" data-h="${h.id}">${run ? '❚❚' : '▶'}</button>` : ''}</div>`;
}
/* One tap on the box: finish it, or undo it */
function habitCheck(h, k, el) {
  const v = hRec(h, k)?.v, done = isDone(h, k);
  if (h.type === 'check') setHabitVal(h, k, !v, el);
  else if (h.type === 'count') setHabitVal(h, k, done ? h.target - 1 : (v || 0) + 1, el);
  else if (h.type === 'scale') habitSheet(h.id, k);
  else if (h.type === 'avoid') { if (h.trackSpend && !done && slipSpend(k)) { toast('You logged extra spending that day. Change it in Money.'); return; } setHabitVal(h, k, done ? null : true, el); }
  else {
    if (S.timer?.hid === h.id && S.timer.k === k) toggleTimer(h, k, el);
    const was = hRec(h, k)?.v || 0;
    if (done) setHabitVal(h, k, Math.min(hRec(h, k)?.pv ?? was, h.target - 1), el);
    else { hSet(h, k, { pv: was }); setHabitVal(h, k, Math.max(was, h.target), el); }
  }
}
function weekStrip(k) {
  const ws = weekStartOf(k), t = todayKey();
  return `<div class="wk7">${[...Array(7)].map((_, i) => { const d = addDays(ws, i), st = dayStatus(d), ok = st === 'win' || st === 'repaired';
    return `<button class="${ok ? 'ok' : st === 'miss' ? 'no' : ''} ${d === k ? 'sel' : ''}" ${d > t ? 'disabled' : ''} data-act="pickDay" data-k="${d}" aria-label="${fmtDate(d, true)}${ok ? ', done' : st === 'miss' ? ', missed' : ''}"><i>${ok ? CK : ''}</i>${DOW[dow(d)][0]}</button>`; }).join('')}</div>`;
}
function nudges(k) {
  const out = [], t = todayKey(), H = history();
  if (k !== t || !S.settings.nudges) return '';
  const y = addDays(t, -1), fy = jOn() && S.days[y]?.j?.focus;
  if (fy && fy.trim()) out.push(`<div class="banner"><b>Today's focus</b> (from yesterday): ${esc(fy)}</div>`);
  if (H.status[y] === 'atrisk') out.push(`<div class="banner warn"><b>Yesterday got missed.</b> Finish everything today and your streak survives.</div>`);
  const e = dayEval(t), hl = hoursLeft();
  if (!e.win && e.has && hl < 5) out.push(`<div class="banner bad">${fmtMin(hl * 60)} until the day resets — ${Math.max(0, e.goal - e.done)} to go.</div>`);
  const b = S.settings.budget;
  if (b > 0) { const m = monthSpend(monthKey(t)); if (m >= b * 0.8) out.push(`<div class="banner ${m > b ? 'bad' : 'warn'}">${m > b ? 'Over' : 'Close to'} your monthly budget: ${money(m)} of ${money(b)}.</div>`); }
  const dw = dow(t);
  if ((dw === 0 || dw === 1) && !S.reviews[dw === 0 ? weekStartOf(t) : addDays(weekStartOf(t), -7)]?.done && H.days.length > 3)
    out.push(`<div class="banner">Your weekly review is ready. <button class="btn sm" data-act="openReview">Open</button></div>`);
  const last = S.settings.lastBackup;
  if (H.days.length >= 7 && (!last || diffDays(last.slice(0, 10), t) >= 14)) out.push(`<div class="banner">It's been a while since your last backup. <button class="btn sm" data-act="export">Back up now</button></div>`);
  const due = S.todos.filter(x => !x.done && x.due && x.due <= t).length;
  if (due) out.push(`<div class="banner">${due} to-do${due > 1 ? 's' : ''} due. <button class="btn sm" data-act="planTodos">View</button></div>`);
  return out.join('');
}
const ds2 = (H, k) => ({ repaired: ' · repaired', miss: ' · missed', win: ' · win' }[H.status[k]] || '');
VIEWS.today = () => {
  const t = todayKey(), k = UI.date || t, e = dayEval(k), H = history(), n = H.streak;
  const list = S.habits.filter(h => scheduledOn(h, k)), main = list.filter(h => h.tier !== 'extra' && !isWeekly(h)), more = list.filter(h => !main.includes(h));
  const left = Math.max(0, e.goal - e.done);
  return `<div class="row between mb"><div><h1>Habits</h1>${k === t ? '' : `<div class="sub">${fmtDate(k, true)}</div>`}</div>${k === t ? '' : `<button class="btn ghost sm" data-act="pickDay" data-k="${t}">Today</button>`}</div>${lookBanner()}
    <section class="hc"><div class="st"><div><div class="st-n">${n} day${n === 1 ? '' : 's'}</div>in a row</div><div class="st-r"><div class="st-n">${e.done} of ${e.total}</div>${k === t ? 'today' : 'that day'}</div></div>${weekStrip(k)}
      <p class="st-p">${!e.total ? 'Add a habit to start a streak.' : e.win ? (k === t ? 'Today counts.' : 'This day counts.') : k === t ? `${left} more ${left === 1 ? 'makes' : 'make'} today count.${e.work ? ` Work day, so ${e.goal} is enough.` : ''}` : 'This day was missed.'}</p></section>
    <div class="mt">${nudges(k)}</div>
    ${main.map(h => habitCard(h, k)).join('')}${more.length ? `<h2>Bonus</h2>${more.map(h => habitCard(h, k)).join('')}` : ''}
    <div class="two mt"><button class="btn ghost" data-act="editHabit">＋ Add habit</button><button class="btn ghost" data-act="work" data-k="${k}">${e.work ? 'Work day: on' : 'Work day: off'}</button></div>`;
};

/* ---------- habit detail sheet ---------- */
function habitSheet(hid, k) {
  const h = habitById(hid); if (!h) return;
  const re = () => {
    const r = hRec(h, k) || {}, st = habitStreak(h), rate = habitRate(h);
    let valUI = '';
    if (h.type === 'scale') valUI = `<label class="f">Rating (counts as done at ${h.target}+)</label><div class="scale-grid">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button class="${r.v === n ? 'on' : ''}" data-act="setScale" data-h="${h.id}" data-k="${k}" data-v="${n}">${n}</button>`).join('')}</div>${r.v != null ? `<button class="btn ghost sm mt" data-act="setScale" data-h="${h.id}" data-k="${k}" data-v="">Clear</button>` : ''}`;
    if (h.type === 'count') valUI = `<label class="f">Count (${h.target} = done)</label><input type="number" inputmode="numeric" data-bind="hval" data-h="${h.id}" data-k="${k}" value="${r.v || 0}">`;
    if (h.type === 'timer') valUI = `<label class="f">Minutes logged (${h.target} = done)</label><div class="row"><input type="number" inputmode="decimal" data-bind="hval" data-h="${h.id}" data-k="${k}" value="${round1(r.v || 0)}"><button class="btn ghost sm" data-act="addMin" data-h="${h.id}" data-k="${k}" data-v="5">+5</button><button class="btn ghost sm" data-act="addMin" data-h="${h.id}" data-k="${k}" data-v="15">+15</button></div>`;
    if (h.type === 'check') valUI = `<button class="btn ${isDone(h, k) ? 'ghost' : ''} block mt" data-act="toggle" data-h="${h.id}" data-k="${k}">${isDone(h, k) ? 'Mark not done' : 'Mark done ✓'}</button>`;
    if (h.type === 'avoid') valUI = `<div class="row mt"><button class="btn ${r.v === true ? '' : 'ghost'} grow" data-act="avoidOk" data-h="${h.id}" data-k="${k}">✓ Held strong</button><button class="btn ${r.v === false ? 'danger' : 'ghost'} grow" data-act="avoidNo" data-h="${h.id}" data-k="${k}">✗ Slipped</button></div>`;
    const goal = S.goals.find(g => g.id === h.goalId);
    $('#sheet').innerHTML = `<div class="grab"></div><div class="row between"><h2>${emo(h.emoji)} ${esc(h.name)}</h2></div>
      <div class="sub">${fmtDate(k, true)} · ${TYPES.find(x => x.id === h.type).name}${goal ? ' · ' + esc(goal.name) : ''}</div>
      <div class="kpis mt"><div class="kpi"><div class="k">${st.cur}</div><div class="l">Streak${st.unit === 'wk' ? ' (wk)' : ''}</div></div><div class="kpi"><div class="k">${st.best}</div><div class="l">Best</div></div><div class="kpi"><div class="k">${rate == null ? '—' : rate + '%'}</div><div class="l">30-day</div></div></div>
      ${valUI}
      <label class="f">Note for this day</label><textarea data-bind="hnote" data-h="${h.id}" data-k="${k}" placeholder="e.g. hit a PR, finished chapter 3…">${esc(r.note || '')}</textarea>
      <div class="sheet-actions"><button class="btn ghost" data-act="editHabit" data-h="${h.id}">Edit habit</button><button class="btn" data-act="closeSheet">Done</button></div>`;
  };
  openSheet('', { re }); re();
}

/* ---------- habit editor ---------- */
function editHabit(hid) {
  const src = hid ? habitById(hid) : null;
  const h = src ? JSON.parse(JSON.stringify(src)) : { id: uid(), name: '', emoji: '✅', tier: 'important', type: 'check', target: 1, unit: '', schedule: { kind: 'daily', days: [1, 3, 5], times: 3 }, created: todayKey() };
  h.schedule ||= { kind: 'daily', days: [], times: 3 };
  const re = () => {
    const tgt = h.type === 'count' ? `<label class="f">Daily target</label><div class="row"><input type="number" inputmode="numeric" data-ed="target" value="${h.target}"><input data-ed="unit" placeholder="unit (glasses, pages…)" value="${esc(h.unit || '')}"></div>`
      : h.type === 'timer' ? `<label class="f">Target minutes</label><input type="number" inputmode="numeric" data-ed="target" value="${h.target}"><div class="set-row"><div><div class="sl">Counts as study time</div><div class="ss">Adds to your daily study hours automatically</div></div><button class="toggle ${h.study ? 'on' : ''}" data-act="edToggle" data-f="study"></button></div>`
        : h.type === 'scale' ? `<label class="f">Counts as done when rated at least</label><input type="number" inputmode="numeric" min="1" max="10" data-ed="target" value="${h.target}">`
          : h.type === 'avoid' ? `<div class="sub mt">Tap ✓ when you held strong, ✗ if you slipped.</div><div class="set-row"><div><div class="sl">Track spending</div><div class="ss">Slipping asks how much you spent and adds it to your monthly money tracker</div></div><button class="toggle ${h.trackSpend ? 'on' : ''}" data-act="edToggle" data-f="trackSpend"></button></div>` : '';
    const sch = h.schedule;
    $('#sheet').innerHTML = `<div class="grab"></div><h2>${src ? 'Edit habit' : 'New habit'}</h2>
      <label class="f">Name</label><input data-ed="name" value="${esc(h.name)}" placeholder="e.g. Read 10 pages">
      <label class="f ico">Icon</label><div class="emoji-grid">${EMOJIS.map(e => `<button class="${h.emoji === e ? 'on' : ''}" data-act="edSet" data-f="emoji" data-v="${e}">${e}</button>`).join('')}</div>
      <div class="set-row"><div><div class="sl">Counts toward my streak</div><div class="ss">Off makes it a bonus habit</div></div><button class="toggle ${h.tier === 'extra' ? '' : 'on'}" data-act="edBonus" aria-label="Counts toward my streak"></button></div>
      <label class="f">Type</label><div class="seg">${TYPES.map(T => `<button class="${h.type === T.id ? 'on' : ''}" data-act="edSet" data-f="type" data-v="${T.id}">${T.name}</button>`).join('')}</div>
      ${tgt}
      <label class="f">Schedule</label><div class="seg"><button class="${sch.kind === 'daily' ? 'on' : ''}" data-act="edSch" data-v="daily">Every day</button><button class="${sch.kind === 'days' ? 'on' : ''}" data-act="edSch" data-v="days">Specific days</button><button class="${sch.kind === 'weekly' ? 'on' : ''}" data-act="edSch" data-v="weekly">X per week</button></div>
      ${sch.kind === 'days' ? `<div class="daypick mt">${orderedDows().map(d => `<button class="${sch.days.includes(d) ? 'on' : ''}" data-act="edDay" data-v="${d}">${DOW[d][0]}${DOW[d][1]}</button>`).join('')}</div>` : ''}
      ${sch.kind === 'weekly' ? `<div class="row mt"><div class="stepper"><button data-act="edTimes" data-v="-1">−</button><span class="val">${sch.times}× / week</span><button data-act="edTimes" data-v="1">+</button></div></div><div class="sub" style="margin-top:6px">Shows every day; doesn't affect your daily streak.</div>` : ''}
      <label class="f">Linked goal (optional)</label><select data-ed="goalId"><option value="">None</option>${S.goals.filter(g => !g.done).map(g => `<option value="${g.id}" ${h.goalId === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
      <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn" data-act="edSave">Save</button></div>
      ${src ? `<div class="sheet-actions"><button class="btn ghost" data-act="edArchive">Archive</button><button class="btn danger" data-act="edDelete">Delete</button></div><div class="sub mt">Archive hides it but keeps its history. Delete removes it everywhere.</div>` : ''}`;
  };
  openSheet('', { re, h, src }); re();
}
function orderedDows() { const ws = S.settings.weekStart; return [0, 1, 2, 3, 4, 5, 6].map(i => (i + ws) % 7); }

/* ---------- JOURNAL ---------- */
function faces(field, set, k, val) {
  return `<div class="faces">${set.map((f, i) => `<button class="${val === i + 1 ? 'on' : ''}" data-act="jPick" data-f="${field}" data-k="${k}" data-v="${i + 1}">${f}</button>`).join('')}</div>`;
}
VIEWS.journal = () => {
  const t = todayKey(), k = UI.date || t, d = S.days[k] || {}, j = d.j || {};
  const caf = d.caf || [], spend = d.spend || [];
  const auto = studyMinsAuto(k);
  const hnotes = S.habits.map(h => ({ h, n: hRec(h, k)?.note })).filter(x => x.n);
  return `<div class="top"><div><h1>Journal</h1><div class="sub">${fmtDate(k, true)}</div></div>
    <div class="row"><button class="icon-btn" aria-label="Day before" data-act="jDay" data-d="-1">‹</button><button class="icon-btn" aria-label="Day after" data-act="jDay" data-d="1" ${k >= t ? 'disabled style="opacity:.3"' : ''}>›</button></div></div>
    ${heroCard(PROMPTS[0].l, k === t ? 'Today' : '', null, `<textarea class="hc-w" rows="2" data-bind="j" data-f="best" data-k="${k}" aria-label="${PROMPTS[0].l}" placeholder="Write it here">${esc(j.best || '')}</textarea>`)}
    <div class="row mt mb wrap"><button class="chip" data-act="search">Search notes</button><button class="chip" data-act="onThisDay">On this day</button>${k !== t ? `<button class="chip" data-act="pickDay" data-k="${t}" data-stay="1">Today</button>` : ''}</div>
    <div class="card"><h3>Mood</h3>${faces('mood', MOODS, k, d.mood)}<h3 class="mt">Energy</h3>${faces('energy', ENERGY, k, d.energy)}</div>
    <div class="card">
      <div class="metric"><div><div class="ml">Sleep last night</div><div class="ms">hours</div></div><div class="stepper"><button data-act="jStep" data-f="sleep" data-k="${k}" data-v="-0.5">−</button><span class="val">${d.sleep ?? '—'}</span><button data-act="jStep" data-f="sleep" data-k="${k}" data-v="0.5">+</button></div></div>
      <div class="metric"><div><div class="ml">Work day</div><div class="ms">${isWorkDay(k) ? S.settings.workPct + '% rule active' : 'Every habit counts'}</div></div><button class="toggle ${isWorkDay(k) ? 'on' : ''}" data-act="work" data-k="${k}"></button></div>
      ${isWorkDay(k) ? `<div class="metric"><div><div class="ml">Work hours</div></div><div class="stepper"><button data-act="jStep" data-f="workHours" data-k="${k}" data-v="-0.5">−</button><span class="val">${d.workHours ?? '—'}</span><button data-act="jStep" data-f="workHours" data-k="${k}" data-v="0.5">+</button></div></div>` : ''}
      <div class="metric"><div><div class="ml">Study</div><div class="ms">${fmtMin(auto)} from timers${d.studyExtra ? ' + ' + fmtMin(d.studyExtra) + ' extra' : ''}</div></div><div class="stepper"><button data-act="jStep" data-f="studyExtra" data-k="${k}" data-v="-15">−</button><span class="val">${round1(studyHours(k))}h</span><button data-act="jStep" data-f="studyExtra" data-k="${k}" data-v="15">+</button></div></div>
    </div>
    <div class="card"><div class="row between"><h3>Caffeine</h3><b>${dayCaf(k)} mg</b></div>
      <div class="row wrap" style="gap:6px">${S.settings.caffeinePresets.map((p, i) => `<button class="chip" data-act="addCaf" data-k="${k}" data-i="${i}">${esc(p.label)} · ${p.mg}</button>`).join('')}<button class="chip" data-act="customCaf" data-k="${k}">＋ Custom</button></div>
      ${caf.length ? `<div class="mt">${caf.map(c => `<div class="list-item"><span class="grow">${esc(c.label)}</span><span>${c.mg} mg</span><button class="x" data-act="rmCaf" data-k="${k}" data-id="${c.id}">✕</button></div>`).join('')}</div>` : ''}
    </div>
    <div class="card"><div class="row between"><h3>Money spent</h3><b>${money(daySpend(k))}</b></div>
      ${spend.map(s => `<div class="list-item"><span class="grow">${esc(s.desc || 'Purchase')}</span><span>${money(s.amt)}</span><button class="x" data-act="rmSpend" data-k="${k}" data-id="${s.id}">✕</button></div>`).join('') || '<div class="sub">No spending logged. </div>'}
      <button class="btn ghost sm mt" data-act="spendSheet" data-k="${k}">＋ Log spending</button></div>
    <div class="card">${PROMPTS.slice(1).map(p => `<div class="prompt-lbl">${p.l}</div><textarea rows="2" data-bind="j" data-f="${p.f}" data-k="${k}" placeholder="…">${esc(j[p.f] || '')}</textarea>`).join('')}</div>
    <div class="card"><h3>Notes</h3><textarea rows="7" data-bind="j" data-f="free" data-k="${k}" placeholder="Anything on your mind about today…">${esc(j.free || '')}</textarea></div>
    ${hnotes.length ? `<div class="card"><h3>Habit notes</h3>${hnotes.map(x => `<div class="list-item"><span>${emo(x.h.emoji)}</span><span class="grow"><b>${esc(x.h.name)}:</b> ${esc(x.n)}</span></div>`).join('')}</div>` : ''}`;
};
function searchSheet(q = '') {
  const re = () => {
    const qq = ($('#srch')?.value ?? q).trim().toLowerCase();
    let hits = [];
    if (qq.length >= 2) {
      for (const k of Object.keys(S.days).sort().reverse()) {
        const d = S.days[k], texts = [];
        PROMPTS.concat([{ f: 'free', l: 'Notes' }]).forEach(p => { const v = d.j?.[p.f]; if (v) texts.push([p.l, v]); });
        Object.entries(d.h || {}).forEach(([id, r]) => { if (r.note) texts.push([habitById(id)?.name || 'Habit', r.note]); });
        (d.spend || []).forEach(s => s.desc && texts.push(['Spent ' + money(s.amt), s.desc]));
        for (const [l, v] of texts) {
          const i = v.toLowerCase().indexOf(qq); if (i < 0) continue;
          const s = Math.max(0, i - 40), snip = (s ? '…' : '') + v.slice(s, i + qq.length + 60);
          const hl = esc(snip).replace(new RegExp(qq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), m => `<mark>${m}</mark>`);
          hits.push(`<div class="search-hit" data-act="goJournal" data-k="${k}"><div class="sub">${fmtDate(k, true)} ${parseKey(k).getFullYear()} · ${esc(l)}</div>${hl}</div>`);
        }
        if (hits.length > 80) break;
      }
    }
    $('#srch-res').innerHTML = qq.length < 2 ? '<div class="empty">Type at least 2 letters.</div>' : hits.join('') || '<div class="empty">No matches.</div>';
  };
  openSheet(`<h2>Search notes</h2><input id="srch" placeholder="Search journals, habit notes, spending…" value="${esc(q)}" data-bind="search"><div id="srch-res" class="mt"></div><div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Close</button></div>`, { search: re });
  re(); setTimeout(() => $('#srch')?.focus(), 250);
}
function onThisDaySheet() {
  const t = todayKey();
  const back = [[7, '1 week ago'], [30, '1 month ago'], [91, '3 months ago'], [182, '6 months ago'], [365, '1 year ago'], [730, '2 years ago']];
  const items = back.map(([n, l]) => {
    const k = addDays(t, -n), d = S.days[k]; if (!d) return '';
    const j = d.j || {}, e = dayEval(k);
    const bits = [];
    if (d.mood) bits.push('Mood ' + MOODS[d.mood - 1]);
    if (e.has) bits.push(`Score ${e.score}%${e.win ? ' ' : ''}`);
    const text = [j.best && `<b>Best:</b> ${esc(j.best)}`, j.free && esc(j.free.slice(0, 200))].filter(Boolean).join('<br>');
    return `<div class="card" data-act="goJournal" data-k="${k}"><div class="row between"><b>${l}</b><span class="sub">${fmtDate(k, true)}</span></div><div class="sub">${bits.join(' · ')}</div>${text ? `<div class="mt" style="font-size:14px">${text}</div>` : ''}</div>`;
  }).join('');
  openSheet(`<h2>On this day</h2>${items || '<div class="empty">Nothing yet — check back as your history grows.</div>'}<div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Close</button></div>`);
}

/* ---------- STATS ---------- */
function lineChart(series, labels, o = {}) {
  const W = 600, Hh = 190, pl = 52, pr = 12, pt = 12, pb = 30;
  const vals = series.flatMap(s => s.vals.filter(v => v != null));
  if (!vals.length) return '<div class="empty">No data in this range yet.</div>';
  let min = o.min ?? Math.min(...vals), max = o.max ?? Math.max(...vals);
  if (min === max) { max += 1; min = Math.max(0, min - 1); }
  const n = labels.length, x = i => pl + (n <= 1 ? 0 : i * (W - pl - pr) / (n - 1)), y = v => pt + (1 - (v - min) / (max - min)) * (Hh - pt - pb);
  let g = '';
  for (let i = 0; i <= 3; i++) { const v = min + (max - min) * i / 3, yy = y(v); g += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" stroke="var(--line)" stroke-width="1"/><text x="${pl - 7}" y="${yy + 5}" text-anchor="end">${o.fmt ? o.fmt(v) : round1(v)}</text>`; }
  [0, Math.floor((n - 1) / 2), n - 1].forEach(i => { if (labels[i]) g += `<text x="${x(i)}" y="${Hh - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${labels[i]}</text>`; });
  for (const s of series) {
    let d = '', pen = false, dots = '';
    s.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; if (n <= 45) dots += `<circle cx="${x(i)}" cy="${y(v)}" r="3.2" fill="${s.color}"/>`; });
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
  }
  const leg = series.length > 1 ? `<div class="legend">${series.map(s => `<span style="background:${s.color}"></span>${s.name}&nbsp;&nbsp;`).join('')}</div>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${Hh}" style="height:auto">${g}</svg>${leg}`;
}
function barChart(vals, labels, o = {}) {
  const max = Math.max(o.max || 0, ...vals.map(v => v || 0), 1);
  return `<div class="bars">${vals.map((v, i) => `<div class="b"><em>${v ? (o.fmt ? o.fmt(v) : v) : ''}</em><i class="${o.wins && o.wins[i] ? 'win' : ''}" style="height:${(v || 0) / max * 100}%"></i><span>${labels[i]}</span></div>`).join('')}</div>`;
}
function rangeKeys(n) { const t = todayKey(), out = []; for (let i = n - 1; i >= 0; i--) { const k = addDays(t, -i); if (k >= S.startKey) out.push(k); } return out; }
VIEWS.stats = () => {
  const extra = ['trends', 'connections'].includes(UI.statsTab), tabs = extra ? [['trends', 'Trends'], ['connections', 'Connections']] : [['overview', 'Streaks'], ['income', 'Income'], ['review', 'Weekly review']];
  const seg = `${extra ? '<button class="btn ghost sm mb" data-act="statsTab" data-v="overview">‹ Back</button>' : ''}<div class="seg mb">${tabs.map(([id, l]) => `<button class="${UI.statsTab === id ? 'on' : ''}" data-act="statsTab" data-v="${id}">${l}</button>`).join('')}</div>`;
  const H = history(), n = H.days.filter(k => H.ev[k].has).length;
  if (UI.statsTab === 'income') return `<h1>Stats</h1><div class="mt"></div>${STATS.income(seg)}`;
  return `<h1>Stats</h1><div class="mt"></div>${heroCard('Days won', `${n ? Math.round(H.wins / n * 100) : 0}%`, `${H.wins} of ${n}`, heroBar(n ? H.wins / n * 100 : 0))}<div class="mt"></div>${seg}${STATS[UI.statsTab]()}`;
};
const STATS = {};
STATS.overview = () => {
  const H = history(), li = levelInfo(), t = todayKey();
  const past = H.days.filter(k => k !== t && H.ev[k].has);
  const avgScore = past.length ? Math.round(avg(past.map(k => H.ev[k].score))) : 0;
  // heatmap: 26 weeks
  const startW = addDays(weekStartOf(t), -7 * 25);
  let cells = '';
  for (let i = 0; i < 26 * 7; i++) {
    const k = addDays(startW, i);
    if (k > t) { cells += '<div class="fut"></div>'; continue; }
    const e = k >= S.startKey ? dayEval(k) : null;
    const s = e && e.has ? e.score : -1;
    const lv = s < 0 ? '' : s === 0 ? '' : s < 40 ? 'lv1' : s < 70 ? 'lv2' : s < 100 ? 'lv3' : 'lv4';
    const st = H.status[k];
    cells += `<div class="${lv} ${st === 'win' ? 'wn' : ''}" data-act="goDay" data-k="${k}" title="${k}"></div>`;
  }
  UI.barWeek ||= weekStartOf(t);
  const bw = UI.barWeek, bk = [...Array(7)].map((_, i) => addDays(bw, i));
  const bv = bk.map(k => k <= t && k >= S.startKey && dayEval(k).has ? dayEval(k).score : 0);
  const bwins = bk.map(k => H.status[k] === 'win');
  const habits = S.habits.filter(h => !h.archivedOn);
  return `<div class="kpis"><div class="kpi"><div class="k">${H.streak}</div><div class="l">Win streak</div></div><div class="kpi"><div class="k">${H.best}</div><div class="l">Best streak</div></div><div class="kpi"><div class="k">${H.wins}</div><div class="l">Total wins</div></div>
      <div class="kpi"><div class="k">${avgScore}%</div><div class="l">Avg score</div></div><div class="kpi"><div class="k">${past.filter(k => H.ev[k].full).length}</div><div class="l">Perfect days</div></div><div class="kpi"><div class="k">${past.length ? Math.round(past.filter(k => H.status[k] === 'win').length / past.length * 100) : 0}%</div><div class="l">Win rate</div></div></div>
    <div class="card"><h3>Last 6 months</h3><div class="heat">${cells}</div>
      <div class="legend">Less <span style="background:var(--card2)"></span><span class="lv1" style="background:color-mix(in srgb,var(--accent) 25%,var(--card2))"></span><span style="background:color-mix(in srgb,var(--accent) 50%,var(--card2))"></span><span style="background:color-mix(in srgb,var(--accent) 75%,var(--card2))"></span><span style="background:var(--accent)"></span> More &nbsp; <span style="box-shadow:inset 0 0 0 1.5px var(--good)"></span> Win</div></div>
    <div class="card"><div class="row between"><button class="icon-btn" data-act="barWeek" data-d="-7">‹</button><div style="text-align:center"><h3 style="margin:0">Week of ${fmtDate(bw)}</h3><div class="sub">${bwins.filter(Boolean).length} win${bwins.filter(Boolean).length === 1 ? '' : 's'} · avg ${Math.round(avg(bv.filter((v, i) => bk[i] <= t)) || 0)}%</div></div><button class="icon-btn" data-act="barWeek" data-d="7">›</button></div>
      ${barChart(bv, bk.map(k => DOW[dow(k)].slice(0, 2)), { max: 100, wins: bwins, fmt: v => v + '%' })}</div>
    <div class="card"><h3>Habits</h3><table class="htable"><tr><th>Habit</th><th>30-day</th><th>Streak</th><th>Best</th></tr>
      ${habits.map(h => { const s = habitStreak(h), r = habitRate(h); return `<tr data-act="habitSheet" data-h="${h.id}" data-k="${t}"><td>${emo(h.emoji)} ${esc(h.name)}</td><td>${r == null ? '—' : r + '%'}</td><td>${s.cur}${s.unit === 'wk' ? 'w' : ''}</td><td>${s.best}${s.unit === 'wk' ? 'w' : ''}</td></tr>`; }).join('')}</table></div>
    <button class="btn ghost block" data-act="statsTab" data-v="trends">Trends and connections</button>`;
};
STATS.income = seg => {
  const t = todayKey(), tips = S.income.filter(x => x.date <= t && x.kind === 'tips'), per = avg(tips.map(x => x.amt)) || 0;
  const w0 = weekStartOf(t), wk = [...Array(8)].map((_, i) => addDays(w0, -7 * (7 - i))), wv = wk.map(w => sum(tips.filter(x => weekStartOf(x.date) === w).map(x => x.amt)));
  const days = [0, 1, 2, 3, 4, 5, 6].map(d => { const a = tips.filter(x => dow(x.date) === d).map(x => x.amt); return { d, n: a.length, v: avg(a) || 0 }; }).filter(x => x.n).sort((a, b) => b.v - a.v);
  const cash = sum(tips.map(x => x.cash)), card = sum(tips.map(x => x.card));
  if (!tips.length) return heroCard('Tips', '', 'Nothing yet', '<p>Log tips after a shift and your best days show up here.</p><button class="hc-m" data-act="inSheet">Add tips</button>') + `<div class="mt"></div>${seg}`;
  return heroCard('Average per shift', `${tips.length} shift${tips.length > 1 ? 's' : ''}`, money(Math.round(per)), `<p>${money(wv[7])} in tips this week.</p>`) + `<div class="mt"></div>${seg}
    <div class="card"><h3>Tips by week</h3>${barChart(wv, wk.map(w => +w.slice(5, 7) + '/' + +w.slice(8)), { fmt: v => '$' + Math.round(v) })}</div>
    <div class="card"><h3>Best days to work</h3>${days.map(x => `<div class="mb-l"><div class="row between"><b>${parseKey(addDays('2026-11-01', x.d)).toLocaleDateString('en-US', { weekday: 'long' })}</b><span class="sub">${money(Math.round(x.v))} a shift, ${x.n} shift${x.n > 1 ? 's' : ''}</span></div><div class="budget-bar"><i style="width:${x.v / days[0].v * 100}%"></i></div></div>`).join('')}${tips.length < 10 ? '<div class="sub mt">Give it about 10 shifts before you trust this.</div>' : ''}</div>
    ${cash && card ? `<div class="card"><h3>Cash and card</h3>${pie([{ l: 'Card', v: card, c: 'var(--text)' }, { l: 'Cash', v: cash, c: 'var(--pie2, var(--accent))' }])}</div>` : ''}`;
};
STATS.trends = () => {
  const ks = rangeKeys(UI.range), t = todayKey();
  const lbl = ks.map(k => fmtDate(k));
  const pick = f => ks.map(k => f(k, S.days[k] || {}));
  const score = pick(k => { const e = dayEval(k); return e.has ? e.score : null; });
  const mood = pick((k, d) => d.mood ?? null), energy = pick((k, d) => d.energy ?? null);
  const sleep = pick((k, d) => d.sleep ?? null), caf = pick((k, d) => (d.caf || []).length ? dayCaf(k) : null);
  const study = pick(k => round1(studyHours(k)) || null), spend = pick(k => daySpend(k) || null);
  const comp = S.habits.filter(h => !h.archivedOn && !isWeekly(h)).map(h => {
    const vals = ks.filter(k => scheduledOn(h, k) && (k !== t || isDone(h, k)));
    return { h, p: vals.length ? Math.round(vals.filter(k => isDone(h, k)).length / vals.length * 100) : null };
  });
  const sumF = a => a.filter(v => v != null);
  return `<div class="seg mb">${[14, 30, 90, 365].map(n => `<button class="${UI.range === n ? 'on' : ''}" data-act="range" data-v="${n}">${n === 365 ? '1 yr' : n + ' days'}</button>`).join('')}</div>
    <div class="card"><h3>Day score</h3>${lineChart([{ vals: score, color: 'var(--accent)' }], lbl, { min: 0, max: 100, fmt: v => Math.round(v) + '%' })}</div>
    ${jOn() ? `<div class="card"><h3>Mood & energy</h3>${lineChart([{ name: 'Mood', vals: mood, color: 'var(--accent)' }, { name: 'Energy', vals: energy, color: 'var(--warn)' }], lbl, { min: 1, max: 5, fmt: v => round1(v) })}</div>
    <div class="card"><div class="row between"><h3>Sleep</h3><span class="sub">avg ${round1(avg(sumF(sleep)) || 0)} h</span></div>${lineChart([{ vals: sleep, color: 'var(--nice)' }], lbl, { fmt: v => round1(v) + 'h' })}</div>
    <div class="card"><div class="row between"><h3>Caffeine</h3><span class="sub">avg ${Math.round(avg(sumF(caf)) || 0)} mg</span></div>${lineChart([{ vals: caf, color: 'var(--imp)' }], lbl, { min: 0, fmt: v => Math.round(v) })}</div>` : ''}
    <div class="card"><div class="row between"><h3>Study hours</h3><span class="sub">total ${round1(sum(sumF(study)))} h</span></div>${lineChart([{ vals: study, color: 'var(--good)' }], lbl, { min: 0, fmt: v => round1(v) })}</div>
    <div class="card"><div class="row between"><h3>Spending</h3><span class="sub">total ${money(sum(sumF(spend)))}</span></div>${lineChart([{ vals: spend.map(v => v ?? 0), color: 'var(--bad)' }], lbl, { min: 0, fmt: v => '$' + Math.round(v) })}</div>
    <div class="card"><h3>Completion by habit</h3>${comp.map(c => `<div class="list-item"><span>${emo(c.h.emoji)}</span><span class="grow">${esc(c.h.name)}</span><div style="width:90px" class="budget-bar"><i style="width:${c.p || 0}%;background:var(--accent)"></i></div><b style="width:40px;text-align:right">${c.p == null ? '—' : c.p + '%'}</b></div>`).join('')}</div>`;
};

/* ---------- Connections (insights) ---------- */
function pearson(xs, ys) {
  const n = xs.length; if (n < 4) return 0;
  const mx = avg(xs), my = avg(ys); let a = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; a += dx * dy; b += dx * dx; c += dy * dy; }
  return b && c ? a / Math.sqrt(b * c) : 0;
}
function median(a) { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; }
function insights() {
  const t = todayKey();
  const ks = rangeKeys(120).filter(k => k !== t);
  const M = {};
  ks.forEach(k => {
    const d = S.days[k] || {}, e = dayEval(k), active = e.has && (e.done > 0 || d.mood || d.sleep != null);
    const logged = d.mood != null || d.energy != null || d.sleep != null || journalWritten(k);
    const J = jOn();
    M[k] = {
      score: active ? e.score : null, mood: J ? d.mood ?? null : null, energy: J ? d.energy ?? null : null, sleep: J ? d.sleep ?? null : null,
      caf: !J ? null : (d.caf || []).length ? dayCaf(k) : (logged ? 0 : null), study: active ? studyHours(k) : null,
      spend: (d.spend || []).length ? daySpend(k) : (active ? 0 : null), work: active ? (isWorkDay(k) ? 1 : 0) : null
    };
  });
  const nextSleep = k => S.days[addDays(k, 1)]?.sleep ?? null;
  const OUT = {
    score: { l: 'day score', f: v => Math.round(v) + '%', min: 8, get: k => M[k].score },
    mood: { l: 'mood', f: v => round1(v) + '/5', min: 0.4, get: k => M[k].mood },
    energy: { l: 'energy', f: v => round1(v) + '/5', min: 0.4, get: k => M[k].energy },
    nsleep: { l: 'sleep that night', f: v => round1(v) + 'h', min: 0.4, get: nextSleep }
  };
  const res = [];
  function test(driverHi, driverName, hiTxt, loTxt, outs, icon) {
    for (const ok of outs) {
      const O = OUT[ok], hi = [], lo = [], xs = [], ys = [];
      ks.forEach(k => { const x = driverHi(k); const y = O.get(k); if (x == null || y == null) return; (x ? hi : lo).push(y); xs.push(x ? 1 : 0); ys.push(y); });
      if (hi.length < 3 || lo.length < 3) continue;
      const a = avg(hi), b = avg(lo), diff = a - b;
      if (Math.abs(diff) < O.min) continue;
      const r = pearson(xs, ys);
      res.push({ icon, r: Math.abs(r), text: `When ${hiTxt}, your <b>${O.l}</b> averages <b>${O.f(a)}</b> vs <b>${O.f(b)}</b> when ${loTxt}.`, hi: O.f(a), lo: O.f(b), nh: hi.length, nl: lo.length, hiL: driverName[0], loL: driverName[1], up: diff > 0 });
    }
  }
  const vals = f => ks.map(f).filter(v => v != null);
  const sl = vals(k => M[k].sleep);
  if (sl.length >= 6) { const thr = sl.some(v => v >= 7) && sl.some(v => v < 7) ? 7 : median(sl); test(k => M[k].sleep == null ? null : M[k].sleep >= thr, [`${thr}h+ sleep`, `< ${thr}h`], `you sleep ${thr}+ hours`, `you sleep less`, ['score', 'mood', 'energy'], ''); }
  const cf = vals(k => M[k].caf);
  if (cf.length >= 6) { const nz = cf.filter(v => v > 0); const thr = nz.length >= 3 ? Math.max(1, median(nz)) : 1; const label = thr <= 1 ? 'any caffeine' : `${Math.round(thr)}+ mg caffeine`;
    test(k => M[k].caf == null ? null : M[k].caf >= thr, [label, 'less'], `you have ${label}`, thr <= 1 ? 'you skip it' : 'you have less', ['energy', 'mood', 'score', 'nsleep'], ''); }
  test(k => M[k].work == null ? null : M[k].work === 1, ['Work days', 'Off days'], "it's a work day", "you're off", ['score', 'mood', 'energy'], '');
  const st = vals(k => M[k].study).filter(v => v > 0);
  if (st.length >= 4) { const thr = round1(median(st)); test(k => M[k].study == null ? null : M[k].study >= thr, [`${thr}h+ study`, 'less'], `you study ${thr}+ hours`, 'you study less', ['mood', 'energy'], ''); }
  test(k => M[k].spend == null ? null : M[k].spend > 0, ['Spend days', 'No-spend'], 'you spend money', "you don't", ['mood', 'score'], '');
  // Habit ripple effects
  S.habits.filter(h => !isWeekly(h) && !h.archivedOn).forEach(h => {
    const other = k => { const e = dayEval(k); const rest = e.hs.filter(x => x.id !== h.id && x.tier !== 'extra'); if (!rest.length || !scheduledOn(h, k)) return null; return rest.filter(x => isDone(x, k)).length / rest.length * 100; };
    OUT.rest = { l: 'completion of your other habits', f: v => Math.round(v) + '%', min: 10, get: other };
    test(k => scheduledOn(h, k) && k >= h.created ? isDone(h, k) : null, [`${h.emoji} done`, 'skipped'], `you <b>${esc(h.name.toLowerCase())}</b>`, "you don't", ['rest', 'mood', 'energy'], h.emoji);
  });
  res.sort((a, b) => b.r - a.r);
  return { list: res.slice(0, 12), days: ks.filter(k => M[k].score != null || M[k].mood != null).length };
}
STATS.connections = () => {
  const { list, days } = insights();
  const head = `<div class="card"><div class="sub">These are patterns in <b>your</b> data from the last 120 days — what tends to happen together. The more you log${jOn() ? ' (mood, sleep, caffeine, notes)' : ''}, the sharper this gets. Patterns aren't proof of cause, but they're great clues.</div></div>`;
  if (!list.length) return head + `<div class="card"><div class="empty">Not enough data yet (${days} day${days === 1 ? '' : 's'} logged).<br>Connections start appearing after about a week of logging habits${jOn() ? ', mood and sleep' : ''} — and get really good after a month.</div></div>`;
  return head + list.map(x => `<div class="card insight"><div class="ic">${x.icon}</div><div class="grow"><div class="it">${x.text}</div>
    <div class="cmp"><div><span class="muted">${esc(x.hiL)}</span><b>${x.hi}</b><span class="muted small">${x.nh} days</span></div><div><span class="muted">${esc(x.loL)}</span><b>${x.lo}</b><span class="muted small">${x.nl} days</span></div></div>
    <div class="strength">${x.r >= 0.4 ? '● Strong link' : x.r >= 0.2 ? '◐ Moderate link' : '○ Weak link'}</div></div></div>`).join('');
};
/* ---------- MONEY ---------- */
/* S.income = [{ id, date, kind: 'tips' | 'pay', cash, card, amt, split }]  split is kept per entry so old months don't move
   S.savings = [{ id, name, target, start, put }]  put is what came out of the set-aside money */
const inShare = (x, f) => x.amt * (f === 'save' ? 100 - x.split.need - x.split.extra : x.split[f]) / 100;
const svHas = g => g.start + g.put;
const svPot = () => Math.max(0, Math.round((sum(S.income.map(x => inShare(x, 'save'))) - sum(S.savings.map(g => g.put))) * 100) / 100);
function monthMoney(mk) {
  const inc = S.income.filter(x => x.date.startsWith(mk)), sp = Object.keys(S.days).filter(k => k.startsWith(mk)).flatMap(k => (S.days[k].spend || []).map(x => ({ ...x, k })));
  const by = c => sum(sp.filter(x => (x.cat || '') === c).map(x => +x.amt || 0)), share = f => sum(inc.map(x => inShare(x, f)));
  const o = { inc, sp, in: sum(inc.map(x => x.amt)), out: sum(sp.map(x => +x.amt || 0)), need: by('need'), extra: by('extra'), none: by(''), bNeed: share('need'), bExtra: share('extra'), save: share('save') };
  o.left = o.in - o.save - o.out; return o;
}
function pie(parts) {
  const tot = sum(parts.map(p => p.v)); let at = 0;
  const pcts = parts.map(p => Math.round(p.v / tot * 100)); pcts[pcts.indexOf(Math.max(...pcts))] += 100 - sum(pcts);
  return `<div class="pie-w"><div class="pie" role="img" aria-label="${parts.map((p, i) => `${p.l} ${pcts[i]}%`).join(', ')}" style="background:conic-gradient(${parts.map(p => { const a = at; at += p.v / tot * 100; return `${p.c} ${a}% ${at}%`; }).join(',')})"></div>
    <div class="grow">${parts.map((p, i) => `<div class="pie-l"><i style="background:${p.c}"></i><div><b>${p.l}</b><div class="sub">${money(p.v)}, ${pcts[i]}%</div></div></div>`).join('')}</div></div>`;
}
VIEWS.money = () => {
  UI.month ||= monthKey(todayKey());
  const mk = UI.month, [y, m] = mk.split('-').map(Number), t = todayKey(), M = monthMoney(mk), now = mk === monthKey(t), when = now ? 'this month' : `in ${MON[m - 1]}`;
  const hero = heroCard(!M.in ? `Spent ${when}` : M.left < 0 ? `Over ${when}` : `Left to spend ${when}`, '', money(M.in ? Math.abs(M.left) : M.out),
    `${M.in ? `<div class="hc-f3"><span>In <b>${money(M.in)}</b></span><span>Out <b>${money(M.out)}</b></span><span>Saved <b>${money(M.save)}</b></span></div>` : `<p>${now ? 'Add your tips to see what you have left.' : 'No money in was logged.'}</p>`}`);
  const line = (n, a, b) => `<div class="mb-l"><div class="row between"><b>${n}</b><span class="sub">${b == null ? `${money(a)} set aside` : a > b + 0.004 ? `${money(a - b)} over` : `${money(a)} of ${money(b)}`}</span></div><div class="budget-bar"><i class="${b != null && a > b + 0.004 ? 'over' : ''}" style="width:${b == null ? 100 : b ? clamp(a / b * 100, 0, 100) : a ? 100 : 0}%"></i></div></div>`;
  const pc = f => M.in ? Math.round(M[f] / M.in * 100) : 0;
  const parts = [{ l: 'Necessities', v: M.need, c: 'var(--text)' }, { l: 'Extra', v: M.extra, c: 'var(--pie2, var(--accent))' }, { l: 'Not sorted', v: M.none, c: 'var(--muted)' }].filter(p => p.v > 0);
  const log = [...M.inc.map((x, i) => ({ d: x.date, i, h: `<div class="list-item"><div class="grow"><b>${x.kind === 'tips' ? 'Tips' : 'Paycheck'}</b><div class="sub">${fmtDate(x.date, true)}${x.kind === 'tips' ? ` · ${money(x.cash)} cash, ${money(x.card)} card` : ''}</div></div><b>+${money(x.amt)}</b><button class="x" aria-label="Remove" data-act="inDel" data-id="${x.id}">✕</button></div>` })),
    ...M.sp.map((x, i) => ({ d: x.k, i, h: `<div class="list-item"><div class="grow"><b>${esc(x.desc || 'Purchase')}</b><div class="sub">${fmtDate(x.k, true)}</div></div><button class="chip" aria-label="Change category" data-act="spCat" data-k="${x.k}" data-id="${x.id}">${{ need: 'Necessity', extra: 'Extra' }[x.cat] || 'Sort it'}</button><b>${money(x.amt)}</b><button class="x" aria-label="Remove" data-act="rmSpend" data-k="${x.k}" data-id="${x.id}">✕</button></div>` }))].sort((a, b) => b.d.localeCompare(a.d) || b.i - a.i);
  const pot = svPot();
  return `<div class="row between mb"><h1>Money</h1><div class="row"><button class="icon-btn" aria-label="Month before" data-act="month" data-d="-1">‹</button><b>${MON[m - 1]}${y === +t.slice(0, 4) ? '' : ' ' + y}</b><button class="icon-btn" aria-label="Month after" data-act="month" data-d="1" ${now ? 'disabled style="opacity:.3"' : ''}>›</button></div></div>${hero}
    <div class="two mt mb"><button class="fatb" data-act="inSheet">+ Tips</button><button class="fatb dark" data-act="spendSheet" data-k="${t}">− Spent</button></div>
    ${parts.length ? `<div class="card"><h3>Where it went</h3>${pie(parts)}</div>` : ''}
    <div class="card"><div class="row between"><h3>Budget</h3><button class="btn ghost sm" data-act="splitSheet">Change split</button></div>${M.in ? line(`Necessities, ${pc('bNeed')}%`, M.need, M.bNeed) + line(`Extra, ${pc('bExtra')}%`, M.extra + M.none, M.bExtra) + line(`Savings, ${pc('save')}%`, M.save) : `<div class="sub">Every time you get paid, it's split ${S.settings.split.need}% necessities, ${S.settings.split.extra}% extra and ${100 - S.settings.split.need - S.settings.split.extra}% savings.</div>`}</div>
    <div class="card"><div class="row between"><h3>Savings goals</h3><span class="sub">${money(pot)} set aside</span></div>
      ${S.savings.map(g => `<div class="mb-l"><div class="row between"><b>${esc(g.name)}</b><span class="sub">${money(svHas(g))} of ${money(g.target)}</span></div><div class="budget-bar"><i style="width:${clamp(svHas(g) / g.target * 100, 0, 100)}%"></i></div><div class="row mt"><button class="btn sm grow" data-act="svAdd" data-id="${g.id}" ${pot ? '' : 'disabled style="opacity:.4"'}>Add money</button><button class="btn ghost sm" data-act="svEdit" data-id="${g.id}">Edit</button></div></div>`).join('') || '<div class="sub">Name something you want and move your set-aside money into it.</div>'}
      <button class="btn ghost block mt" data-act="svEdit">＋ New savings goal</button></div>
    <div class="card"><h3>In and out</h3>${log.map(x => x.h).join('') || '<div class="empty">Nothing logged this month.</div>'}</div>`;
};
function inSheet() {
  const re = () => {
    const tips = SHEET.kind === 'tips', d0 = $('#in-date')?.value || todayKey();
    $('#sheet').innerHTML = `<div class="grab"></div><h2>Money in</h2><div class="seg"><button class="${tips ? 'on' : ''}" data-act="inKind" data-v="tips">Tips</button><button class="${tips ? '' : 'on'}" data-act="inKind" data-v="pay">Paycheck</button></div>
      ${tips ? `<div class="two"><div><label class="f" for="in-cash">Cash</label><input id="in-cash" class="amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="$0" data-bind="in"></div><div><label class="f" for="in-card">Card</label><input id="in-card" class="amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="$0" data-bind="in"></div></div>`
        : `<label class="f" for="in-amt">Amount after taxes</label><input id="in-amt" class="amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="$0" data-bind="in"><div class="sub mt">If your card tips are paid on this check, leave out the ones you already logged.</div>`}
      <label class="f" for="in-date">Day</label><input id="in-date" type="date" value="${d0}" max="${todayKey()}">
      <div id="in-tot" class="mt"></div>
      <button class="fatb mt" data-act="inSave">Save ${tips ? 'tips' : 'paycheck'}</button><div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button></div>`;
    inTotal();
  };
  openSheet('', { re, kind: 'tips' }); re(); setTimeout(() => $('#in-cash')?.focus(), 250);
}
function inTotal() {
  const amt = sum(['#in-cash', '#in-card', '#in-amt'].map(i => Math.max(0, parseFloat($(i)?.value) || 0))), x = { amt, split: S.settings.split };
  $('#in-tot').innerHTML = `<div class="hc" style="margin:0"><div class="hc-t"><span>Total</span></div>${bigText(money(amt))}<div class="hc-f3"><span>Needs <b>${money(inShare(x, 'need'))}</b></span><span>Extra <b>${money(inShare(x, 'extra'))}</b></span><span>Save <b>${money(inShare(x, 'save'))}</b></span></div></div>`;
}
function splitSheet() {
  const re = () => {
    const h = SHEET.sp, row = (l, f) => `<div class="set-row"><div class="sl">${l}</div><div class="stepper"><button aria-label="Less" data-act="splitStep" data-f="${f}" data-v="-5">−</button><span class="val">${h[f]}%</span><button aria-label="More" data-act="splitStep" data-f="${f}" data-v="5">+</button></div></div>`;
    $('#sheet').innerHTML = `<div class="grab"></div><h2>Split what I make</h2><div class="sub">Savings gets whatever is left. This changes this month and later.</div><div class="card mt">${row('Necessities', 'need')}${row('Extra', 'extra')}<div class="set-row"><div class="sl">Savings</div><b>${100 - h.need - h.extra}%</b></div></div>
      <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn" data-act="splitSave">Save</button></div>`;
  };
  openSheet('', { re, sp: { ...S.settings.split } }); re();
}
function svSheet(id) {
  const g = S.savings.find(x => x.id === id);
  openSheet(`<h2>${g ? 'Edit' : 'New'} savings goal</h2><label class="f" for="sv-name">What for?</label><input id="sv-name" value="${esc(g?.name || '')}" placeholder="e.g. Emergency fund">
    <label class="f" for="sv-target">How much do you need?</label><input id="sv-target" type="number" inputmode="decimal" min="0" value="${g?.target || ''}" placeholder="$0">
    <label class="f" for="sv-start">Already saved before using this app</label><input id="sv-start" type="number" inputmode="decimal" min="0" value="${g?.start || ''}" placeholder="$0">
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn" data-act="svSave" data-id="${g?.id || ''}">Save</button></div>${g ? `<div class="sheet-actions"><button class="btn danger" data-act="svDel" data-id="${g.id}">Delete</button></div>` : ''}`);
}
function svAddSheet(id) {
  const g = S.savings.find(x => x.id === id), v = Math.min(svPot(), Math.max(0, g.target - svHas(g)));
  openSheet(`<h2>${esc(g.name)}</h2><div class="sub">You have ${money(svPot())} set aside.</div><label class="f" for="sv-put">Move into this goal</label><input id="sv-put" class="amt" type="number" inputmode="decimal" min="0" step="0.01" value="${v || ''}"><button class="fatb mt" data-act="svPut" data-id="${g.id}">Add money</button><div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button></div>`);
}
STATS.review = () => {
  const t = todayKey();
  UI.reviewWeek ||= dow(t) === 0 ? weekStartOf(t) : addDays(weekStartOf(t), dow(t) === 1 ? -7 : 0);
  const ws = UI.reviewWeek, ks = [...Array(7)].map((_, i) => addDays(ws, i)).filter(k => k <= t && k >= S.startKey);
  const H = history(), rv = S.reviews[ws] || {};
  const nav = `<div class="row between mb"><button class="icon-btn" data-act="revWeek" data-d="-7">‹</button><h3 style="margin:0">${fmtDate(ws)} – ${fmtDate(addDays(ws, 6))}</h3><button class="icon-btn" data-act="revWeek" data-d="7">›</button></div>`;
  if (!ks.length) return nav + '<div class="empty">No days in this week yet.</div>';
  const wins = ks.filter(k => H.status[k] === 'win').length;
  const scores = ks.map(k => dayEval(k)).filter(e => e.has).map(e => e.score);
  const best = ks.slice().sort((a, b) => dayEval(b).score - dayEval(a).score)[0];
  const num = f => ks.map(k => S.days[k]?.[f]).filter(v => v != null);
  const hrows = S.habits.filter(h => ks.some(k => existsOn(h, k))).map(h => {
    if (isWeekly(h)) return { h, d: weeklyCount(h, ks[ks.length - 1]), s: h.schedule.times };
    const sc = ks.filter(k => scheduledOn(h, k)); return { h, d: sc.filter(k => isDone(h, k)).length, s: sc.length };
  });
  const top = hrows.filter(x => x.s).sort((a, b) => b.d / b.s - a.d / a.s);
  const notes = !jOn() ? [] : ks.map(k => ({ k, j: S.days[k]?.j || {} })).filter(x => x.j.best || x.j.wrong);
  return nav + `<div class="kpis"><div class="kpi"><div class="k">${wins}/${ks.length}</div><div class="l">Wins</div></div><div class="kpi"><div class="k">${Math.round(avg(scores) || 0)}%</div><div class="l">Avg score</div></div><div class="kpi"><div class="k">${best ? DOW[dow(best)] : '—'}</div><div class="l">Best day</div></div>
      <div class="kpi"><div class="k">${round1(sum(ks.map(studyHours)))}h</div><div class="l">Study</div></div><div class="kpi"><div class="k">${money(sum(ks.map(daySpend)))}</div><div class="l">Spent</div></div>${jOn() ? `<div class="kpi"><div class="k">${num('sleep').length ? round1(avg(num('sleep'))) + 'h' : '—'}</div><div class="l">Avg sleep</div></div>
      <div class="kpi"><div class="k">${num('mood').length ? MOODS[Math.round(avg(num('mood'))) - 1] : '—'}</div><div class="l">Avg mood</div></div><div class="kpi"><div class="k">${num('energy').length ? ENERGY[Math.round(avg(num('energy'))) - 1] : '—'}</div><div class="l">Avg energy</div></div><div class="kpi"><div class="k">${Math.round(avg(ks.map(dayCaf)) || 0)}</div><div class="l">Caffeine mg/day</div></div>` : `<div class="kpi"><div class="k">${sum(hrows.map(x => x.d))}</div><div class="l">Habits done</div></div>`}</div>
    <div class="card"><h3>Habits this week</h3>${top.map(x => `<div class="list-item"><span>${emo(x.h.emoji)}</span><span class="grow">${esc(x.h.name)}</span><b>${x.d}/${x.s}</b></div>`).join('')}
      ${top.length ? `<div class="sub mt">Strongest: <b>${esc(top[0].h.name)}</b>${top.length > 1 && top[top.length - 1].d < top[top.length - 1].s ? ` · Needs work: <b>${esc(top[top.length - 1].h.name)}</b>` : ''}</div>` : ''}</div>
    ${notes.length ? `<div class="card"><h3>Your week in notes</h3>${notes.map(x => `<div class="list-item" style="display:block" data-act="goJournal" data-k="${x.k}"><div class="sub">${fmtDate(x.k, true)}</div>${x.j.best ? `<div>${esc(x.j.best)}</div>` : ''}${x.j.wrong ? `<div>${esc(x.j.wrong)}</div>` : ''}</div>`).join('')}</div>` : ''}
    <div class="card"><h3>Reflection</h3><div class="prompt-lbl">What worked this week?</div><textarea rows="3" data-bind="review" data-w="${ws}" data-f="worked">${esc(rv.worked || '')}</textarea>
      <div class="prompt-lbl">What will I change next week?</div><textarea rows="3" data-bind="review" data-w="${ws}" data-f="change">${esc(rv.change || '')}</textarea>
      <button class="btn ${rv.done ? 'ghost' : ''} block mt" data-act="reviewDone" data-w="${ws}">${rv.done ? '✓ Review complete' : 'Mark review complete'}</button></div>`;
};

/* ---------- PLAN (to-dos + goals + accomplishments) ---------- */
const STREAKS = [7, 14, 30, 60, 100, 200, 365];
/* Typed ones live in S.acc = [{ id, text, date }]. Goals, ranks and streaks are worked out from history. */
function accomplishments() {
  const H = history(), out = S.acc.map(x => ({ kind: 'Added by you', text: x.text, date: x.date, id: x.id }));
  S.goals.filter(g => g.done).forEach(g => out.push({ kind: 'Goal achieved', text: g.name, date: g.doneOn || '', goal: g.id }));
  const extra = {}, add = (k, n) => { extra[k] = (extra[k] || 0) + n; };
  S.todos.filter(x => x.done).forEach(x => add(x.doneAt ? keyOf(new Date(x.doneAt)) : S.startKey, 5));
  S.goals.filter(g => g.done).forEach(g => add(g.doneOn || S.startKey, 100));
  let xp = 0, L = 1, top = 0, si = 0;
  H.days.forEach(d => {
    xp += H.xpDay[d] + (extra[d] || 0);
    while (xp >= xpForLevel(L + 1)) L++;
    const i = RANKS.findIndex(r => r.name === rankFor(L, H.streakDay[d]));
    if (i > top) { top = i; out.push({ kind: 'Rank up', text: `Reached ${RANKS[i].name}`, date: d }); }
    while (si < STREAKS.length && H.streakDay[d] >= STREAKS[si]) out.push({ kind: 'Win streak', text: `${STREAKS[si++]} days in a row`, date: d });
  });
  return out.map((x, i) => ({ ...x, i })).sort((a, b) => b.date.localeCompare(a.date) || b.i - a.i);
}
function accSheet(id) {
  const x = S.acc.find(a => a.id === id);
  openSheet(`<h2>${x ? 'Edit' : 'New'} accomplishment</h2>
    <label class="f">What did you do?</label><input id="ac-text" value="${esc(x?.text || '')}" placeholder="e.g. Passed Security+">
    <label class="f">Date</label><input id="ac-date" type="date" value="${x?.date || todayKey()}" max="${todayKey()}">
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn" data-act="saveAcc" data-id="${x?.id || ''}">Save</button></div>
    ${x ? `<div class="sheet-actions"><button class="btn danger" data-act="delAcc" data-id="${x.id}">Delete</button></div>` : ''}`);
}
VIEWS.plan = () => {
  const t = todayKey();
  const goals = S.goals.filter(g => !g.done).sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  const open = S.todos.filter(x => !x.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.created - b.created);
  const done = S.todos.filter(x => x.done).sort((a, b) => b.doneAt - a.doneAt);
  const goalCard = g => {
    const linked = S.habits.filter(h => h.goalId === g.id && !h.archivedOn);
    const rates = linked.map(h => habitRate(h)).filter(v => v != null);
    const left = g.deadline ? diffDays(t, g.deadline) : null;
    let timePct = null;
    if (g.deadline && g.created) { const tot = diffDays(g.created, g.deadline); timePct = tot > 0 ? clamp(diffDays(g.created, t) / tot * 100, 0, 100) : 100; }
    return `<div class="card goal ${g.done ? 'done' : ''}"><div class="row between"><h3 style="margin:0">${g.done ? '' : ''} ${esc(g.name)}</h3><button class="icon-btn" data-act="editGoal" data-id="${g.id}">✎</button></div>
      <div class="gd">${g.done ? 'Achieved' : left == null ? 'No deadline' : left > 0 ? `${left} days left · ${fmtDate(g.deadline, true)} ${g.deadline.slice(0, 4)}` : left === 0 ? 'Due today!' : `${-left} days overdue`}</div>
      ${g.notes ? `<div class="sub mt">${esc(g.notes)}</div>` : ''}
      ${timePct != null && !g.done ? `<div class="gbar"><i style="width:${timePct}%"></i></div><div class="sub small" style="margin-top:4px">${Math.round(timePct)}% of time used</div>` : ''}
      ${linked.length ? `<div class="mt">${linked.map(h => `<div class="list-item"><span>${emo(h.emoji)}</span><span class="grow">${esc(h.name)}</span><span class="sub">${habitRate(h) ?? '—'}% · ${habitStreak(h).cur}-day streak</span></div>`).join('')}</div><div class="sub small">Habit consistency (30 days): <b>${rates.length ? Math.round(avg(rates)) + '%' : '—'}</b></div>` : `<div class="sub small mt">Link habits to this goal from the habit editor.</div>`}
      ${!g.done ? `<button class="btn sm mt" data-act="goalDone" data-id="${g.id}">Mark achieved </button>` : ''}</div>`;
  };
  const todo = x => `<div class="todo ${x.done ? 'done' : ''}"><button class="check ${x.done ? 'on' : ''}" data-act="todoToggle" data-id="${x.id}">✓</button><div class="grow"><div class="tt">${esc(x.text)}</div>${x.due ? `<div class="due ${!x.done && x.due < t ? 'late' : ''}">${x.due === t ? 'Due today' : (x.due < t && !x.done ? 'Overdue · ' : 'Due ') + fmtDate(x.due, true)}</div>` : ''}</div><button class="x" data-act="todoDel" data-id="${x.id}">✕</button></div>`;
  const g1 = goals.find(g => !g.done), dl = g1?.deadline ? diffDays(t, g1.deadline) : null;
  const tab = UI.planTab, late = open.filter(x => x.due && x.due <= t).length;
  const seg = `<div class="mt"></div><div class="seg mb">${[['todos', 'To-dos'], ['goals', 'Goals'], ['acc', 'Accomplishments']].map(([id, l]) => `<button class="${tab === id ? 'on' : ''}" data-act="planTab" data-v="${id}">${l}</button>`).join('')}</div>`;
  const head = hero => `<h1>Plan</h1><div class="mt"></div>${hero}${seg}`;
  if (tab === 'goals') return head(heroCard('Main goal', dl == null ? '' : dl >= 0 ? `${dl} days left` : `${-dl} days over`, g1 ? g1.name : 'Set a goal', `<p>${goals.length} open, ${S.goals.length - goals.length} achieved.</p>`))
    + (goals.map(goalCard).join('') || '<div class="card empty">No open goals.</div>') + `<button class="btn ghost block" data-act="editGoal">＋ New goal</button>`;
  if (tab === 'acc') {
    const list = accomplishments(); let mon = null, out = '';
    list.forEach(x => {
      const mk = x.date ? monthKey(x.date) : '';
      if (mk !== mon) { out += `${mon == null ? '' : '</div>'}<h2>${mk ? `${MON[+mk.slice(5) - 1]} ${mk.slice(0, 4)}` : 'Earlier'}</h2><div class="card">`; mon = mk; }
      const act = x.id ? `data-act="editAcc" data-id="${x.id}"` : x.goal ? `data-act="editGoal" data-id="${x.goal}"` : '';
      out += `<div class="list-item" ${act}><div class="grow"><b>${esc(x.text)}</b><div class="sub">${x.kind}${x.date ? ' · ' + fmtDate(x.date, true) : ''}</div></div>${act ? '<span class="sub">Edit</span>' : ''}</div>`;
    });
    return head(heroCard('Accomplishments', list.length ? `${list.length} so far` : '', list.length ? list[0].text : 'Nothing yet', `<p>${list.length ? `Your latest${list[0].date ? ', ' + fmtDate(list[0].date, true) : ''}.` : 'Finished goals, new ranks and long streaks show up here on their own.'}</p><button class="hc-m" data-act="editAcc">Add one</button>`)) + out + (mon == null ? '' : '</div>');
  }
  return head(heroCard('To-dos', late ? `${late} due` : '', open.length ? `${open.length} left` : 'All clear', `<p>${open.length ? `Next up: ${esc(open[0].text)}` : 'Add something below when it comes up.'}</p>`))
    + `<div class="card"><input id="todo-in" placeholder="Add a to-do…" enterkeyhint="done"><div class="row mt"><input id="todo-due" class="grow" type="date" aria-label="Due date (optional)"><button class="btn" data-act="todoAdd">Add</button></div>
      <div class="mt">${open.map(todo).join('') || '<div class="empty">All clear.</div>'}</div></div>
    ${done.length ? `<button class="btn ghost sm" data-act="toggleDoneTodos">${UI.showDoneTodos ? 'Hide' : 'Show'} completed (${done.length})</button>${UI.showDoneTodos ? `<div class="card mt">${done.slice(0, 50).map(todo).join('')}</div>` : ''}` : ''}`;
};
function goalSheet(id) {
  const g = id ? S.goals.find(x => x.id === id) : null;
  openSheet(`<h2>${g ? 'Edit goal' : 'New goal'}</h2>
    <label class="f">Goal</label><input id="g-name" value="${esc(g?.name || '')}" placeholder="e.g. Pass Security+">
    <label class="f">Deadline</label><input id="g-dl" type="date" value="${g?.deadline || ''}">
    <label class="f">Why it matters / notes</label><textarea id="g-notes" rows="3">${esc(g?.notes || '')}</textarea>
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn" data-act="saveGoal" data-id="${g?.id || ''}">Save</button></div>
    ${g ? `<div class="sheet-actions">${g.done ? `<button class="btn ghost" data-act="goalUndone" data-id="${g.id}">Reopen</button>` : ''}<button class="btn danger" data-act="delGoal" data-id="${g.id}">Delete goal</button></div>` : ''}`);
}

/* ---------- ROUTINE (fixed daily blocks + 30-day calendar) ----------
   S.routine = { start, len, free: [dow], blocks: [{ id, name, emoji, time, mins, days, min, habitId, from, to }] }
   S.days[k].rt  = { blockId: 'full' | 'min' }     what got done
   S.days[k].rtt = { blockId: 'HH:MM' }            moved to a different time, that day only
   S.days[k].rtp = { blockId: { v } }              linked habit's value before the block checked it off */
const RT = () => S.routine;
const rtEnd = () => addDays(RT().start, RT().len - 1);
const rtMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m + (h < S.settings.rollover ? 1440 : 0); };
const rtNow = () => { const d = new Date(); return rtMin(d.getHours() + ':' + d.getMinutes()); };
const rtClock = m => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const rtLen = m => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + m % 60 + 'm' : ''}` : `${m}m`;
const rtLive = b => !b.to;
const rtTime = (b, k) => S.days[k]?.rtt?.[b.id] || b.time;
const rtLog = (b, k) => S.days[k]?.rt?.[b.id] || null;
function rtOn(k) {
  const r = RT(); if (!r || k < r.start || k > rtEnd()) return [];
  return r.blocks.filter(b => b.from <= k && (!b.to || k < b.to) && b.days.includes(dow(k))).sort((a, b) => rtMin(rtTime(a, k)) - rtMin(rtTime(b, k)));
}
function rtState(b, k) {
  const v = rtLog(b, k), t = todayKey(); if (v) return v;
  if (k < t) return 'miss';
  if (k > t) return 'next';
  const s = rtMin(rtTime(b, k)), n = rtNow();
  return n < s ? 'next' : n < s + b.mins ? 'now' : 'late';
}
const rtCanMark = k => k === todayKey() || k === addDays(todayKey(), -1);
function rtTotals() {
  const t = todayKey(), o = { due: 0, full: 0, min: 0, per: {} };
  for (let i = 0; i < RT().len; i++) {
    const k = addDays(RT().start, i); if (k > t) break;
    rtOn(k).forEach(b => {
      const v = rtLog(b, k); if (k === t && !v) return;
      const p = o.per[b.name] ||= { emoji: b.emoji, due: 0, kept: 0 };
      o.due++; p.due++; if (v) { o[v]++; p.kept++; }
    });
  }
  o.kept = o.full + o.min; return o;
}
function rtNextMonday() { let k = todayKey(); while (dow(k) !== 1) k = addDays(k, 1); return k; }
function rtCreate(starter) {
  const start = rtNextMonday(), study = S.habits.find(h => !h.archivedOn && /cyber|security/i.test(h.name) && ['check', 'timer'].includes(h.type));
  const mk = (name, emoji, time, mins, days, min, habitId = '') => ({ id: uid(), name, emoji, time, mins, days, min, habitId, from: start });
  S.routine = { start, len: 30, free: starter ? [5, 6, 0] : [], blocks: starter ? [
    mk('Trading practice', '📈', '08:15', 60, [1, 2, 3, 4], 'Review 1 chart or past trade'),
    mk('Security+', '🛡️', '09:30', 45, [1, 2, 3, 4], '10 practice questions', study?.id),
    mk('Weekly review', '📝', '19:00', 30, [0], 'Write one thing to change'),
    mk('Read', '📖', '22:30', 20, [0, 1, 2, 3, 4, 5, 6], '2 pages')
  ] : [] };
}
function rtMark(b, k, v, el) {
  if (!rtCanMark(k)) { toast(k > todayKey() ? "That day isn't here yet." : 'Older days are locked.'); return; }
  const before = snap(k), d = dayRec(k), h = habitById(b.habitId), was = rtLog(b, k);
  d.rt ||= {};
  d.rtd ||= {};
  if (v) { d.rt[b.id] = v; d.rtd[b.id] = Date.now(); UI.rtLast = { id: b.id, k }; } else { delete d.rt[b.id]; delete d.rtd[b.id]; UI.rtLast = null; }
  // Only the full block counts for the linked habit. Undoing puts the old value back.
  if (h && scheduledOn(h, k)) {
    if (v === 'full' && was !== 'full' && !isDone(h, k)) {
      (d.rtp ||= {})[b.id] = { v: hRec(h, k)?.v ?? null };
      hSet(h, k, { v: h.type === 'timer' ? Math.max(hRec(h, k)?.v || 0, b.mins, h.target) : true });
    } else if (v !== 'full' && d.rtp?.[b.id]) { hSet(h, k, { v: d.rtp[b.id].v }); delete d.rtp[b.id]; }
  }
  const list = rtOn(k), all = v && !was && list.every(x => rtLog(x, k));
  afterChange(before, k, { sound: v === 'full' ? 'critical' : v ? 'nice' : 'undo', el, burst: !!v, color: cssVar('--accent') });
  if (all) setTimeout(() => { sfx('win'); toast('Routine done. The rest of the day is yours.', 'lvl'); }, 500);
}
function rtCalendar(sel) {
  const r = RT(), t = todayKey(), first = weekStartOf(r.start), n = Math.ceil((diffDays(first, rtEnd()) + 1) / 7) * 7;
  let out = `<div class="rt-cal">${orderedDows().map(d => `<span class="h">${DOW[d]}</span>`).join('')}`;
  for (let i = 0; i < n; i++) {
    const k = addDays(first, i), inn = k >= r.start && k <= rtEnd(), d = parseKey(k);
    if (!inn) { out += '<span></span>'; continue; }
    const list = rtOn(k), kept = list.filter(b => rtLog(b, k)).length;
    out += `<button class="${k === sel ? 'sel' : ''} ${k === t ? 'today' : ''} ${r.free.includes(dow(k)) ? 'free' : ''}" data-act="rtDay" data-k="${k}" aria-label="${fmtDate(k, true)}, ${kept} of ${list.length} done"><span class="n">${d.getDate() === 1 || i === 0 || k === r.start ? `<small>${MON[d.getMonth()]}</small>` : ''}${d.getDate()}</span><span class="segs">${list.map(b => { const s = rtState(b, k); return `<i class="${s === 'now' || s === 'late' ? 'next' : s}"></i>`; }).join('')}</span></button>`;
  }
  return out + `</div><div class="rt-leg"><span><i class="full"></i>Done</span><span><i class="min"></i>Minimum</span><span><i class="miss"></i>Missed</span><span><i class="next"></i>To do</span>${r.free.length ? '<span><i class="fr"></i>Free day</span>' : ''}</div>`;
}
/* ---------- shared hero card ---------- */
const nu = () => document.body.classList.contains('nu');
const emo = e => nu() ? '' : esc(e || '');
const fx3d = () => S.settings.fx3d && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function bigText(s) {
  const w = Math.max(...s.split(/\s+/).map(x => x.length), 1);
  const px = Math.min(68, 590 / w, s.length > 40 ? 30 : s.length > 26 ? 36 : s.length > 18 ? 46 : 68);
  return `<div class="hc-b" style="font-size:${Math.round(Math.max(24, px))}px">${esc(s)}</div>`;
}
const heroBar = pct => `<div class="hc-p"><i style="width:${clamp(pct, 0, 100)}%"></i></div>`;
const heroCard = (l, r, big, body = '', cls = '') => `<section class="hc ${cls}"><div class="hc-t"><span>${l}</span><span>${r}</span></div>${big == null ? '' : bigText(big)}${body}</section>`;

/* ---------- WORK SHIFTS ----------
   S.shifts = { 'YYYY-MM-DD': [{ s: 'HH:MM', e: 'HH:MM' }] }   an empty list means a known day off
   S.days[k].rtk = { blockId: 'HH:MM' }                         overlap the user chose to keep at that time */
const shOn = k => (S.shifts[k] || []).map(x => { const s = rtMin(x.s); let e = rtMin(x.e); if (e <= s) e += 1440; return { s, e }; }).sort((a, b) => a.s - b.s);
const shTxt = w => { const a = rtClock(w.s).replace(':00', ''), b = rtClock(w.e).replace(':00', ''); return `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`; };
/* Reads "2026-12-28 16:00-22:00; 2026-12-29 off" and also "Mon 12/28 4pm-10pm". Never guesses: unclear lines come back in bad. */
function shParse(text) {
  const t = todayKey(), out = {}, bad = [], p2 = n => String(n).padStart(2, '0');
  const mkKey = (y, m, d) => { const x = new Date(y, m - 1, d, 12); return x.getMonth() === m - 1 && x.getDate() === d ? `${y}-${p2(m)}-${p2(d)}` : null; };
  const near = (m, d) => { const y = +t.slice(0, 4); return [y - 1, y, y + 1].map(v => mkKey(v, m, d)).filter(Boolean).sort((a, b) => Math.abs(diffDays(t, a)) - Math.abs(diffDays(t, b)))[0] || null; };
  const clock = (h, m, ap) => { h = +h; m = +(m || 0); if (m > 59) return null; if (ap) { if (h < 1 || h > 12) return null; h = h % 12 + (ap[0] === 'p' ? 12 : 0); } else if (h > 23) return null; return `${p2(h)}:${p2(m)}`; };
  text.replace(/^\s*shifts\b:?/i, '').split(/[;\n]+/).map(x => x.trim()).filter(Boolean).forEach(line => {
    let rest = line.toLowerCase().replace(/[–—]/g, '-'), k = null, m;
    const wd = rest.match(/^(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s*/); if (wd) rest = rest.slice(wd[0].length);
    if ((m = rest.match(/^(\d{4})-(\d\d)-(\d\d)/))) k = mkKey(+m[1], +m[2], +m[3]);
    else if ((m = rest.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d\d))?(?!\d)/))) k = m[3] ? mkKey(+m[3] + (m[3].length === 2 ? 2000 : 0), +m[1], +m[2]) : near(+m[1], +m[2]);
    else if ((m = rest.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?!\d|:)/))) k = near('janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1]) / 3 + 1, +m[2]);
    else if (wd) { m = ['']; k = t; while (DOW[dow(k)].toLowerCase() !== wd[1]) k = addDays(k, 1); }
    if (!k || (wd && DOW[dow(k)].toLowerCase() !== wd[1])) { bad.push(line); return; }
    rest = rest.slice(m[0].length).replace(/^[\s:,]+/, '').trim();
    if (/^off\b/.test(rest)) { out[k] ||= []; return; }
    const got = [], parts = rest.split(/\s*(?:,|&|\band\b)\s*/).filter(Boolean);
    const ok = parts.length && parts.every(x => {
      const r = x.match(/^(\d{1,2})(?::(\d\d))?\s*(am?|pm?)?\s*(?:-|to)\s*(\d{1,2})(?::(\d\d))?\s*(am?|pm?)?$/); if (!r) return false;
      let [, h1, m1, a1, h2, m2, a2] = r;
      if (!a1 && !a2 && !(m1 && m2)) return false;
      if (a1 && !a2) return false;
      if (!a1 && a2) { const v = +h1 % 12 * 60 + +(m1 || 0), w = +h2 % 12 * 60 + +(m2 || 0); a1 = v < w ? a2 : a2[0] === 'p' ? 'am' : 'pm'; }
      const s = clock(h1, m1, a1), e = clock(h2, m2, a2); if (!s || !e || s === e) return false;
      got.push({ s, e }); return true;
    });
    if (ok) out[k] = (out[k] || []).concat(got); else bad.push(line);
  });
  return { out, bad };
}
/* Must-dos that land inside a shift and aren't done or already accepted */
const shHit = (k, s, mins, pad = 0) => shOn(k).find(w => s < w.e + pad && s + mins > w.s - pad);
function shClashes() {
  if (!RT()) return [];
  const t = todayKey(), res = [];
  Object.keys(S.shifts).filter(k => k >= t).sort().forEach(k => rtOn(k).forEach(b => {
    const at = rtTime(b, k), w = shHit(k, rtMin(at), b.mins);
    if (w && !rtLog(b, k) && S.days[k]?.rtk?.[b.id] !== at) res.push({ k, b, w, to: shFree(b, k) });
  }));
  return res;
}
/* Closest open time that day: 15 minutes clear of work, not on top of another must-do, between 7 AM and midnight */
function shFree(b, k) {
  const at = rtMin(rtTime(b, k)), lo = Math.max(420, k === todayKey() ? rtNow() : 0);
  const blocks = rtOn(k).filter(x => x.id !== b.id).map(x => { const s = rtMin(rtTime(x, k)); return { s, e: s + x.mins }; });
  let best = null;
  for (let s = Math.ceil(lo / 15) * 15; s + b.mins <= 1440; s += 15) if (!shHit(k, s, b.mins, 15) && !blocks.some(x => s < x.e && s + b.mins > x.s) && (best == null || Math.abs(s - at) < Math.abs(best - at))) best = s;
  return best == null ? null : `${String(Math.floor(best / 60)).padStart(2, '0')}:${String(best % 60).padStart(2, '0')}`;
}
const shMoveTo = c => { const d = dayRec(c.k); d.rtt ||= {}; if (c.to === c.b.time) delete d.rtt[c.b.id]; else d.rtt[c.b.id] = c.to; };
const shBanner = () => { const n = shClashes().length; return n ? `<button class="rt-y" data-act="shFix">${n} must-do${n > 1 ? 's overlap' : ' overlaps'} work. Pick new times.</button>` : ''; };
const shRow = w => `<button class="wkr" data-act="shSheet">Work, ${shTxt(w)}</button>`;
/* Must-dos and shifts together, in time order */
const rtItems = k => [...rtOn(k).map(b => { const s = rtMin(rtTime(b, k)); return { b, s, e: s + b.mins }; }), ...shOn(k).map(w => ({ w, s: w.s, e: w.e }))].sort((a, b) => a.s - b.s);
/* Tap a day, tap a saved shift. It moves to the next day by itself. */
const shObj = x => { const s = rtMin(x.s); let e = rtMin(x.e); if (e <= s) e += 1440; return { s, e }; };
function shSheet(k0) {
  const t = todayKey(), re = () => {
    const c = SHEET, ks = [...Array(7)].map((_, i) => addDays(c.ws, i)), cur = S.shifts[c.k], P = S.settings.shPresets, same = p => cur?.length === 1 && cur[0].s === p.s && cur[0].e === p.e;
    if (c.nw) {
      const H = (f, from, n) => `<div class="hrs">${[...Array(n)].map((_, i) => { const h = (from + i) % 24; return `<button class="${c.nw[f] === h ? 'on' : ''}" data-act="shHr" data-f="${f}" data-v="${h}">${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}</button>`; }).join('')}</div>`;
      const half = f => `<button class="btn ghost sm" data-act="shHalf" data-f="${f}" aria-pressed="${!!c.nw[f + 'm']}">${c.nw[f + 'm'] ? 'On the half hour ✓' : 'Make it :30'}</button>`;
      $('#sheet').innerHTML = `<div class="grab"></div><h2>New shift</h2><div class="row between mt"><b>Start</b>${half('s')}</div>${H('s', 6, 16)}<div class="row between mt"><b>End</b>${half('e')}</div>${H('e', 11, 16)}
        <button class="fatb mt" data-act="shNewSave">Save ${shTxt(shObj(shNw()))}</button><div class="sheet-actions"><button class="btn ghost" data-act="shNew" data-v="">Back</button></div>`;
      return;
    }
    $('#sheet').innerHTML = `<div class="grab"></div><div class="row between"><h2>Shifts</h2><div class="row"><button class="icon-btn" aria-label="Week before" data-act="shWeek" data-v="-7" ${c.ws <= weekStartOf(t) ? 'disabled style="opacity:.3"' : ''}>‹</button><button class="icon-btn" aria-label="Week after" data-act="shWeek" data-v="7">›</button></div></div><div class="sub">Tap a day, then tap a shift</div>
      <div class="mt">${ks.map(k => `<button class="shd ${k === c.k ? 'on' : ''}" ${k < t ? 'disabled' : ''} data-act="shDay" data-k="${k}"><b>${fmtDate(k, true)}</b><span>${S.shifts[k] ? shOn(k).map(shTxt).join(', ') || 'Off' : 'Not set'}</span></button>`).join('')}</div>
      <div class="two mt">${P.map((p, i) => `<button class="shp ${same(p) ? 'on' : ''}" data-act="shPick" data-v="${i}">${shTxt(shObj(p))}</button>`).join('')}<button class="shp ${cur && !cur.length ? 'on' : ''}" data-act="shPick" data-v="off">Off</button><button class="shp" data-act="shNew" data-v="1">+ New shift</button></div>
      ${c.del ? `<label class="f">Remove a saved shift</label>${P.map((p, i) => `<div class="lg"><b class="grow">${shTxt(shObj(p))}</b><button class="icon-btn" aria-label="Remove saved shift" data-act="shPDel" data-v="${i}">✕</button></div>`).join('')}` : ''}
      <div class="row mt"><button class="btn ghost sm grow" data-act="shPaste">Paste a schedule</button><button class="btn ghost sm grow" data-act="shPEdit">${c.del ? 'Done removing' : 'Edit buttons'}</button></div>
      <button class="fatb mt" data-act="shDone">Done</button>`;
  };
  const ws = weekStartOf(k0 || t), first = [...Array(7)].map((_, i) => addDays(ws, i)).find(k => k >= t && !S.shifts[k]);
  openSheet('', { re, ws, k: k0 || first || t }); re();
}
const shNw = () => { const n = SHEET.nw, f = (h, m) => `${String(h).padStart(2, '0')}:${m ? '30' : '00'}`; return { s: f(n.s, n.sm), e: f(n.e, n.em) }; };
function shSet(list) {
  const c = SHEET; if (list) S.shifts[c.k] = list; else delete S.shifts[c.k];
  save(); sfx('tap'); const nx = addDays(c.k, 1); if (list && nx <= addDays(c.ws, 6)) c.k = nx; c.re();
}
function shPasteSheet() {
  const re = () => {
    const t = todayKey(), ks = Object.keys(S.shifts).filter(k => k >= t && S.shifts[k].length).sort();
    $('#sheet').innerHTML = `<div class="grab"></div><h2>Work shifts</h2><div class="sub">Send Claude a screenshot of your schedule, then paste the code it gives you here.</div>
      <label class="f" for="sh-in">Shift code</label><textarea id="sh-in" rows="4" placeholder="Paste it here, or type shifts like: Mon 12/28 4pm-10pm; Tue off"></textarea>
      <button class="btn block mt" data-act="shRead">Read shifts</button>
      <label class="f">Coming up</label>${ks.length ? ks.map(k => shOn(k).map((w, i) => `<div class="lg"><div class="grow"><b>${fmtDate(k, true)}</b><div class="sub">${shTxt(w)}</div></div><button class="icon-btn" aria-label="Remove shift on ${fmtDate(k, true)}" data-act="shDel" data-k="${k}" data-v="${i}">✕</button></div>`).join('')).join('') : '<div class="empty">No shifts added yet.</div>'}
      <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Close</button></div>`;
  };
  openSheet('', { re }); re();
}
function shCheck({ out, bad }) {
  const t = todayKey(), ks = Object.keys(out).sort(), use = ks.filter(k => k >= t), old = ks.length - use.length;
  openSheet(`<h2>Check your shifts</h2><div class="sub">${use.length ? 'Make sure these match your schedule. Saving replaces what was there on these dates.' : 'There are no upcoming dates in that code.'}</div>
    <div class="mt">${use.map(k => `<div class="lg"><div class="grow"><b>${fmtDate(k, true)}</b></div><span>${out[k].length ? out[k].map(x => { const s = rtMin(x.s); let e = rtMin(x.e); if (e <= s) e += 1440; return shTxt({ s, e }); }).join('<br>') : 'Off'}</span></div>`).join('')}</div>
    ${old ? `<div class="sub mt">Skipping ${old} date${old > 1 ? 's' : ''} already past.</div>` : ''}
    ${bad.length ? `<div class="banner bad mt"><div><b>Couldn't read:</b><br>${bad.map(esc).join('<br>')}</div></div>` : ''}
    <div class="sheet-actions"><button class="btn ghost" data-act="shSheet">Back</button>${use.length ? '<button class="btn" data-act="shSave">Save shifts</button>' : ''}</div>`, { out: Object.fromEntries(use.map(k => [k, out[k]])) });
}
function shFixSheet() {
  const re = () => {
    const c = shClashes(); if (!c.length) { closeSheet(); toast('No overlaps left'); return; }
    SHEET.c = c;
    $('#sheet').innerHTML = `<div class="grab"></div><h2>Overlaps with work</h2><div class="sub">Nothing moves until you say so. A move only changes that one day.</div>
      <div class="mt">${c.map((x, i) => `<div class="card"><b>${esc(x.b.name)}, ${fmtDate(x.k, true)}</b><div class="sub">Set for ${rtClock(rtMin(rtTime(x.b, x.k)))}. You work ${shTxt(x.w)}.</div>
        ${x.to ? `<button class="btn block mt" data-act="shMove" data-v="${i}">Move to ${rtClock(rtMin(x.to))}</button>` : `<div class="sub mt">There's no open slot between 7 AM and midnight.${x.b.min ? ` The minimum still counts: ${esc(x.b.min)}.` : ''}</div>`}
        <div class="row mt"><button class="btn ghost grow" data-act="rtSheet" data-b="${x.b.id}" data-k="${x.k}">Other time</button><button class="btn ghost grow" data-act="shKeep" data-v="${i}">Keep it</button></div></div>`).join('')}</div>
      <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Later</button>${c.filter(x => x.to).length > 1 ? '<button class="btn" data-act="shMoveAll">Move all</button>' : ''}</div>`;
  };
  openSheet('', { re }); re();
}
const ACT_SH = {
  shSheet: () => shSheet(),
  shPaste: () => shPasteSheet(),
  shDay: el => { SHEET.k = el.dataset.k; SHEET.re(); },
  shWeek: el => { const c = SHEET, t = todayKey(); c.ws = addDays(c.ws, +el.dataset.v); c.k = c.ws < t ? t : c.ws; c.re(); },
  shPick: el => { const v = el.dataset.v; if (el.classList.contains('on')) { shSet(null); return; } shSet(v === 'off' ? [] : [{ s: S.settings.shPresets[+v].s, e: S.settings.shPresets[+v].e }]); },
  shNew: el => { SHEET.nw = el.dataset.v ? { s: 10, e: 16 } : null; SHEET.re(); $('#sheet').scrollTop = 0; },
  shHr: el => { SHEET.nw[el.dataset.f] = +el.dataset.v; SHEET.re(); },
  shHalf: el => { const f = el.dataset.f + 'm'; SHEET.nw[f] = !SHEET.nw[f]; SHEET.re(); },
  shNewSave: () => { const p = shNw(), P = S.settings.shPresets; if (p.s === p.e) { toast('Start and end are the same'); return; } if (!P.some(x => x.s === p.s && x.e === p.e)) P.push(p); SHEET.nw = null; shSet([{ ...p }]); $('#sheet').scrollTop = 0; },
  shPEdit: () => { SHEET.del = !SHEET.del; SHEET.re(); },
  shPDel: el => { S.settings.shPresets.splice(+el.dataset.v, 1); save(); SHEET.re(); },
  shDone: () => { if (shClashes().length) shFixSheet(); else closeSheet(); },
  shRead: () => { const v = $('#sh-in').value.trim(); if (!v) { toast('Paste your shift code first'); return; } shCheck(shParse(v)); },
  shSave: () => { Object.assign(S.shifts, SHEET.out); save(); sfx('tap'); if (shClashes().length) shFixSheet(); else { closeSheet(); toast('Shifts saved'); } },
  shDel: el => { const k = el.dataset.k, w = shOn(k)[+el.dataset.v]; S.shifts[k] = S.shifts[k].filter(x => rtMin(x.s) !== w.s); if (!S.shifts[k].length) delete S.shifts[k]; save(); refreshSheet(); },
  shFix: () => shFixSheet(),
  shMove: el => { shMoveTo(SHEET.c[+el.dataset.v]); save(); sfx('tap'); refreshSheet(); },
  // Recheck after each move, so two must-dos never land on the same slot
  shMoveAll: () => { let c, n = 0; while ((c = shClashes().find(x => x.to)) && n < 200) { shMoveTo(c); n++; } save(); sfx('tap'); toast(`Moved ${n}`); refreshSheet(); },
  shKeep: el => { const c = SHEET.c[+el.dataset.v], d = dayRec(c.k); (d.rtk ||= {})[c.b.id] = rtTime(c.b, c.k); save(); refreshSheet(); }
};

/* ---------- routine: day view ---------- */
const RT_TXT = { full: 'Done', min: 'Minimum done', miss: 'Missed', next: '', now: 'Now', late: 'Overdue' };
const rtColor = b => 'c' + (Math.max(0, RT().blocks.filter(x => x.name).findIndex(x => x.name === b.name)) % 4);
const rtDo = (b, k, v, label, cls = '') => `<button class="${cls}" data-act="rtMark" data-b="${b.id}" data-k="${k}" data-v="${v}">${label}</button>`;
function rtRow(b, k) {
  const st = rtState(b, k), done = st === 'full' || st === 'min', can = rtCanMark(k);
  return `<div class="ck ${done ? 'done' : ''}">${fatBox(done, `data-act="rtMark" data-b="${b.id}" data-k="${k}" data-v="${done ? '' : 'full'}" ${can ? '' : 'disabled'}`, esc(b.name))}
    <button class="ck-t" data-act="rtSheet" data-b="${b.id}" data-k="${k}"><span class="ck-n">${emo(b.emoji)} ${esc(b.name)}</span><span class="sub">${rtClock(rtMin(rtTime(b, k)))}${st === 'min' ? ', minimum done' : st === 'now' ? ', now' : ''}${st === 'late' ? ' <b class="hc-late">Overdue</b>' : ''}</span></button></div>`;
}
const rtDayView = k => rtItems(k).map(x => x.b ? rtRow(x.b, k) : shRow(x.w)).join('') || `<div class="wkr">Nothing today. The day is yours.</div>`;
VIEWS.routine = () => {
  const r = RT(), t = todayKey();
  if (!r) return `<h1 class="mb">Routine</h1>${lookBanner()}${heroCard('30 days', '', 'Set your must-dos', `<p>Each one gets a time, a length and a small minimum for rough days.</p><button class="hc-m" data-act="rtNew" data-v="1">Use the starter routine</button><button class="hc-q" data-act="rtNew" data-v="">Start blank</button>`)}
    <div class="sub mt" style="text-align:center">The starter has trading, Security+, reading and a weekly review. You can change all of it.</div>`;
  const over = t > rtEnd(), ahead = t < r.start, month = UI.rtView === 'month';
  const y = addDays(t, -1), missed = rtOn(y).filter(b => !rtLog(b, y)).length;
  const sub = over ? `${r.len} days finished` : ahead ? `Starts ${fmtDate(r.start, true)}` : `${rtOn(t).filter(b => rtLog(b, t)).length} of ${rtOn(t).length} done`;
  const head = `<div class="rt-head"><div><h1>${month ? r.len + ' days' : parseKey(t).toLocaleDateString('en-US', { weekday: 'long' })}</h1><div class="sub">${sub}${!over && !ahead && rtOn(t).length && r.free.includes(dow(t)) ? ' · Free day' : ''}</div></div>
    <div class="seg2"><button class="${month ? '' : 'on'}" data-act="rtView" data-v="day">Day</button><button class="${month ? 'on' : ''}" data-act="rtView" data-v="month">${r.len} days</button></div></div>${lookBanner()}${over ? '' : shBanner()}`;
  const foot = `<div class="rt-foot"><button class="btn ghost wide" data-act="shSheet">Add shifts</button><button class="btn ghost" data-act="rtEdit">Edit routine</button><button class="btn ghost" data-act="rtRemind">Calendar alerts</button></div>`;
  if (month) {
    const T = rtTotals();
    return `${head}<div class="sub mt">${T.due ? `${T.kept} of ${T.due} blocks kept` : 'Nothing to count yet'}</div>
      ${S.settings.fx3d ? `<canvas id="tw" width="780" height="940" role="img" aria-label="Tower of your ${r.len} days. ${T.kept} of ${T.due} blocks kept."></canvas><div class="sub tw-h">Drag to spin. Tap a floor to see that day.</div>` : `<div class="card mt">${rtCalendar()}</div>`}
      ${over ? `<button class="btn block mt mb" data-act="rtAgain">Run another ${r.len} days</button>` : ''}
      <button class="btn ghost block mt" data-act="rtDay" data-k="${over ? rtEnd() : ahead ? r.start : t}">Look through your days</button>
      ${T.due ? `<div class="card mt">${Object.entries(T.per).map(([n, p]) => `<div class="list-item"><span class="grow">${esc(n)}</span><b>${p.kept} of ${p.due}</b></div>`).join('')}</div>` : ''}${foot}`;
  }
  if (over) { const T = rtTotals(); return `${head}<div class="mt"></div>${heroCard('Finished', '', `${T.kept} of ${T.due} kept`, `<p>${T.full} full, ${T.min} minimum.</p>${heroBar(T.due ? T.kept / T.due * 100 : 0)}<button class="hc-m" data-act="rtAgain">Run another ${r.len} days</button><button class="hc-q" data-act="rtView" data-v="month">See the whole build</button>`)}${foot}`; }
  if (ahead) { const d = diffDays(t, r.start); return `${head}<div class="mt"></div>${heroCard('Your routine', '', d === 1 ? 'Starts tomorrow' : `Starts in ${d} days`, `<p>This is what ${fmtDate(r.start, true)} looks like. Change anything before then.</p><button class="hc-m" data-act="rtEdit">Edit routine</button>`)}<div class="mt"></div>${rtItems(r.start).map(x => x.b ? rtRow(x.b, r.start) : shRow(x.w)).join('')}${foot}`; }
  return `${head}${missed ? `<button class="rt-y" data-act="rtDay" data-k="${y}">Yesterday: ${missed} not checked off. Last chance today.</button>` : ''}<div class="rt-list">${rtDayView(t)}</div>${foot}`;
};
function rtSheet(bid, k) {
  const re = () => {
    const b = RT().blocks.find(x => x.id === bid), st = rtState(b, k), h = habitById(b.habitId), done = st === 'full' || st === 'min';
    $('#sheet').innerHTML = `<div class="grab"></div><h2>${emo(b.emoji)} ${esc(b.name)}</h2><div class="sub">${fmtDate(k, true)} · ${rtClock(rtMin(rtTime(b, k)))} · ${rtLen(b.mins)}${RT_TXT[st] ? ' · ' + RT_TXT[st] : ''}</div>
      ${rtCanMark(k) ? `<div class="mt">${done ? rtDo(b, k, '', 'Undo', 'btn ghost block') : rtDo(b, k, 'full', 'I did it', 'btn block') + (b.min ? rtDo(b, k, 'min', `Rough day: ${esc(b.min)}`, 'btn ghost block mt') : '')}</div>` : ''}
      ${h ? `<div class="sub mt">Finishing the full block also checks off “${esc(h.name)}”.</div>` : ''}
      ${k >= todayKey() && !done ? `<label class="f">Something came up? Move it, this day only</label><div class="row"><input id="rt-mv" type="time" value="${rtTime(b, k)}"><button class="btn" data-act="rtMove" data-b="${b.id}" data-k="${k}">Move</button></div>` : ''}
      <div class="sheet-actions">${rtLive(b) ? `<button class="btn ghost" data-act="rtBlock" data-b="${b.id}">Edit block</button>` : ''}<button class="btn ghost" data-act="closeSheet">Close</button></div>`;
  };
  openSheet('', { re }); re();
}
/* Everything that happened on one day of the routine */
function rtLogSheet(k0) {
  const re = () => {
    const k = SHEET.k, r = RT(), t = todayKey(), d = S.days[k] || {}, list = rtOn(k), kept = list.filter(b => rtLog(b, k)).length, e = dayEval(k), j = jOn() && d.j || {};
    TW.sel = k; twDraw();
    const when = b => { const x = d.rtd?.[b.id]; return x ? ' at ' + new Date(x).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''; };
    const line = b => { const st = rtState(b, k), done = st === 'full' || st === 'min';
      return `<div class="lg ${st}"><i></i><div class="grow"><b>${esc(b.name)}</b><div class="sub">${st === 'full' ? 'Done' + when(b) : st === 'min' ? `Minimum done${when(b)}` : st === 'miss' ? 'Missed' : `${st === 'late' ? 'Overdue, ' : ''}${rtClock(rtMin(rtTime(b, k)))}`}</div></div>${!done && rtCanMark(k) ? rtDo(b, k, 'full', 'I did it', 'btn sm') : ''}</div>${!done && rtCanMark(k) && b.min ? rtDo(b, k, 'min', `Rough day: ${esc(b.min)}`, 'lg-m') : ''}`; };
    const facts = k > t || k < S.startKey ? [] : [e.has && `${e.done} of ${e.total} habits done`, studyHours(k) > 0 && `${fmtMin(studyHours(k) * 60)} of study`, jOn() && d.mood && `Mood: ${MOODS[d.mood - 1]}`, daySpend(k) > 0 && `Spent ${money(daySpend(k))}`].filter(Boolean);
    $('#sheet').innerHTML = `<div class="grab"></div><div class="row between"><button class="icon-btn" aria-label="Day before" data-act="rtStep" data-v="-1" ${k <= r.start ? 'disabled style="opacity:.3"' : ''}>‹</button><div style="text-align:center"><h2 style="margin:0">${fmtDate(k, true)}</h2><div class="sub">Day ${diffDays(r.start, k) + 1} · ${list.length ? `${kept} of ${list.length} kept` : 'Nothing scheduled'}</div></div><button class="icon-btn" aria-label="Day after" data-act="rtStep" data-v="1" ${k >= rtEnd() ? 'disabled style="opacity:.3"' : ''}>›</button></div>
      <div class="mt">${list.map(line).join('')}</div>
      ${shOn(k).length ? `<div class="sub mt">Work: ${shOn(k).map(shTxt).join(', ')}</div>` : ''}
      ${facts.length ? `<div class="sub mt">${facts.join(' · ')}</div>` : ''}
      ${j.best ? `<div class="lg-j"><span class="sub">Best part</span>${esc(j.best)}</div>` : ''}${j.wrong ? `<div class="lg-j"><span class="sub">What went wrong</span>${esc(j.wrong)}</div>` : ''}
      <div class="sheet-actions">${k <= t && jOn() ? `<button class="btn ghost" data-act="goJournal" data-k="${k}">Open journal</button>` : ''}<button class="btn" data-act="closeSheet">Close</button></div>`;
  };
  openSheet('', { re, k: k0 }); re();
}

/* ---------- 3D tower: one floor per day ----------
   A floor is as wide as the share of blocks kept that day, so misses leave a gap for good. */
const TW = { yaw: 0.6, vel: 0, raf: 0, drag: null, moved: 0, hit: [], sel: null };
const rgb = s => { const m = s.match(/^#(..)(..)(..)$/); return m ? m.slice(1).map(x => parseInt(x, 16)) : [40, 40, 40]; };
function twDraw() {
  const el = $('#tw'); if (!el || !RT()) return;
  const g = el.getContext('2d'), r = RT(), t = todayKey(), cs = Math.cos(TW.yaw), sn = Math.sin(TW.yaw), cp = Math.cos(0.38), sp = Math.sin(0.38);
  const dark = rgb(cssVar('--tw')), hot = rgb(cssVar('--tn')), ghost = rgb(cssVar('--text')), step = 345 / r.len, thick = step * 0.83;
  const mix = (a, b, q) => a.map((v, i) => Math.round(v + (b[i] - v) * q)), css = (c, a = 1) => `rgba(${c.join(',')},${a})`;
  const P = (x, y, z) => { const X = x * cs - z * sn, Z = x * sn + z * cs, f = 1100 / (1100 - Z * cp - y * sp); return [195 + X * f, 402 - (y * cp - Z * sp) * f]; };
  const area = q => q.reduce((a, p, i) => { const n = q[(i + 1) % q.length]; return a + p[0] * n[1] - n[0] * p[1]; }, 0);
  g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 390, 470); g.lineJoin = 'round'; TW.hit = [];
  for (let i = 0; i < r.len; i++) {
    const k = addDays(r.start, i), list = rtOn(k), kept = list.filter(b => rtLog(b, k)).length, any = list.some(b => rtLog(b, k) === 'min');
    const fut = k > t, now = k === t, none = !list.length, share = none || fut ? 1 : kept / list.length, zero = !fut && !now && !none && !kept;
    const h = 16 + 50 * share, a = i * 0.07, ca = Math.cos(a), sa = Math.sin(a), y0 = i * step, y1 = y0 + thick;
    const base = now ? hot : zero || none ? mix(dark, rgb(cssVar('--bg')), 0.62) : any ? mix(dark, [140, 140, 140], 0.38) : dark;
    const poly = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => [x * ca - z * sa, x * sa + z * ca]);
    const lo = poly.map(p => P(p[0], y0, p[1])), hi = poly.map(p => P(p[0], y1, p[1])), top = Math.sign(area(hi)), faces = [];
    const face = (q, fill) => { faces.push(q); g.beginPath(); q.forEach((p, n) => n ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = fut ? css(ghost, 0.3) : fill; g.lineWidth = 0.8; g.stroke(); };
    for (let n = 0; n < 4; n++) {
      const m = (n + 1) % 4, q = [lo[n], lo[m], hi[m], hi[n]]; if (area(q) * top <= 0) continue;
      const dx = hi[m][0] - hi[n][0], dy = hi[m][1] - hi[n][1], lean = clamp(0.5 + dy / (Math.hypot(dx, dy) || 1) * (dx > 0 ? -1 : 1), 0, 1);
      face(q, fut ? css(ghost, 0.04) : css(mix(base, [0, 0, 0], 0.2 + 0.4 * lean)));
    }
    face(hi, fut ? css(ghost, 0.05) : css(mix(base, [255, 255, 255], 0.24)));
    if (!fut) { g.strokeStyle = css(mix(base, [255, 255, 255], 0.42)); g.stroke(); }
    if (TW.sel === k) { g.strokeStyle = cssVar('--tn'); g.lineWidth = 2.5; faces.forEach(q => { g.beginPath(); q.forEach((p, n) => n ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.stroke(); }); }
    TW.hit.push({ k, faces, y: (lo.concat(hi).reduce((s, p) => s + p[1], 0)) / 8, w: h });
  }
}
function twPick(x, y) {
  const inside = q => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const [a, b] = q[i], [d, e] = q[j]; if (b > y !== e > y && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
  for (let i = TW.hit.length - 1; i >= 0; i--) if (TW.hit[i].faces.some(inside)) return TW.hit[i].k;
  const near = TW.hit.filter(h => Math.abs(x - 195) < 110).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
  return near && Math.abs(near.y - y) < 14 ? near.k : null;
}
function twGlide() {
  cancelAnimationFrame(TW.raf); if (!fx3d()) return;
  const go = () => { TW.vel *= 0.95; TW.yaw += TW.vel; twDraw(); if (Math.abs(TW.vel) > 0.0008 && $('#tw')) TW.raf = requestAnimationFrame(go); }; go();
}
function bind3d() {
  document.addEventListener('pointerdown', e => { if (e.target.id !== 'tw') return; TW.drag = e.clientX; TW.moved = 0; TW.vel = 0; cancelAnimationFrame(TW.raf); try { e.target.setPointerCapture(e.pointerId); } catch (x) { } });
  document.addEventListener('pointermove', e => {
    if (TW.drag != null) { const dx = e.clientX - TW.drag; TW.drag = e.clientX; TW.moved += Math.abs(dx); TW.vel = dx * 0.01; TW.yaw += TW.vel; twDraw(); return; }
    const w = e.target.closest?.('.tilt'), el = w?.querySelector('.tilt-in');
    document.querySelectorAll('.tilt-in').forEach(x => { if (x !== el) x.style.transform = ''; });
    if (!el || !fx3d()) return;
    const r = w.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateX(${-y * 8}deg) rotateY(${x * 9}deg)`;
  });
  const end = e => {
    document.querySelectorAll('.tilt-in').forEach(x => x.style.transform = '');
    if (TW.drag == null) return; TW.drag = null;
    if (e.type === 'pointerup' && TW.moved < 8) { const c = $('#tw'); if (!c) return; const r = c.getBoundingClientRect(), k = twPick((e.clientX - r.left) * 390 / r.width, (e.clientY - r.top) * 470 / r.height); if (k) setTimeout(() => { sfx('tap'); rtLogSheet(k); }, 30); }
    else twGlide();
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
}
const lookBanner = () => S.settings.oldTheme ? `<div class="banner look"><span><b>New look.</b> Change it any time in Me.</span><span class="row"><button class="btn sm ghost" data-act="lookOld">Old colors</button><button class="btn sm" data-act="lookOk">Keep it</button></span></div>` : '';

function rtEditSheet() {
  const re = () => {
    const r = RT(), begun = todayKey() >= r.start;
    $('#sheet').innerHTML = `<div class="grab"></div><h2>Edit routine</h2>
      ${begun ? `<div class="sub">Started ${fmtDate(r.start, true)}, ends ${fmtDate(rtEnd(), true)}</div>` : `<label class="f">Start date</label><input type="date" data-bind="rtStart" min="${todayKey()}" value="${r.start}">`}
      <label class="f">Blocks</label><div class="card">${r.blocks.filter(rtLive).sort((a, b) => rtMin(a.time) - rtMin(b.time)).map(b => `<div class="mh" data-act="rtBlock" data-b="${b.id}"><span class="em">${emo(b.emoji)}</span><div class="grow"><div>${esc(b.name)}</div><span class="sub small">${rtClock(rtMin(b.time))} · ${rtLen(b.mins)} · ${b.days.length === 7 ? 'every day' : orderedDows().filter(d => b.days.includes(d)).map(d => DOW[d]).join(' ')}</span></div><span class="muted">›</span></div>`).join('') || '<div class="empty">No blocks yet.</div>'}
        <button class="btn ghost block mt" data-act="rtBlock">＋ Add block</button></div>
      <label class="f">Free days</label><div class="sub mb">Days you keep for people and rest. They're marked on the calendar.</div><div class="daypick">${orderedDows().map(d => `<button class="${r.free.includes(d) ? 'on' : ''}" data-act="rtFree" data-v="${d}">${DOW[d].slice(0, 2)}</button>`).join('')}</div>
      <div class="sheet-actions"><button class="btn danger" data-act="rtDelete">Delete routine</button><button class="btn" data-act="closeSheet">Done</button></div>`;
  };
  openSheet('', { re }); re();
}
function rtBlockSheet(bid) {
  const src = bid ? RT().blocks.find(b => b.id === bid) : null;
  const h = src ? JSON.parse(JSON.stringify(src)) : { id: uid(), name: '', emoji: '🎯', time: '18:00', mins: 30, days: [1, 2, 3, 4, 5], min: '', habitId: '' };
  const re = () => {
    const links = S.habits.filter(x => !x.archivedOn && ['check', 'timer'].includes(x.type));
    $('#sheet').innerHTML = `<div class="grab"></div><h2>${src ? 'Edit block' : 'New block'}</h2>
      <label class="f">Name</label><input data-ed="name" value="${esc(h.name)}" placeholder="e.g. Practice guitar">
      <div class="row"><div class="grow"><label class="f">Time</label><input type="time" data-ed="time" value="${h.time}"></div><div class="grow"><label class="f">Minutes</label><input type="number" inputmode="numeric" data-ed="mins" value="${h.mins}"></div></div>
      <label class="f">Days</label><div class="daypick">${orderedDows().map(d => `<button class="${h.days.includes(d) ? 'on' : ''}" data-act="rtBDay" data-v="${d}">${DOW[d].slice(0, 2)}</button>`).join('')}</div>
      <label class="f">Minimum for a rough day</label><input data-ed="min" value="${esc(h.min)}" placeholder="e.g. 5 minutes">
      <label class="f">Also check off this habit</label><select data-ed="habitId"><option value="">None</option>${links.map(x => `<option value="${x.id}" ${h.habitId === x.id ? 'selected' : ''}>${esc(x.emoji)} ${esc(x.name)}</option>`).join('')}</select>
      <label class="f ico">Icon</label><div class="emoji-grid">${EMOJIS.map(e => `<button class="${h.emoji === e ? 'on' : ''}" data-act="edSet" data-f="emoji" data-v="${e}">${e}</button>`).join('')}</div>
      <div class="sheet-actions">${src ? '<button class="btn danger" data-act="rtBDel">Remove</button>' : '<button class="btn ghost" data-act="rtEdit">Cancel</button>'}<button class="btn" data-act="rtBSave">Save</button></div>`;
  };
  openSheet('', { re, h, src }); re();
}
/* Calendar file with repeating events and alerts. Works with Apple and Google Calendar. */
function rtIcs() {
  const r = RT(), t = todayKey(), first = t > r.start ? t : r.start, D = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const x = s => String(s).replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), p = n => String(n).padStart(2, '0');
  const at = (k, m) => `${addDays(k, Math.floor(m / 1440)).replace(/-/g, '')}T${p(Math.floor(m % 1440 / 60))}${p(m % 60)}00`;
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kaizen//Routine//EN', 'CALSCALE:GREGORIAN'];
  r.blocks.filter(rtLive).forEach(b => {
    let k = first; while (k <= rtEnd() && !b.days.includes(dow(k))) k = addDays(k, 1);
    if (k > rtEnd()) return;
    const s = rtMin(b.time), sh = Math.floor(s / 1440), mv = [];
    for (let q = k; q <= rtEnd(); q = addDays(q, 1)) if (b.days.includes(dow(q)) && S.days[q]?.rtt?.[b.id]) mv.push(q);
    const info = [`SUMMARY:${x(b.emoji + ' ' + b.name)}`, ...(b.min ? [`DESCRIPTION:${x('Rough day? Minimum: ' + b.min)}`] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${x(b.name)}`, 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT'];
    out.push('BEGIN:VEVENT', `UID:${b.id}-${r.start}@daily-cadence`, `DTSTAMP:${stamp}`, `SEQUENCE:${Math.floor(Date.now() / 60000) % 1e8}`, `DTSTART:${at(k, s)}`, `DURATION:PT${b.mins}M`,
      `RRULE:FREQ=WEEKLY;BYDAY=${b.days.map(d => D[(d + sh) % 7]).join(',')};UNTIL=${at(rtEnd(), 1439 + sh * 1440)}`,
      ...mv.map(q => `EXDATE:${at(q, s)}`), ...info);
    mv.forEach(q => out.push('BEGIN:VEVENT', `UID:${b.id}-${q}-moved@daily-cadence`, `DTSTAMP:${stamp}`, `DTSTART:${at(q, rtMin(rtTime(b, q)))}`, `DURATION:PT${b.mins}M`, ...info));
  });
  return out.concat('END:VCALENDAR', '').join('\r\n');
}
async function rtShareIcs() {
  const blob = new Blob([rtIcs()], { type: 'text/calendar' }), name = 'kaizen-routine.ics';
  try {
    const f = new File([blob], name, { type: 'text/calendar' });
    if (navigator.canShare && navigator.canShare({ files: [f] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) { await navigator.share({ files: [f] }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const ACT_RT = {
  rtNew: el => { rtCreate(!!el.dataset.v); save(); render(false); rtEditSheet(); },
  rtDay: el => rtLogSheet(el.dataset.k),
  rtStep: el => { SHEET.k = addDays(SHEET.k, +el.dataset.v); SHEET.re(); },
  rtView: el => { UI.rtView = el.dataset.v; render(false); window.scrollTo(0, 0); if (UI.rtView === 'month') { TW.vel = 0.035; twGlide(); } },
  lookOld: () => { S.settings.theme = S.settings.oldTheme; S.settings.oldTheme = null; save(); applyTheme(); render(); },
  lookOk: () => { S.settings.oldTheme = null; save(); render(); },
  rtMark: el => rtMark(RT().blocks.find(b => b.id === el.dataset.b), el.dataset.k, el.dataset.v || null, el),
  rtSheet: el => rtSheet(el.dataset.b, el.dataset.k),
  rtMove: el => { const v = $('#rt-mv').value, k = el.dataset.k, b = RT().blocks.find(x => x.id === el.dataset.b); if (!v) return; const d = dayRec(k); d.rtt ||= {}; if (v === b.time) delete d.rtt[b.id]; else d.rtt[b.id] = v; save(); sfx('tap'); closeSheet(); toast(`Moved to ${rtClock(rtMin(v))}`); },
  rtEdit: () => rtEditSheet(),
  rtBlock: el => rtBlockSheet(el.dataset.b),
  rtFree: el => { const d = +el.dataset.v, r = RT(); r.free = r.free.includes(d) ? r.free.filter(x => x !== d) : [...r.free, d]; save(); refreshSheet(); },
  rtBDay: el => { readEd(); const d = +el.dataset.v, h = SHEET.h; h.days = h.days.includes(d) ? h.days.filter(x => x !== d) : [...h.days, d]; refreshSheet(); },
  rtBSave: () => {
    readEd(); const { h, src } = SHEET, r = RT(), t = todayKey();
    h.name = h.name.trim(); h.min = h.min.trim(); h.mins = clamp(Math.round(+h.mins) || 30, 1, 720);
    if (!h.name) { toast('Give it a name'); return; }
    if (!h.time) { toast('Pick a time'); return; }
    if (!h.days.length) { toast('Pick at least one day'); return; }
    if (!src) r.blocks.push({ ...h, from: t > r.start ? t : r.start });
    else if (src.from < t && src.days.slice().sort().join() !== h.days.slice().sort().join()) {
      // Changing days only affects today onward, so past days keep their record.
      const id = uid(), d = S.days[t]; src.to = t; r.blocks.push({ ...h, id, from: t });
      for (const f of ['rt', 'rtt', 'rtp', 'rtd']) if (d?.[f]?.[src.id]) { d[f][id] = d[f][src.id]; delete d[f][src.id]; }
    } else Object.assign(src, h);
    save(); rtEditSheet(); toast('Saved');
  },
  rtBDel: () => { const { src } = SHEET, r = RT(), t = todayKey(); if (!confirm(`Remove "${src.name}" from today on?`)) return; if (src.from < t) src.to = t; else r.blocks = r.blocks.filter(b => b.id !== src.id); save(); rtEditSheet(); },
  rtDelete: () => { if (!confirm('Delete this routine and its calendar? Your habits and notes stay.')) return; S.routine = null; Object.values(S.days).forEach(d => { delete d.rt; delete d.rtt; delete d.rtp; delete d.rtd; delete d.rtk; }); save(); closeSheet(); },
  rtAgain: () => { const r = RT(), start = rtNextMonday(); r.blocks = r.blocks.filter(rtLive); r.start = start; r.blocks.forEach(b => b.from = start); save(); render(false); toast(`Next round starts ${fmtDate(start, true)}`); },
  rtRemind: () => openSheet(`<h2>Calendar alerts</h2><div class="sub mb">This makes a calendar file with every block in your routine.</div>
    <div class="card"><b>On your Mac</b><div class="sub" style="line-height:1.5">Open the file and add it to Calendar. If iCloud Calendar is on, the alerts reach your iPhone too.</div></div>
    <div class="card"><b>From your iPhone</b><div class="sub" style="line-height:1.5">Pick Calendar if it's offered, or AirDrop the file to your Mac and open it there.</div></div>
    <div class="sub">Changed your times? Delete the old events, then add the new file.</div>
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Close</button><button class="btn" data-act="rtIcs">Get calendar file</button></div>`),
  rtIcs: () => rtShareIcs()
};

/* ---------- ME (settings) ---------- */
VIEWS.me = () => {
  const s = S.settings, li = levelInfo();
  const ACTIVE = S.habits.filter(h => !h.archivedOn);
  return `<h1>Me</h1><div class="mt"></div>${heroCard(s.name ? esc(s.name) : 'Your rank', `Level ${li.L}`, li.rank, `<p>${li.into} of ${li.need} XP to the next level</p>${heroBar(li.into / li.need * 100)}`)}
    <h2>Profile</h2><div class="card"><label class="f" style="margin-top:0">Your name</label><input data-bind="set" data-f="name" value="${esc(s.name)}" placeholder="Name"></div>
    <h2>Habits</h2><div class="card">${ACTIVE.map((h, i) => `<div class="mh ${TIER[h.tier].cls}"><span class="em">${emo(h.emoji)}</span><div class="grow"><div>${esc(h.name)}</div>${h.tier === 'extra' ? '<span class="tag">Bonus</span> ' : ''}<span class="sub small">${TYPES.find(x => x.id === h.type).name} · ${h.schedule?.kind === 'days' ? h.schedule.days.map(d => DOW[d]).join(' ') : h.schedule?.kind === 'weekly' ? h.schedule.times + '×/wk' : 'daily'}</span></div>
      <button class="icon-btn" data-act="moveH" data-h="${h.id}" data-d="-1" ${i === 0 ? 'style="opacity:.3"' : ''}>↑</button><button class="icon-btn" data-act="moveH" data-h="${h.id}" data-d="1">↓</button><button class="icon-btn" data-act="editHabit" data-h="${h.id}">✎</button></div>`).join('') || '<div class="empty">No habits.</div>'}
      <button class="btn ghost block mt" data-act="editHabit">＋ Add habit</button>
      ${S.habits.some(h => h.archivedOn) ? `<div class="sub mt">Archived</div>${S.habits.filter(h => h.archivedOn).map(h => `<div class="mh"><span class="em">${emo(h.emoji)}</span><span class="grow muted">${esc(h.name)}</span><button class="btn ghost sm" data-act="unarchive" data-h="${h.id}">Restore</button></div>`).join('')}` : ''}</div>
    <h2>Appearance</h2><div class="card"><div class="themes">${THEMES.filter(t => t.nu).map(t => `<button class="${s.theme === t.id ? 'on' : ''}" data-act="theme" data-v="${t.id}"><span class="sw" style="background:${t.c}"></span>${t.name}</button>`).join('')}</div><label class="f">Original colors</label><div class="themes">${THEMES.filter(t => !t.nu).map(t => `<button class="${s.theme === t.id ? 'on' : ''}" data-act="theme" data-v="${t.id}"><span class="sw" style="background:${t.c}"></span>${t.name}</button>`).join('')}</div>
      ${THEMES.find(t => t.id === s.theme)?.nu ? '' : `<label class="f">Mode</label><div class="seg">${['dark', 'light', 'auto'].map(m => `<button class="${s.mode === m ? 'on' : ''}" data-act="mode" data-v="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>`}
      <div class="set-row mt"><div><div class="sl">3D effects</div><div class="ss">The spinning 30-day tower. Off shows a flat calendar.</div></div><button class="toggle ${s.fx3d ? 'on' : ''}" data-act="setToggle" data-f="fx3d" aria-label="3D effects"></button></div></div>
    <h2>Sound & nudges</h2><div class="card">
      <div class="set-row"><div><div class="sl">Sound effects</div><div class="ss">Plays when you check something off. iPhone silent switch mutes them.</div></div><button class="toggle ${s.sound ? 'on' : ''}" data-act="setToggle" data-f="sound"></button></div>
      <div class="row wrap" style="gap:6px;padding:6px 0 10px"><button class="chip" data-act="testSound" data-v="critical">▶ Check</button><button class="chip" data-act="testSound" data-v="win">▶ Win</button><button class="chip" data-act="testSound" data-v="level">▶ Level up</button></div>
      <div class="set-row"><div><div class="sl">In-app nudges</div><div class="ss">Banners for streak risk, time left, budget, reviews</div></div><button class="toggle ${s.nudges ? 'on' : ''}" data-act="setToggle" data-f="nudges"></button></div>
      <div class="set-row"><div><div class="sl">iPhone reminders</div><div class="ss">Get real notifications with the Shortcuts app</div></div><button class="btn ghost sm" data-act="reminderHelp">Set up</button></div></div>
    <h2>Rules</h2><div class="card">
      <div class="set-row"><div><div class="sl">Work shifts</div><div class="ss">Tap in your schedule. Days with a shift count as work days.</div></div><button class="btn ghost sm" data-act="shSheet">Open</button></div>
      <div class="set-row"><div><div class="sl">Work-day rule</div><div class="ss">On work days, this % of your habits is enough</div></div><div class="stepper"><button data-act="workPct" data-v="-5">−</button><span class="val">${s.workPct}%</span><button data-act="workPct" data-v="5">+</button></div></div>
      <div class="set-row" style="display:block"><div class="sl">Usual work days</div><div class="ss" style="margin-bottom:8px">Auto-marks these as work days (you can still flip any day)</div><div class="daypick">${orderedDows().map(d => `<button class="${s.workDays.includes(d) ? 'on' : ''}" data-act="workDay" data-v="${d}">${DOW[d].slice(0, 2)}</button>`).join('')}</div></div>
      <div class="set-row"><div><div class="sl">Day resets at</div><div class="ss">Up late? Before this time still counts as yesterday</div></div><select data-bind="set" data-f="rollover" style="width:110px">${[0, 1, 2, 3, 4, 5, 6].map(h => `<option value="${h}" ${s.rollover === h ? 'selected' : ''}>${h === 0 ? 'Midnight' : h + ':00 AM'}</option>`).join('')}</select></div>
      <div class="set-row"><div><div class="sl">Week starts on</div></div><div class="seg" style="width:150px"><button class="${s.weekStart === 1 ? 'on' : ''}" data-act="weekStart" data-v="1">Mon</button><button class="${s.weekStart === 0 ? 'on' : ''}" data-act="weekStart" data-v="0">Sun</button></div></div>
      <div class="set-row"><div><div class="sl">Spending limit (optional)</div><div class="ss">A fixed monthly cap. Warns you at 80% and when over.</div></div><input type="number" inputmode="decimal" data-bind="budget" value="${s.budget || ''}" placeholder="$0" style="width:110px"></div>
      <div class="set-row"><div><div class="sl">Ranks & XP</div><div class="ss">See every rank and how XP works</div></div><button class="btn ghost sm" data-act="ranks">View</button></div></div>
    <h2>Journal</h2><div class="card"><div class="set-row"><div><div class="sl">Journal tab</div><div class="ss">Mood, sleep, caffeine and daily notes. Old entries stay saved while it's off.</div></div><button class="toggle ${s.journal ? 'on' : ''}" data-act="setToggle" data-f="journal" aria-label="Journal tab"></button></div></div>
    ${s.journal ? `<h2>Caffeine presets</h2><div class="card">${s.caffeinePresets.map((p, i) => `<div class="list-item"><span class="grow">${esc(p.label)}</span><span>${p.mg} mg</span><button class="x" data-act="rmPreset" data-i="${i}">✕</button></div>`).join('')}
      <div class="row mt"><input id="cp-l" placeholder="Name"><input id="cp-mg" type="number" inputmode="numeric" placeholder="mg" style="width:90px"><button class="btn sm" data-act="addPreset">Add</button></div></div>` : ''}
    <h2>Privacy</h2><div class="card"><div class="set-row"><div><div class="sl">PIN lock</div><div class="ss">${s.pin ? 'On — asks for your PIN when you open the app' : 'Off'}</div></div><button class="btn ghost sm" data-act="pinSetup">${s.pin ? 'Change / remove' : 'Set PIN'}</button></div>
      <div class="sub mt">Your data never leaves this device. A PIN is a privacy screen (it keeps people from scrolling through your notes), not encryption.</div></div>
    <h2>Backup</h2><div class="card"><div class="sub mb">Data lives on this device only. Export a backup to move it to your laptop or a new phone, or just to stay safe.${s.lastBackup ? ' Last backup: ' + fmtDate(s.lastBackup.slice(0, 10), true) + '.' : ''}</div>
      <div class="row"><button class="btn grow" data-act="export">Export backup</button><button class="btn ghost grow" data-act="import">Import backup</button></div><input type="file" id="import-file" accept=".json,application/json" class="hidden"></div>
    <h2>Danger zone</h2><div class="card"><button class="btn danger block" data-act="resetAll">Erase everything</button></div>
    <div class="sub" style="text-align:center;margin:20px 0">Kaizen v3.0 · made for consistency</div>`;
};
function ranksSheet() {
  const li = levelInfo(), H = history();
  openSheet(`<h2>Ranks</h2><div class="sub mb">Earn XP every time you complete something. Your rank rises with your level. The top rank also needs a long streak.</div>
    <div class="card ladder">${RANKS.map((r, i) => { const nx = RANKS[i + 1]; const cur = li.rank === r.name; const locked = li.L < r.lv || (r.streak && H.streak < r.streak);
      return `<div class="${cur ? 'cur' : locked ? 'locked' : ''}"><span>${cur ? '▶ ' : ''}${r.name}</span><span>Lv ${r.lv}${nx ? '–' + (nx.lv - 1) : '+'}${r.streak ? ' + ' + r.streak + '-day streak' : ''}</span></div>`; }).join('')}</div>
    <div class="card"><h3>XP</h3><div class="list-item"><span class="grow">Habit done</span><b>10 to 30</b></div><div class="list-item"><span class="grow">Weekly habit check-in</span><b>15</b></div><div class="list-item"><span class="grow">Day that counts</span><b>+50</b></div><div class="list-item"><span class="grow">Full clear (every habit)</span><b>+25</b></div>${jOn() ? '<div class="list-item"><span class="grow">Journal written</span><b>+10</b></div>' : ''}<div class="list-item"><span class="grow">To-do done</span><b>5</b></div><div class="list-item"><span class="grow">Goal achieved</span><b>100</b></div></div>
    <div class="card"><h3>Your streak</h3><div class="sub">Finish your habits and the day counts. On work days, ${S.settings.workPct}% is enough. If you miss a day, finish everything the next day and your streak survives.</div></div>
    <div class="sheet-actions"><button class="btn" data-act="closeSheet">Got it</button></div>`);
}
function reminderSheet() {
  openSheet(`<h2>iPhone reminders</h2><div class="sub mb">Web apps on iPhone can't schedule notifications by themselves, so use the built-in Shortcuts app. Takes about 2 minutes:</div>
    <div class="card"><b>Evening check-in</b><ol style="padding-left:18px;line-height:1.6;font-size:14px;margin:8px 0 0">
      <li>Open the <b>Shortcuts</b> app → <b>Automation</b> tab → <b>＋</b> (or New Automation).</li>
      <li>Choose <b>Time of Day</b>, pick a time like <b>8:00 PM</b>, set <b>Daily</b>, and choose <b>Run Immediately</b>.</li>
      <li>Tap <b>New Blank Automation</b> → <b>Add Action</b> → search <b>Show Notification</b>.</li>
      <li>Type your message, e.g. <i>"Kaizen: finish your Critical habits "</i>. Tap <b>Done</b>.</li></ol></div>
    <div class="card"><b>Ideas</b><div class="sub" style="line-height:1.6">• Morning (8:30 AM): "Wake-up check + today's focus"<br>• Midday: "30 min of cyber yet?"<br>• Night (10 PM): "Check off habits + log spending"<br>• Sunday evening: "Weekly review time"</div></div>
    <div class="card"><b>Alternative:</b> <span class="sub">In the <b>Reminders</b> app, create a repeating reminder and paste the app link in its URL field:</span><div class="row mt"><input readonly value="${esc(location.href.split('#')[0])}"><button class="btn sm" data-act="copyLink">Copy</button></div></div>
    <div class="sheet-actions"><button class="btn" data-act="closeSheet">Done</button></div>`);
}

/* ---------- PIN ---------- */
async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(salt + ':' + pin);
  if (crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', data); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  let h = 5381; for (const c of data) h = ((h << 5) + h + c) >>> 0; return 'x' + h.toString(16);
}
let LOCK = { entry: '', mode: 'unlock', first: null, cb: null };
function showLock(mode = 'unlock', cb = null) {
  LOCK = { entry: '', mode, first: null, cb };
  drawLock(); $('#lock').classList.remove('hidden');
}
function drawLock(msg) {
  const title = LOCK.mode === 'unlock' ? 'Enter PIN' : LOCK.first == null ? 'Choose a 4-digit PIN' : 'Confirm PIN';
  $('#lock').innerHTML = `<div style="font-size:40px"></div><div style="font-weight:700;font-size:18px">${msg || title}</div>
    <div class="dots" id="lock-dots">${[0, 1, 2, 3].map(i => `<i class="${i < LOCK.entry.length ? 'f' : ''}"></i>`).join('')}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-pin="${n}">${n}</button>`).join('')}<button data-pin="c" style="font-size:14px">${LOCK.mode === 'unlock' ? '' : 'Cancel'}</button><button data-pin="0">0</button><button data-pin="b">⌫</button></div>`;
}
async function pinPress(v) {
  if (v === 'b') { LOCK.entry = LOCK.entry.slice(0, -1); return drawLock(); }
  if (v === 'c') { if (LOCK.mode !== 'unlock') { $('#lock').classList.add('hidden'); } return; }
  if (LOCK.entry.length >= 4) return;
  LOCK.entry += v; sfx('tap'); drawLock();
  if (LOCK.entry.length < 4) return;
  const e = LOCK.entry;
  if (LOCK.mode === 'unlock') {
    if (await hashPin(e, S.settings.pinSalt) === S.settings.pin) { $('#lock').classList.add('hidden'); LOCKED = false; }
    else { LOCK.entry = ''; drawLock('Wrong PIN'); $('#lock-dots').classList.add('shake'); }
  } else {
    if (LOCK.first == null) { LOCK.first = e; LOCK.entry = ''; drawLock(); }
    else if (LOCK.first === e) {
      S.settings.pinSalt = uid(); S.settings.pin = await hashPin(e, S.settings.pinSalt); save();
      $('#lock').classList.add('hidden'); toast('PIN set'); render();
    } else { LOCK.first = null; LOCK.entry = ''; drawLock("PINs didn't match — try again"); }
  }
}
let LOCKED = false, hiddenAt = 0;

/* ---------- backup ---------- */
async function exportData() {
  const t = todayKey();
  S.settings.lastBackup = new Date().toISOString();
  const blob = new Blob([JSON.stringify({ app: 'daily-cadence', version: 1, exported: new Date().toISOString(), data: S }, null, 1)], { type: 'application/json' });
  const name = `kaizen-backup-${t}.json`;
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Kaizen backup' }); save(); toast('Backup exported'); render(); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  save(); toast('Backup downloaded'); render();
}
function importData(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const j = JSON.parse(r.result); const data = j.data || j;
      if (!data.settings || !Array.isArray(data.habits) || typeof data.days !== 'object') throw new Error('bad');
      if (!confirm(`Replace everything on this device with the backup from ${(j.exported || '').slice(0, 10) || 'file'}? (${data.habits.length} habits, ${Object.keys(data.days).length} days)`)) return;
      S = data; load2(); save(); applyTheme(); UI.date = todayKey(); render(false); toast('Backup restored');
    } catch (e) { toast('That file is not a Kaizen backup.'); }
  };
  r.readAsText(file);
}
function load2() { const d = defaults(); newLook(); S.settings = { ...d.settings, ...S.settings }; for (const k of ['habits', 'todos', 'goals', 'acc', 'income', 'savings']) if (!Array.isArray(S[k])) S[k] = []; for (const k of ['days', 'reviews', 'shifts']) if (!S[k]) S[k] = {}; if (!S.startKey) S.startKey = todayKey(); S.settings.simpleFrom ||= todayKey(); }

/* =========================================================
   ACTIONS (event delegation)
   ========================================================= */
const ctxK = el => el.dataset.k || UI.date || todayKey();
const ACT = {
  ...ACT_RT, ...ACT_SH,
  tab: el => { UI.tab = el.dataset.tab; if (SHEET) closeSheet(); render(false); window.scrollTo(0, 0); },
  closeSheet: () => closeSheet(),
  pickDay: el => { UI.date = el.dataset.k; if (!el.dataset.stay) { } render(); },
  weekNav: el => { UI.date = addDays(UI.date || todayKey(), +el.dataset.d); render(); },
  goDay: el => { UI.date = el.dataset.k; UI.tab = 'today'; render(false); window.scrollTo(0, 0); },
  goJournal: el => { UI.date = el.dataset.k; UI.tab = 'journal'; closeSheet(); window.scrollTo(0, 0); },
  jDay: el => { const n = addDays(UI.date || todayKey(), +el.dataset.d); if (n > todayKey()) return; UI.date = n; render(false); },
  hCheck: el => habitCheck(habitById(el.dataset.h), ctxK(el), el),
  toggle: el => { const h = habitById(el.dataset.h), k = ctxK(el); setHabitVal(h, k, !hRec(h, k)?.v, el); },
  inc: el => { const h = habitById(el.dataset.h), k = ctxK(el); setHabitVal(h, k, (hRec(h, k)?.v || 0) + 1, el); },
  dec: el => { const h = habitById(el.dataset.h), k = ctxK(el); setHabitVal(h, k, Math.max(0, (hRec(h, k)?.v || 0) - 1), el); },
  timer: el => toggleTimer(habitById(el.dataset.h), ctxK(el), el),
  addMin: el => { const h = habitById(el.dataset.h), k = ctxK(el); setHabitVal(h, k, (hRec(h, k)?.v || 0) + +el.dataset.v, el); },
  avoidOk: el => { const h = habitById(el.dataset.h), k = ctxK(el); setHabitVal(h, k, hRec(h, k)?.v === true ? null : true, el); },
  avoidNo: el => {
    const h = habitById(el.dataset.h), k = ctxK(el);
    if (hRec(h, k)?.v === false) { if (h.trackSpend && slipSpend(k)) { toast('Remove the spending entries in Money to undo.'); return; } setHabitVal(h, k, null, el); return; }
    if (h.trackSpend) { spendSheet(k, h.id); return; }
    const before = snap(k); hSet(h, k, { v: false }); afterChange(before, k, { sound: 'slip' });
  },
  setScale: el => { const h = habitById(el.dataset.h); setHabitVal(h, el.dataset.k, el.dataset.v === '' ? null : +el.dataset.v, el); },
  habitSheet: el => habitSheet(el.dataset.h, ctxK(el)),
  work: el => { const k = ctxK(el), before = snap(k); dayRec(k).work = !isWorkDay(k); afterChange(before, k, { sound: 'tap' }); },
  useToken: el => { const k = el.dataset.k; if (!confirm(`Use a repair token on ${fmtDate(k, true)}?`)) return; dayRec(k).repair = 'token'; save(); sfx('win'); toast('Streak repaired'); render(); },
  openReview: () => { UI.tab = 'stats'; UI.statsTab = 'review'; UI.reviewWeek = null; render(false); window.scrollTo(0, 0); },
  ranks: () => ranksSheet(),
  // spending
  spendSheet: el => spendSheet(el.dataset.k),
  saveSpend: el => { const amt = parseFloat($('#sp-amt').value); if (!(amt > 0)) { toast('Enter an amount'); return; } const k = $('#sp-date').value || todayKey(), desc = $('#sp-desc').value.trim(); if (k > todayKey()) { toast('Pick today or earlier'); return; } SHEET = null; $('#sheet').classList.add('hidden'); $('#sheet-backdrop').classList.add('hidden'); addSpend(k, amt, desc, el.dataset.v); },
  spCat: el => { const k = el.dataset.k, x = S.days[k].spend.find(v => v.id === el.dataset.id), before = snap(k); x.cat = x.cat === 'need' ? 'extra' : 'need'; syncSpendHabits(k); afterChange(before, k, { sound: 'tap' }); },
  // money in
  inSheet: () => inSheet(),
  inKind: el => { SHEET.kind = el.dataset.v; SHEET.re(); },
  inSave: () => {
    const v = id => Math.max(0, Math.round((parseFloat($(id)?.value) || 0) * 100) / 100), kind = SHEET.kind, date = $('#in-date').value || todayKey();
    const cash = kind === 'tips' ? v('#in-cash') : 0, card = kind === 'tips' ? v('#in-card') : 0, amt = kind === 'tips' ? Math.round((cash + card) * 100) / 100 : v('#in-amt');
    if (!amt) { toast('Enter an amount'); return; } if (date > todayKey()) { toast('Pick today or earlier'); return; }
    S.income.push({ id: uid(), date, kind, cash, card, amt, split: { ...S.settings.split } });
    save(); sfx('important'); closeSheet(); toast(`${money(amt)} added`);
  },
  inDel: el => { const x = S.income.find(v => v.id === el.dataset.id); if (!confirm(`Remove ${money(x.amt)} from ${fmtDate(x.date, true)}?`)) return; S.income = S.income.filter(v => v !== x); save(); render(); },
  splitSheet: () => splitSheet(),
  splitStep: el => { const h = SHEET.sp, f = el.dataset.f, v = h[f] + +el.dataset.v; if (v < 0 || v + h[f === 'need' ? 'extra' : 'need'] > 100) return; h[f] = v; SHEET.re(); },
  splitSave: () => { S.settings.split = { ...SHEET.sp }; const mk = monthKey(todayKey()); S.income.filter(x => x.date.startsWith(mk)).forEach(x => x.split = { ...SHEET.sp }); save(); closeSheet(); toast('Budget updated'); },
  svEdit: el => svSheet(el.dataset.id),
  svSave: el => {
    const name = $('#sv-name').value.trim(), target = parseFloat($('#sv-target').value), start = Math.max(0, parseFloat($('#sv-start').value) || 0);
    if (!name) { toast('Name it'); return; } if (!(target > 0)) { toast('Enter how much you need'); return; }
    const g = S.savings.find(x => x.id === el.dataset.id); if (g) Object.assign(g, { name, target, start }); else S.savings.push({ id: uid(), name, target, start, put: 0 });
    save(); closeSheet();
  },
  svDel: el => { if (!confirm('Delete this savings goal? Money you moved into it goes back to set aside.')) return; S.savings = S.savings.filter(x => x.id !== el.dataset.id); save(); closeSheet(); },
  svAdd: el => svAddSheet(el.dataset.id),
  svPut: el => {
    const g = S.savings.find(x => x.id === el.dataset.id), v = Math.round((parseFloat($('#sv-put').value) || 0) * 100) / 100, was = svHas(g);
    if (!(v > 0)) { toast('Enter an amount'); return; } if (v > svPot() + 0.004) { toast(`You have ${money(svPot())} set aside`); return; }
    g.put += v; save(); if (was < g.target && svHas(g) >= g.target) { sfx('win'); confetti(); toast(`${g.name}: goal reached!`, 'lvl'); } else sfx('important'); closeSheet();
  },
  rmSpend: el => { const k = el.dataset.k, d = S.days[k]; if (!d?.spend) return; const before = snap(k); d.spend = d.spend.filter(x => x.id !== el.dataset.id); syncSpendHabits(k); afterChange(before, k, { sound: 'undo' }); },
  // journal
  jPick: el => { const k = el.dataset.k, f = el.dataset.f, d = dayRec(k), v = +el.dataset.v; d[f] = d[f] === v ? null : v; sfx('tap'); save(); render(); },
  jStep: el => {
    const k = el.dataset.k, f = el.dataset.f, d = dayRec(k), st = +el.dataset.v;
    const base = f === 'sleep' ? 7 : f === 'workHours' ? 8 : 0;
    d[f] = d[f] == null ? (f === 'studyExtra' ? Math.max(0, st) : base) : Math.max(0, d[f] + st);
    if (f === 'sleep') d[f] = Math.min(16, d[f]);
    sfx('tap'); save(); render();
  },
  addCaf: el => { const p = S.settings.caffeinePresets[+el.dataset.i], d = dayRec(el.dataset.k); (d.caf ||= []).push({ id: uid(), label: p.label, mg: p.mg }); sfx('tap'); save(); render(); },
  customCaf: el => { const v = prompt('Caffeine amount (mg)?'); const mg = parseInt(v); if (!(mg > 0)) return; const d = dayRec(el.dataset.k); (d.caf ||= []).push({ id: uid(), label: 'Custom', mg }); save(); render(); },
  rmCaf: el => { const d = S.days[el.dataset.k]; d.caf = (d.caf || []).filter(x => x.id !== el.dataset.id); save(); render(); },
  search: () => searchSheet(), onThisDay: () => onThisDaySheet(),
  // stats
  statsTab: el => { UI.statsTab = el.dataset.v; render(); },
  range: el => { UI.range = +el.dataset.v; render(); },
  barWeek: el => { UI.barWeek = addDays(UI.barWeek, +el.dataset.d); render(); },
  month: el => { const [y, m] = UI.month.split('-').map(Number); const d = new Date(y, m - 1 + +el.dataset.d, 1); UI.month = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); render(); },
  revWeek: el => { UI.reviewWeek = addDays(UI.reviewWeek, +el.dataset.d); render(); },
  reviewDone: el => { const w = el.dataset.w; S.reviews[w] ||= {}; S.reviews[w].done = !S.reviews[w].done; if (S.reviews[w].done) { sfx('win'); toast('Weekly review done'); } save(); render(); },
  // plan
  planTodos: () => { UI.tab = 'plan'; UI.planTab = 'todos'; render(false); window.scrollTo(0, 0); },
  planTab: el => { UI.planTab = el.dataset.v; render(); },
  editAcc: el => accSheet(el.dataset.id),
  saveAcc: el => {
    const text = $('#ac-text').value.trim(), date = $('#ac-date').value || todayKey();
    if (!text) { toast('Say what you did'); return; } if (date > todayKey()) { toast('Pick today or earlier'); return; }
    const x = S.acc.find(a => a.id === el.dataset.id);
    if (x) Object.assign(x, { text, date }); else { S.acc.push({ id: uid(), text, date }); sfx('win'); confetti(); }
    save(); closeSheet();
  },
  delAcc: el => { if (!confirm('Delete this accomplishment?')) return; S.acc = S.acc.filter(a => a.id !== el.dataset.id); save(); closeSheet(); },
  todoAdd: () => { const i = $('#todo-in'), text = i.value.trim(); if (!text) return; S.todos.push({ id: uid(), text, done: false, created: Date.now(), due: $('#todo-due').value || '' }); save(); render(); setTimeout(() => $('#todo-in')?.focus(), 50); },
  todoToggle: el => { const x = S.todos.find(t => t.id === el.dataset.id); const L = levelInfo().L; x.done = !x.done; x.doneAt = Date.now(); save(); if (x.done) { sfx('todo'); const r = el.getBoundingClientRect(); burst(r.left + 13, r.top + 13, cssVar('--accent'), 10); } else sfx('undo'); if (levelInfo().L > L) { sfx('level'); toast('Level ' + levelInfo().L + '!', 'lvl'); } render(); },
  todoDel: el => { S.todos = S.todos.filter(t => t.id !== el.dataset.id); save(); render(); },
  toggleDoneTodos: () => { UI.showDoneTodos = !UI.showDoneTodos; render(); },
  editGoal: el => goalSheet(el.dataset.id),
  saveGoal: el => {
    const name = $('#g-name').value.trim(); if (!name) { toast('Name your goal'); return; }
    let g = S.goals.find(x => x.id === el.dataset.id);
    if (!g) { g = { id: uid(), done: false, created: todayKey() }; S.goals.push(g); }
    g.name = name; g.deadline = $('#g-dl').value; g.notes = $('#g-notes').value.trim(); save(); closeSheet();
  },
  delGoal: el => { if (!confirm('Delete this goal? Linked habits stay.')) return; S.goals = S.goals.filter(g => g.id !== el.dataset.id); S.habits.forEach(h => { if (h.goalId === el.dataset.id) h.goalId = ''; }); save(); closeSheet(); },
  goalDone: el => { const g = S.goals.find(x => x.id === el.dataset.id); g.done = true; g.doneOn = todayKey(); save(); sfx('level'); confetti(70); toast(`Goal achieved: ${g.name}! +100 XP`, 'lvl'); render(); },
  goalUndone: el => { const g = S.goals.find(x => x.id === el.dataset.id); g.done = false; save(); closeSheet(); },
  // habit editor
  editHabit: el => editHabit(el.dataset.h),
  edSet: el => { const c = SHEET; readEd(); c.h[el.dataset.f] = el.dataset.v; if (el.dataset.f === 'type') { c.h.target = el.dataset.v === 'timer' ? 30 : el.dataset.v === 'count' ? 8 : 1; } c.re(); },
  edToggle: el => { const c = SHEET; readEd(); c.h[el.dataset.f] = !c.h[el.dataset.f]; c.re(); },
  edBonus: () => { readEd(); const h = SHEET.h; h.tier = h.tier === 'extra' ? 'important' : 'extra'; SHEET.re(); },
  edSch: el => { readEd(); SHEET.h.schedule.kind = el.dataset.v; if (el.dataset.v === 'days' && !SHEET.h.schedule.days.length) SHEET.h.schedule.days = [1, 3, 5]; SHEET.re(); },
  edDay: el => { readEd(); const d = +el.dataset.v, a = SHEET.h.schedule.days; SHEET.h.schedule.days = a.includes(d) ? a.filter(x => x !== d) : [...a, d]; SHEET.re(); },
  edTimes: el => { readEd(); const s = SHEET.h.schedule; s.times = clamp((s.times || 3) + +el.dataset.v, 1, 6); SHEET.re(); },
  edSave: () => {
    readEd(); const { h, src } = SHEET;
    if (!h.name.trim()) { toast('Give it a name'); return; }
    h.name = h.name.trim(); h.target = Math.max(1, +h.target || 1);
    if (h.type === 'scale') h.target = clamp(h.target, 1, 10);
    if (h.schedule.kind === 'days' && !h.schedule.days.length) { toast('Pick at least one day'); return; }
    if (src) Object.assign(src, h); else S.habits.push(h);
    save(); closeSheet(); toast(src ? 'Saved' : 'Habit added');
  },
  edArchive: () => { const { src } = SHEET; src.archivedOn = todayKey(); if (S.timer?.hid === src.id) S.timer = null; save(); closeSheet(); toast('Archived — restore it from Me'); },
  edDelete: () => { const { src } = SHEET; if (!confirm(`Delete "${src.name}" and all its history?`)) return; S.habits = S.habits.filter(x => x.id !== src.id); Object.values(S.days).forEach(d => { if (d.h) delete d.h[src.id]; }); if (S.timer?.hid === src.id) S.timer = null; save(); closeSheet(); },
  unarchive: el => { const h = habitById(el.dataset.h); delete h.archivedOn; save(); render(); },
  moveH: el => { const i = S.habits.findIndex(h => h.id === el.dataset.h), j = i + +el.dataset.d; if (j < 0 || j >= S.habits.length) return; [S.habits[i], S.habits[j]] = [S.habits[j], S.habits[i]]; save(); render(); },
  // settings
  theme: el => { S.settings.theme = el.dataset.v; save(); applyTheme(); render(); },
  mode: el => { S.settings.mode = el.dataset.v; save(); applyTheme(); render(); },
  setToggle: el => { S.settings[el.dataset.f] = !S.settings[el.dataset.f]; save(); render(); if (el.dataset.f === 'sound' && S.settings.sound) sfx('important'); },
  testSound: el => { const s = S.settings.sound; S.settings.sound = true; sfx(el.dataset.v); S.settings.sound = s; if (el.dataset.v === 'win' || el.dataset.v === 'level') confetti(30); },
  workPct: el => { S.settings.workPct = clamp(S.settings.workPct + +el.dataset.v, 50, 100); save(); render(); },
  workDay: el => { const d = +el.dataset.v, a = S.settings.workDays; S.settings.workDays = a.includes(d) ? a.filter(x => x !== d) : [...a, d]; save(); render(); },
  weekStart: el => { S.settings.weekStart = +el.dataset.v; UI.barWeek = null; UI.reviewWeek = null; save(); render(); },
  addPreset: () => { const l = $('#cp-l').value.trim(), mg = parseInt($('#cp-mg').value); if (!l || !(mg > 0)) { toast('Name + mg please'); return; } S.settings.caffeinePresets.push({ label: l, mg }); save(); render(); },
  rmPreset: el => { S.settings.caffeinePresets.splice(+el.dataset.i, 1); save(); render(); },
  reminderHelp: () => reminderSheet(),
  copyLink: () => { const u = location.href.split('#')[0]; (navigator.clipboard?.writeText(u) || Promise.reject()).then(() => toast('Link copied'), () => toast(u)); },
  pinSetup: () => {
    if (S.settings.pin) {
      openSheet(`<h2>PIN lock</h2><div class="sheet-actions"><button class="btn ghost" data-act="pinChange">Change PIN</button><button class="btn danger" data-act="pinRemove">Remove PIN</button></div><div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button></div>`);
    } else showLock('set');
  },
  pinChange: () => { closeSheet(); showLock('set'); },
  pinRemove: () => { S.settings.pin = null; S.settings.pinSalt = null; save(); closeSheet(); toast('PIN removed'); },
  export: () => exportData(),
  import: () => $('#import-file').click(),
  resetAll: () => { if (!confirm('Erase ALL habits, notes and history on this device? Export a backup first if you might want it.')) return; if (prompt('Type ERASE to confirm') !== 'ERASE') return; localStorage.removeItem(STORE); location.reload(); }
};
function readEd() {
  if (!SHEET || !SHEET.h) return;
  document.querySelectorAll('#sheet [data-ed]').forEach(i => { SHEET.h[i.dataset.ed] = i.type === 'number' ? (i.value === '' ? '' : +i.value) : i.value; });
}

/* ---------- input binding ---------- */
function onInput(e) {
  const el = e.target, b = el.dataset.bind; if (!b) return;
  if (b === 'j') { const d = dayRec(el.dataset.k); d.j ||= {}; d.j[el.dataset.f] = el.value; saveSoon(); }
  else if (b === 'hnote') { const h = habitById(el.dataset.h); hSet(h, el.dataset.k, { note: el.value }); saveSoon(); }
  else if (b === 'review') { const w = el.dataset.w; S.reviews[w] ||= {}; S.reviews[w][el.dataset.f] = el.value; saveSoon(); }
  else if (b === 'in') inTotal();
  else if (b === 'search') { SHEET?.search?.(); }
  else if (b === 'set' && el.tagName === 'INPUT') { S.settings[el.dataset.f] = el.value; saveSoon(); }
}
function onChange(e) {
  const el = e.target, b = el.dataset.bind;
  if (el.id === 'import-file' && el.files[0]) { importData(el.files[0]); el.value = ''; return; }
  if (!b) return;
  if (b === 'hval') { const h = habitById(el.dataset.h); const v = Math.max(0, parseFloat(el.value) || 0); setHabitVal(h, el.dataset.k, v, el); }
  else if (b === 'rtStart') { const r = S.routine; if (!el.value || el.value < todayKey()) { toast('Pick today or later'); refreshSheet(); return; } r.start = el.value; r.blocks.forEach(x => x.from = el.value); save(); render(); }
  else if (b === 'budget') { S.settings.budget = Math.max(0, parseFloat(el.value) || 0); save(); render(); }
  else if (b === 'set') { const f = el.dataset.f; S.settings[f] = el.tagName === 'SELECT' ? +el.value : el.value; save(); if (f === 'rollover') UI.date = todayKey(); render(); }
}

/* =========================================================
   BOOT
   ========================================================= */
function boot() {
  load();
  applyTheme();
  UI.date = todayKey();
  if (S.routine) UI.tab = 'routine';
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-pin]'); if (p) { pinPress(p.dataset.pin); return; }
    const el = e.target.closest('[data-act]'); if (!el) return;
    if (el.disabled) return;
    ac(); // unlock audio on first gesture (iOS)
    const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => { UI.tab = b.dataset.tab; render(false); window.scrollTo(0, 0); }));
  $('#sheet-backdrop').addEventListener('click', closeSheet);
  bind3d();
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'todo-in') ACT.todoAdd(); });
  if (window.matchMedia) matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => S.settings.mode === 'auto' && applyTheme());
  // Re-check the date when returning to the app (day may have rolled over)
  let lastDay = todayKey();
  const refreshDay = () => { const t = todayKey(); if (t !== lastDay) { if (UI.date === lastDay) UI.date = t; lastDay = t; render(); } };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); save(); }
    else { refreshDay(); if (S.settings.pin && Date.now() - hiddenAt > 60000 && hiddenAt) showLock('unlock'); }
  });
  let lastMin = new Date().getMinutes();
  setInterval(() => {
    tickTimer(); refreshDay();
    const m = new Date().getMinutes();
    if (m !== lastMin && true) { lastMin = m; if (UI.tab === 'routine' && !SHEET && TW.drag == null) render(); }
  }, 1000);
  render(false);
  if (S.settings.pin) showLock('unlock');
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
}
boot();
