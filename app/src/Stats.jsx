import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { ChevronDown, ChevronRight, TrendingUp, TrendingDown, Minus, Trophy, ArrowUp, ArrowDown } from 'lucide-react';

// ---------- shared helpers ----------
const INK = '#1C1C1E';
const SUB = '#8E8E93';
const GRID = '#E5E5EA';
const ACCENT = '#E04F3E';
const BAR = '#636366';
const UP = '#34C759';
const DOWN = '#FF3B30';

const pad2 = (n) => String(n).padStart(2, '0');
const toISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseISO = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const weekStart = (iso) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return toISO(d);
};
const addDays = (iso, n) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
const shortDate = (iso) => parseISO(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const num = (v) => Number(v) || 0;
export const e1RM = (w, r) => {
  w = num(w);
  r = num(r);
  if (!w || !r) return 0;
  return r === 1 ? w : Math.round(w * (1 + r / 30));
};
const compact = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (a >= 1e4) return Math.round(v / 1e3) + 'k';
  if (a >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(Math.round(v));
};
const pct = (v) => (v > 0 ? '+' : '') + (Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v)) + '%';

// Set by computeGroupStats: with a bodyweight on file, bodyweight moves are scored like lifts (bodyweight + added weight)
let BODYWEIGHT = 0;
const unitOf = (ex) => (ex.type === 'timed' ? ' min' : ex.type === 'hold' ? ' s' : ex.type === 'bodyweight' ? (BODYWEIGHT ? ' lb' : ' reps') : ' lb');
const mLabel = (ex) => (ex.type === 'timed' ? ' min of rounds' : ex.type === 'hold' ? ' s longest hold' : ex.type === 'bodyweight' ? (BODYWEIGHT ? ' lb est. max with bodyweight' : ' reps best set') : ' lb est. max');
const fmtSecs = (secs) => {
  const n = Math.max(0, Math.round(num(secs)));
  return `${Math.floor(n / 60)}:${pad2(n % 60)}`;
};

export const RANGES = [
  { id: '4w', label: '4W', weeks: 4 },
  { id: '12w', label: '12W', weeks: 12 },
  { id: '6m', label: '6M', weeks: 26 },
  { id: '1y', label: '1Y', weeks: 52 },
  { id: 'all', label: 'All', weeks: null },
];

// Every logged session of every exercise, with its numbers worked out, in date order.
// pr = beat every earlier session of that exercise (all time).
export function buildHistory(logs, exMap, bodyweight = 0) {
  const byEx = {};
  Object.keys(logs)
    .sort()
    .forEach((key) => {
      const date = key.slice(0, 10);
      (logs[key]?.items || []).forEach((it) => {
        const ex = exMap[it.exerciseId];
        if (!ex) return;
        const timed = ex.type === 'timed';
        const hold = ex.type === 'hold';
        const sets = (it.sets || []).filter((s) => (timed || hold ? num(s.secs) > 0 : num(s.reps) > 0));
        if (!sets.length) return;
        const weighted = ex.type === 'weighted';
        const best1RM = Math.max(0, ...sets.map((s) => e1RM(s.weight, s.reps)));
        const topW = Math.max(0, ...sets.map((s) => num(s.weight)));
        const bestReps = Math.max(0, ...sets.map((s) => num(s.reps)));
        const totalReps = sets.reduce((a, s) => a + num(s.reps), 0);
        const vol = sets.reduce((a, s) => a + num(s.weight) * num(s.reps), 0);
        const repsAtTop = Math.max(0, ...sets.filter((s) => num(s.weight) === topW).map((s) => num(s.reps)));
        const totalSecs = sets.reduce((a, s) => a + num(s.secs), 0);
        const longest = Math.max(0, ...sets.map((s) => num(s.secs)));
        // Weighted lifts are scored by estimated max; bodyweight moves by best set of reps;
        // timed work (boxing, jump rope) by total minutes
        // bodyweight moves: with a bodyweight on file, estimated max of bodyweight + added weight; else best set of reps
        const bwMax = ex.type === 'bodyweight' && bodyweight > 0 ? Math.max(0, ...sets.map((s) => e1RM(bodyweight + num(s.weight), s.reps))) : 0;
        // holds (wall sits, planks) by the longest single hold, in seconds
        const m = bwMax ? bwMax : hold ? longest : timed ? Math.round((totalSecs / 60) * 10) / 10 : weighted && best1RM > 0 ? best1RM : bestReps;
        (byEx[it.exerciseId] = byEx[it.exerciseId] || []).push({
          date, week: weekStart(date), sets, best1RM, topW, repsAtTop, bestReps, totalReps, vol: hold ? 0 : vol, m, nSets: sets.length, timed, hold, totalSecs, longest,
        });
      });
    });
  Object.values(byEx).forEach((list) => {
    let best = 0;
    list.forEach((s, i) => {
      s.prev = i > 0 ? list[i - 1] : null;
      s.pr = i > 0 && s.m > best;
      best = Math.max(best, s.m);
    });
  });
  return byEx;
}

function rangeWeeks(range, history) {
  const nowWeek = weekStart(toISO(new Date()));
  const r = RANGES.find((x) => x.id === range);
  let first;
  if (r.weeks) first = addDays(nowWeek, -7 * (r.weeks - 1));
  else {
    const all = Object.values(history).flat().map((s) => s.week).sort();
    first = all[0] || nowWeek;
  }
  const weeks = [];
  for (let w = first; w <= nowWeek; w = addDays(w, 7)) weeks.push(w);
  return weeks;
}

// Strength index: each exercise measured against its own first session in the range,
// then the % changes averaged across the group, week by week (latest value carried forward).
function strengthIndex(exIds, history, weeks) {
  const first = weeks[0];
  const series = exIds
    .map((id) => (history[id] || []).filter((s) => s.week >= first))
    .filter((list) => list.length >= 2 && list[0].m > 0);
  if (!series.length) return { points: weeks.map(() => null), n: 0, last: null };
  const points = weeks.map((w) => {
    const vals = [];
    series.forEach((list) => {
      if (list[0].week > w) return;
      let latest = list[0];
      for (const s of list) if (s.week <= w) latest = s;
      vals.push((latest.m / list[0].m - 1) * 100);
    });
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  });
  const lastVal = [...points].reverse().find((v) => v !== null);
  return { points, n: series.length, last: lastVal ?? null };
}

export function computeGroupStats(logs, exercises, groups, range, activities = {}, bodyweight = 0) {
  BODYWEIGHT = bodyweight;
  const exMap = Object.fromEntries(exercises.map((e) => [e.id, e]));
  const history = buildHistory(logs, exMap, bodyweight);
  const weeks = rangeWeeks(range, history);
  const first = weeks[0];
  const inRange = (s) => s.week >= first;
  const dates = new Set();
  let totalSets = 0, totalVol = 0, totalPRs = 0;

  const groupList = groups
    .map((g) => {
      const exIds = exercises.filter((e) => e.group === g).map((e) => e.id);
      const weekSets = weeks.map(() => 0);
      const weekVol = weeks.map(() => 0);
      let sets = 0, vol = 0, prs = 0, sessions = 0;
      const rows = [];
      exIds.forEach((id) => {
        const list = (history[id] || []).filter(inRange);
        if (!list.length) return;
        list.forEach((s) => {
          const wi = weeks.indexOf(s.week);
          if (wi >= 0) { weekSets[wi] += s.nSets; weekVol[wi] += s.vol; }
          sets += s.nSets; vol += s.vol; if (s.pr) prs++; sessions++;
          dates.add(s.date);
        });
        const ex = exMap[id];
        const firstM = list[0].m;
        const bestM = Math.max(...list.map((s) => s.m));
        const lastM = list[list.length - 1].m;
        rows.push({
          ex, sessions: list.length, firstM, bestM, lastM,
          change: list.length >= 2 && firstM > 0 ? (lastM / firstM - 1) * 100 : null,
          topW: Math.max(...list.map((s) => s.topW)),
          prs: list.filter((s) => s.pr).length,
          lastDate: list[list.length - 1].date,
        });
      });
      if (!rows.length) return null;
      totalSets += sets; totalVol += vol; totalPRs += prs;
      rows.sort((a, b) => (b.change ?? -1e9) - (a.change ?? -1e9));
      return {
        group: g, sets, vol, prs, sessions, weekSets, weekVol, rows,
        setsPerWeek: sets / weeks.length,
        index: strengthIndex(exIds, history, weeks),
        weighted: vol > 0,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.sets - a.sets);

  // Prior period of the same length, for "vs before" comparisons
  const r = RANGES.find((x) => x.id === range);
  let prev = null;
  if (r.weeks) {
    const pFirst = addDays(first, -7 * r.weeks);
    const pDates = new Set();
    prev = { workouts: 0, sets: 0, vol: 0, prs: 0 };
    Object.values(history).flat().forEach((s) => {
      if (s.week >= pFirst && s.week < first) {
        pDates.add(s.date); prev.sets += s.nSets; prev.vol += s.vol; if (s.pr) prev.prs++;
      }
    });
    prev.workouts = pDates.size;
  }

  // Overall strength line across every exercise
  const overall = strengthIndex(exercises.map((e) => e.id), history, weeks);

  // Records and plateaus
  const recentPRs = [];
  const plateaus = [];
  const today = toISO(new Date());
  Object.entries(history).forEach(([id, list]) => {
    const ex = exMap[id];
    list.forEach((s) => {
      if (s.pr && s.week >= first) recentPRs.push({ ex, date: s.date, m: s.m, gain: s.m - Math.max(...list.filter((x) => x.date < s.date).map((x) => x.m)) });
    });
    const inR = list.filter(inRange);
    if (inR.length >= 3) {
      const lastPR = [...list].reverse().find((x) => x.pr || x === list[0]);
      const since = list.length - 1 - list.indexOf(lastPR);
      if (since >= 3) plateaus.push({ ex, since, best: Math.max(...list.map((x) => x.m)) });
    }
  });
  recentPRs.sort((a, b) => (a.date < b.date ? 1 : -1));
  plateaus.sort((a, b) => b.since - a.since);

  // Last time each group was trained
  groupList.forEach((g) => {
    const last = g.rows.map((x) => x.lastDate).sort().pop();
    g.lastDate = last;
    g.daysAgo = last ? Math.round((parseISO(today) - parseISO(last)) / 864e5) : null;
  });

  // Day-by-day calendar for the consistency grid
  const liftDays = new Set(Object.values(history).flat().map((s) => s.date));
  const days = [];
  weeks.forEach((w) => {
    for (let i = 0; i < 7; i++) {
      const d = addDays(w, i);
      days.push({ date: d, lift: liftDays.has(d), act: (activities[d] || []).length > 0, future: d > today });
    }
  });
  const liftsPerWeek = weeks.map((w) => days.filter((d) => d.date >= w && d.date < addDays(w, 7) && d.lift).length);
  let streak = 0;
  for (let i = weeks.length - 1; i >= 0; i--) {
    if (liftsPerWeek[i] > 0) streak++;
    else if (i === weeks.length - 1) continue; // this week may not have started yet
    else break;
  }

  return { weeks, groupList, workouts: dates.size, totalSets, totalVol, totalPRs, history, prev, overall, recentPRs, plateaus, days, liftsPerWeek, streak };
}

// ---------- charts ----------
function useWidth(ref) {
  const [w, setW] = useState(300);
  useLayoutEffect(() => {
    if (!ref.current) return;
    setW(ref.current.clientWidth || 300);
    const ro = new ResizeObserver(() => ref.current && setW(ref.current.clientWidth || 300));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return w;
}

const niceTicks = (lo, hi, count = 3) => {
  if (lo === hi) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) || raw;
  const a = Math.floor(lo / step) * step;
  const b = Math.ceil(hi / step) * step;
  const t = [];
  for (let v = a; v <= b + step / 2; v += step) t.push(Math.round(v * 1000) / 1000);
  return t;
};

// Pick the data point nearest the pointer and show a tooltip for it
function useHover(n, x) {
  const [hi, setHi] = useState(null);
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    let best = null, bd = 1e9;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(x(i) - px);
      if (d < bd) { bd = d; best = i; }
    }
    setHi(best);
  };
  return { hi, onMove, clear: () => setHi(null) };
}

function Tip({ x, w, children }) {
  const left = Math.min(Math.max(x - 70, 0), w - 140);
  return (
    <div className="absolute top-0 pointer-events-none bg-[#1C1C1E] text-white text-xs rounded-lg px-2.5 py-1.5 w-[140px] shadow" style={{ left }}>
      {children}
    </div>
  );
}

// Single-series line. labels[i] go on the x axis; values may contain null (no data yet).
export function LineChart({ labels, values, fmt = (v) => String(v), tipFmt, zeroLine = false, height = 150, dots = false }) {
  const ref = useRef(null);
  const W = useWidth(ref);
  const H = height, L = 40, R = 12, T = 30, B = 22;
  const idx = values.map((v, i) => (v === null || v === undefined ? null : i)).filter((i) => i !== null);
  const vals = idx.map((i) => values[i]);
  let lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 1;
  if (zeroLine) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  const ticks = niceTicks(lo, hi);
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const n = values.length;
  const x = (i) => (n <= 1 ? L + (W - L - R) / 2 : L + (i * (W - L - R)) / (n - 1));
  const y = (v) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
  const path = idx.map((i, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(values[i]).toFixed(1)}`).join('');
  const { hi: h, onMove, clear } = useHover(n, x);
  const hv = h !== null ? values[h] : null;
  const lastI = idx[idx.length - 1];
  const xl = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1];
  return (
    <div ref={ref} className="relative select-none" style={{ touchAction: 'pan-y' }}>
      <svg width={W} height={H} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={clear} role="img">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={zeroLine && t === 0 ? '#C7C7CC' : GRID} strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={SUB}>{fmt(t)}</text>
          </g>
        ))}
        {xl.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle'} fontSize="11" fill={SUB}>
            {labels[i]}
          </text>
        ))}
        {path && <path d={path} fill="none" stroke={ACCENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {dots && idx.map((i) => <circle key={i} cx={x(i)} cy={y(values[i])} r="3.5" fill={ACCENT} stroke="#fff" strokeWidth="2" />)}
        {lastI !== undefined && (
          <>
            <circle cx={x(lastI)} cy={y(values[lastI])} r="4" fill={ACCENT} stroke="#fff" strokeWidth="2" />
          </>
        )}
        {h !== null && (
          <>
            <line x1={x(h)} x2={x(h)} y1={T - 4} y2={H - B} stroke="#C7C7CC" strokeWidth="1" />
            {hv !== null && <circle cx={x(h)} cy={y(hv)} r="5" fill={ACCENT} stroke="#fff" strokeWidth="2" />}
          </>
        )}
      </svg>
      {h !== null && (
        <Tip x={x(h)} w={W}>
          <div className="text-white/70">{labels[h]}</div>
          <div className="font-semibold">{hv === null ? 'No data yet' : (tipFmt || fmt)(hv, h)}</div>
        </Tip>
      )}
    </div>
  );
}

// Single-series columns, one per week
export function BarChart({ labels, values, fmt = (v) => String(v), tipFmt, height = 130 }) {
  const ref = useRef(null);
  const W = useWidth(ref);
  const H = height, L = 40, R = 12, T = 30, B = 22;
  const n = values.length;
  const ticks = niceTicks(0, Math.max(1, ...values));
  const top = ticks[ticks.length - 1];
  const band = (W - L - R) / n;
  const bw = Math.max(2, Math.min(24, band - 2));
  const x = (i) => L + band * i + band / 2;
  const y = (v) => T + (1 - v / top) * (H - T - B);
  const { hi: h, onMove, clear } = useHover(n, x);
  const bar = (i) => {
    const v = values[i];
    if (!v) return null;
    const x0 = x(i) - bw / 2, y0 = y(v), yb = H - B, rr = Math.min(4, bw / 2, yb - y0);
    return (
      <path
        key={i}
        d={`M${x0},${yb}V${y0 + rr}Q${x0},${y0} ${x0 + rr},${y0}H${x0 + bw - rr}Q${x0 + bw},${y0} ${x0 + bw},${y0 + rr}V${yb}Z`}
        fill={h === i ? INK : BAR}
      />
    );
  };
  const xl = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1];
  return (
    <div ref={ref} className="relative select-none" style={{ touchAction: 'pan-y' }}>
      <svg width={W} height={H} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={clear} role="img">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={SUB}>{fmt(t)}</text>
          </g>
        ))}
        {values.map((_, i) => bar(i))}
        {xl.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle'} fontSize="11" fill={SUB}>
            {labels[i]}
          </text>
        ))}
      </svg>
      {h !== null && (
        <Tip x={x(h)} w={W}>
          <div className="text-white/70">{labels[h]}</div>
          <div className="font-semibold">{(tipFmt || fmt)(values[h], h)}</div>
        </Tip>
      )}
    </div>
  );
}

function Sparkline({ values }) {
  const pts = values.map((v, i) => [i, v]).filter((p) => p[1] !== null);
  if (pts.length < 2) return <div className="w-20 h-8" />;
  const lo = Math.min(0, ...pts.map((p) => p[1])), hi = Math.max(0, ...pts.map((p) => p[1]));
  const W = 80, H = 32, n = values.length;
  const x = (i) => 2 + (i * (W - 4)) / Math.max(1, n - 1);
  const y = (v) => 3 + (1 - (v - lo) / (hi - lo || 1)) * (H - 6);
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  return (
    <svg width={W} height={H} aria-hidden="true">
      <line x1="2" x2={W - 2} y1={y(0)} y2={y(0)} stroke={GRID} strokeWidth="1" />
      <path d={d} fill="none" stroke={ACCENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

const Trend = ({ v }) => {
  if (v === null || v === undefined) return <span className="text-sm text-[#8E8E93]">Not enough data</span>;
  const Icon = v > 0.05 ? TrendingUp : v < -0.05 ? TrendingDown : Minus;
  return (
    <span className="inline-flex items-center gap-1 text-[#1C1C1E]">
      <Icon className={`w-4 h-4 ${v > 0.05 ? 'text-[#34C759]' : v < -0.05 ? 'text-[#FF3B30]' : 'text-[#8E8E93]'}`} />
      <span className="text-xl font-bold">{pct(v)}</span>
    </span>
  );
};


// Small up/down marker with a number, e.g. ▲ 5 lb. Never color alone: arrow + sign + text.
export function Delta({ v, unit = '', digits = 0, fmt }) {
  if (v === null || v === undefined) return null;
  if (Math.abs(v) < 1e-9)
    return <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#8E8E93]"><Minus className="w-3 h-3" />same{unit ? unit.replace(/^ /, ' ') : ''}</span>;
  const up = v > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-md ${up ? 'bg-[#34C759]/12 text-[#1E7B3A]' : 'bg-[#FF3B30]/10 text-[#B3261E]'}`}>
      <Icon className="w-3 h-3" />
      {fmt ? fmt(Math.abs(v)) : Math.abs(v).toFixed(digits)}{Math.abs(v) === 1 ? unit.replace(/ (rep|round)s\b/, ' $1') : unit}
    </span>
  );
}

// Horizontal gain/drop bars from a centre line: one row per item
export function DivergingBars({ rows, fmt = pct, labelW = 84 }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value ?? 0)));
  return (
    <div className="space-y-1.5">
      {rows.map((r) => {
        const v = r.value;
        const w = v === null ? 0 : (Math.abs(v) / max) * 50;
        const up = v !== null && v > 0.05;
        const down = v !== null && v < -0.05;
        const Icon = up ? ArrowUp : down ? ArrowDown : Minus;
        return (
          <button key={r.key} onClick={r.onClick} className="w-full flex items-center gap-2 text-left" aria-label={`${r.label} ${v === null ? 'not enough data' : fmt(v)}`}>
            <span className="shrink-0 text-xs font-medium text-[#1C1C1E] truncate" style={{ width: labelW }}>{r.label}</span>
            <div className="relative flex-1 h-5">
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[#C7C7CC]" />
              {v !== null && w > 0 && (
                <div
                  className="absolute top-0.5 bottom-0.5"
                  style={{
                    background: up ? UP : down ? DOWN : '#AEAEB2',
                    left: v >= 0 ? '50%' : `${50 - w}%`,
                    width: `max(${w}%, 2px)`,
                    borderRadius: v >= 0 ? '0 4px 4px 0' : '4px 0 0 4px',
                  }}
                />
              )}
            </div>
            <span className="w-[62px] shrink-0 inline-flex items-center justify-end gap-0.5 text-xs font-semibold text-[#1C1C1E]">
              {v === null ? <span className="text-[#AEAEB2] font-medium">n/a</span> : (<><Icon className={`w-3.5 h-3.5 ${up ? 'text-[#34C759]' : down ? 'text-[#FF3B30]' : 'text-[#8E8E93]'}`} />{fmt(v)}</>)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// Columns above/below zero: change from the session before
export function DeltaColumns({ labels, values, unit = '', height = 140 }) {
  const ref = useRef(null);
  const W = useWidth(ref);
  const H = height, L = 40, R = 12, T = 30, B = 22;
  const n = values.length;
  const m = Math.max(1, ...values.map((v) => Math.abs(v ?? 0)));
  const ticks = niceTicks(-m, m, 2);
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const band = (W - L - R) / Math.max(1, n);
  const bw = Math.max(2, Math.min(24, band - 2));
  const x = (i) => L + band * i + band / 2;
  const y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const { hi: h, onMove, clear } = useHover(n, x);
  const xl = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1];
  return (
    <div ref={ref} className="relative select-none" style={{ touchAction: 'pan-y' }}>
      <svg width={W} height={H} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={clear} role="img">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#AEAEB2' : GRID} strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={SUB}>{(t > 0 ? '+' : '') + Math.round(t)}</text>
          </g>
        ))}
        {values.map((v, i) => {
          if (!v) return null;
          const x0 = x(i) - bw / 2, z = y(0), e = y(v), rr = Math.min(4, bw / 2, Math.abs(z - e));
          const d = v > 0
            ? `M${x0},${z}V${e + rr}Q${x0},${e} ${x0 + rr},${e}H${x0 + bw - rr}Q${x0 + bw},${e} ${x0 + bw},${e + rr}V${z}Z`
            : `M${x0},${z}V${e - rr}Q${x0},${e} ${x0 + rr},${e}H${x0 + bw - rr}Q${x0 + bw},${e} ${x0 + bw},${e - rr}V${z}Z`;
          return <path key={i} d={d} fill={v > 0 ? UP : DOWN} opacity={h === null || h === i ? 1 : 0.55} />;
        })}
        {xl.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle'} fontSize="11" fill={SUB}>{labels[i]}</text>
        ))}
      </svg>
      {h !== null && (
        <Tip x={x(h)} w={W}>
          <div className="text-white/70">{labels[h]}</div>
          <div className="font-semibold">{values[h] === null ? 'First session' : values[h] === 0 ? 'No change' : `${values[h] > 0 ? 'Up' : 'Down'} ${Math.abs(values[h])}${unit}`}</div>
        </Tip>
      )}
    </div>
  );
}

function StatTile({ label, value, sub, now, before, fmtD }) {
  const has = before !== undefined && before !== null;
  return (
    <div className="bg-white rounded-2xl border border-[#E5E5EA] p-3.5">
      <p className="text-xs text-[#8E8E93] font-medium">{label}</p>
      <p className="text-2xl font-bold text-[#1C1C1E] mt-0.5">{value}</p>
      <div className="flex items-center gap-1.5 flex-wrap">
        {has && (before === 0 && now > 0 ? <span className="text-[11px] text-[#8E8E93]">new</span> : <Delta v={now - before} fmt={fmtD} />)}
        {sub && <span className="text-[11px] text-[#8E8E93]">{sub}</span>}
      </div>
    </div>
  );
}

function Heatmap({ days, weeks, labels }) {
  const ref = useRef(null);
  const W = useWidth(ref);
  const cols = weeks.length, L = 16, gap = 2;
  const cell = Math.max(3, Math.min(26, (W - L - gap * cols) / cols));
  const H = 7 * (cell + gap) + 16;
  const [tip, setTip] = useState(null);
  const dayNames = ['M', '', 'W', '', 'F', '', 'S'];
  return (
    <div ref={ref} className="relative mt-2 select-none">
      <svg width={W} height={H} role="img" onPointerLeave={() => setTip(null)}>
        {dayNames.map((d, i) => d && <text key={i} x={0} y={i * (cell + gap) + cell - 1} fontSize="9" fill={SUB}>{d}</text>)}
        {days.map((d, k) => {
          const c = Math.floor(k / 7), r = k % 7;
          const x = L + c * (cell + gap), y = r * (cell + gap);
          const fill = d.future ? 'transparent' : d.lift ? ACCENT : d.act ? '#007AFF' : '#EBEBEF';
          return (
            <rect key={d.date} x={x} y={y} width={cell} height={cell} rx={Math.min(3, cell / 4)} fill={fill}
              onPointerEnter={() => !d.future && setTip({ x: x + cell / 2, d })} onPointerDown={() => !d.future && setTip({ x: x + cell / 2, d })} />
          );
        })}
        {[0, Math.floor((cols - 1) / 2), cols - 1].filter((v, i, a) => a.indexOf(v) === i).map((c) => (
          <text key={c} x={L + c * (cell + gap) + (c === cols - 1 && cols > 1 ? cell : 0)} y={H - 2} fontSize="10" fill={SUB} textAnchor={c === cols - 1 && cols > 1 ? 'end' : 'start'}>{labels[c]}</text>
        ))}
      </svg>
      {tip && (
        <Tip x={tip.x} w={W}>
          <div className="text-white/70">{parseISO(tip.d.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div>
          <div className="font-semibold">{tip.d.lift ? 'Lifted' : tip.d.act ? 'Check-off only' : 'Rest day'}</div>
        </Tip>
      )}
    </div>
  );
}

const Card = ({ children, className = '' }) => (
  <div className={`bg-white rounded-2xl border border-[#E5E5EA] p-4 ${className}`}>{children}</div>
);
const Tile = ({ label, value, sub }) => (
  <Card className="!p-3.5">
    <p className="text-xs text-[#8E8E93] font-medium">{label}</p>
    <p className="text-2xl font-bold text-[#1C1C1E] mt-0.5">{value}</p>
    {sub && <p className="text-[11px] text-[#8E8E93]">{sub}</p>}
  </Card>
);
const ChartTitle = ({ title, note }) => (
  <div className="mb-1">
    <h4 className="text-sm font-semibold text-[#1C1C1E]">{title}</h4>
    {note && <p className="text-[11px] text-[#8E8E93] leading-snug">{note}</p>}
  </div>
);

// ---------- Muscle group view ----------
export function GroupStats({ stats, range, onOpenExercise, Thumbnail }) {
  const [open, setOpen] = useState(null);
  const { weeks, groupList } = stats;
  const labels = weeks.map(shortDate);
  const weekLabel = (i) => 'Week of ' + labels[i];
  const rangeName = RANGES.find((r) => r.id === range).label;

  if (!groupList.length) {
    return (
      <Card>
        <p className="text-sm text-[#636366]">No lifting logged in this range yet. Save a couple of workouts and your muscle groups will show up here, with trends once an exercise has two sessions.</p>
      </Card>
    );
  }

  const prev = stats.prev;
  const scored = groupList.filter((g) => g.index.last !== null);
  const up = scored.filter((g) => g.index.last > 0.05).length;
  const ov = stats.overall.last;
  const headline = !scored.length
    ? 'Building your baseline'
    : up === scored.length
    ? `Stronger in every muscle group you trained`
    : `Stronger in ${up} of ${scored.length} muscle groups`;
  const span = rangeName === 'All' ? 'since you started' : `over the last ${RANGES.find((r) => r.id === range).weeks} weeks`;
  const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const maxSets = Math.max(...groupList.map((g) => g.setsPerWeek));
  const avgSets = groupList.reduce((a, g) => a + g.setsPerWeek, 0) / groupList.length;
  const leastTrained = [...groupList].sort((a, b) => a.setsPerWeek - b.setsPerWeek)[0];

  return (
    <div className="space-y-3">
      {/* Headline */}
      <Card>
        <p className="text-xs font-semibold text-[#8E8E93] uppercase tracking-wider">Strength {span}</p>
        <h2 className="text-[22px] leading-tight font-bold text-[#1C1C1E] mt-1">{headline}</h2>
        <div className="flex items-center gap-2 mt-1.5">
          <Trend v={ov} />
          <span className="text-xs text-[#636366]">overall{stats.overall.n ? `, across ${stats.overall.n} exercise${stats.overall.n > 1 ? 's' : ''}` : ''}</span>
        </div>
        <div className="mt-2">
          <LineChart labels={labels} values={stats.overall.points} fmt={(v) => (v > 0 ? '+' : '') + Math.round(v) + '%'} tipFmt={(v) => pct(v) + ' vs start'} zeroLine height={170} />
        </div>
        <p className="text-[11px] text-[#8E8E93] leading-snug mt-1">
          Each exercise is compared with its own first session in this range, then averaged. Weighted lifts count weight and reps together (estimated max); bodyweight moves count your best set of reps.
        </p>
      </Card>

      {/* Totals with the change from the period before */}
      <div className="grid grid-cols-2 gap-3">
        <StatTile label="Workouts" value={stats.workouts} now={stats.workouts} before={prev?.workouts} sub={`${(stats.workouts / weeks.length).toFixed(1)} per week`} />
        <StatTile label="Sets" value={stats.totalSets} now={stats.totalSets} before={prev?.sets} sub={`${(stats.totalSets / weeks.length).toFixed(1)} per week`} />
        <StatTile label="Volume lifted" value={compact(stats.totalVol) + ' lb'} now={stats.totalVol} before={prev?.vol} fmtD={(v) => compact(v) + ' lb'} sub="weight × reps" />
        <StatTile label="Personal records" value={stats.totalPRs} now={stats.totalPRs} before={prev?.prs} sub="beat a past best" />
      </div>
      {prev && <p className="text-[11px] text-[#8E8E93] px-1 -mt-1">Arrows show the change from the {rangeName} before this one.</p>}

      {/* Jump row */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4">
        {[['sec-score', 'Scoreboard'], ['sec-balance', 'Balance'], ['sec-consistency', 'Consistency'], ['sec-records', 'Records'], ['sec-groups', 'Group detail']].map(([id, label]) => (
          <button key={id} onClick={() => jump(id)} className="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold bg-white border border-[#E5E5EA] text-[#1C1C1E]">
            {label}
          </button>
        ))}
      </div>

      {/* Scoreboard */}
      <div id="sec-score" style={{ scrollMarginTop: 16 }}>
        <Card>
          <ChartTitle title="Scoreboard: getting stronger or slipping" note="Strength change by muscle group. Tap a group for its breakdown." />
          <div className="mt-2">
            <DivergingBars
              rows={[...groupList]
                .sort((a, b) => (b.index.last ?? -1e9) - (a.index.last ?? -1e9))
                .map((g) => ({
                  key: g.group,
                  label: g.group,
                  value: g.index.last,
                  onClick: () => {
                    setOpen(g.group);
                    setTimeout(() => jump('grp-' + g.group), 50);
                  },
                }))}
            />
          </div>
        </Card>
      </div>

      {/* Balance */}
      <div id="sec-balance" style={{ scrollMarginTop: 16 }}>
        <Card>
          <ChartTitle title="Balance: sets per week by muscle group" note={groupList.length > 1 ? `Dashed line is your average, ${avgSets.toFixed(1)} sets/week. Least trained: ${leastTrained.group}.` : 'Sets per week in this range'} />
          <div className="mt-2 space-y-2">
            {[...groupList].sort((a, b) => b.setsPerWeek - a.setsPerWeek).map((g) => (
              <div key={g.group} className="flex items-center gap-2">
                <div className="w-[84px] shrink-0">
                  <p className="text-xs font-medium text-[#1C1C1E] truncate">{g.group}</p>
                  <p className="text-[10px] text-[#8E8E93]">{g.daysAgo === null ? '' : g.daysAgo < 0 ? 'logged ahead' : g.daysAgo === 0 ? 'today' : g.daysAgo === 1 ? 'yesterday' : `${g.daysAgo} days ago`}</p>
                </div>
                <div className="relative flex-1 h-4">
                  <div className="absolute inset-y-0 left-0 rounded-r" style={{ width: `${(g.setsPerWeek / maxSets) * 85}%`, background: g === leastTrained && groupList.length > 1 ? '#AEAEB2' : BAR, borderRadius: '0 4px 4px 0' }} />
                  {groupList.length > 1 && <div className="absolute -inset-y-1 border-l-[1.5px] border-dashed border-[#8E8E93]" style={{ left: `${(avgSets / maxSets) * 85}%` }} />}
                </div>
                <span className="w-9 shrink-0 text-right text-xs font-semibold text-[#1C1C1E]">{g.setsPerWeek.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Consistency */}
      <div id="sec-consistency" style={{ scrollMarginTop: 16 }}>
        <Card>
          <ChartTitle title="Consistency" note={`${stats.streak} week${stats.streak === 1 ? '' : 's'} in a row with a lift · ${(stats.workouts / weeks.length).toFixed(1)} workouts a week`} />
          <Heatmap days={stats.days} weeks={weeks} labels={labels} />
          <div className="flex items-center gap-3 mt-2 text-[11px] text-[#636366]">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: ACCENT }} />Lifted</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: '#007AFF' }} />Check-off only</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#EBEBEF]" />Rest</span>
          </div>
          <div className="mt-3">
            <ChartTitle title="Workouts per week" />
            <BarChart labels={labels} values={stats.liftsPerWeek} height={110} tipFmt={(v, i) => `${v} workout${v === 1 ? '' : 's'}`} />
          </div>
        </Card>
      </div>

      {/* Records */}
      <div id="sec-records" style={{ scrollMarginTop: 16 }}>
        <Card>
          <ChartTitle title="Recent personal records" note="Sessions that beat every earlier one for that exercise" />
          {stats.recentPRs.length === 0 ? (
            <p className="text-xs text-[#8E8E93] mt-1">None in this range yet.</p>
          ) : (
            <div className="divide-y divide-[#F2F2F7] mt-1">
              {stats.recentPRs.slice(0, 6).map((p) => (
                <button key={p.ex.id + p.date + p.m} onClick={() => onOpenExercise(p.ex.id)} className="w-full flex items-center gap-2.5 py-2 text-left">
                  <Thumbnail exId={p.ex.id} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#1C1C1E] truncate">{p.ex.name}</p>
                    <p className="text-[11px] text-[#8E8E93]">{shortDate(p.date)} · {p.m}{mLabel(p.ex)}</p>
                  </div>
                  <Delta v={Math.round(p.gain * 10) / 10} unit={unitOf(p.ex)} digits={p.ex.type === 'timed' ? 1 : 0} />
                </button>
              ))}
            </div>
          )}
          {stats.plateaus.length > 0 && (
            <div className="mt-3 pt-3 border-t border-[#F2F2F7]">
              <ChartTitle title="Plateaus" note="No new best in the last 3+ sessions. A small bump in weight or one more rep is the usual next step." />
              <div className="divide-y divide-[#F2F2F7] mt-1">
                {stats.plateaus.slice(0, 5).map((p) => (
                  <button key={p.ex.id} onClick={() => onOpenExercise(p.ex.id)} className="w-full flex items-center gap-2.5 py-2 text-left">
                    <Thumbnail exId={p.ex.id} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[#1C1C1E] truncate">{p.ex.name}</p>
                      <p className="text-[11px] text-[#8E8E93]">Best {p.best}{mLabel(p.ex)}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#636366] shrink-0">{p.since} sessions</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <h3 id="sec-groups" style={{ scrollMarginTop: 16 }} className="text-xs font-semibold text-[#8E8E93] uppercase tracking-wider px-1 pt-2">Group detail</h3>

      {groupList.map((g) => {
        const isOpen = open === g.group;
        return (
          <div key={g.group} id={'grp-' + g.group} style={{ scrollMarginTop: 16 }}>
          <Card className="!p-0 overflow-hidden">
            <button className="w-full flex items-center gap-3 p-4 text-left" onClick={() => setOpen(isOpen ? null : g.group)} aria-expanded={isOpen}>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-[#8E8E93] uppercase tracking-wider">{g.group}</p>
                <Trend v={g.index.last} />
                <p className="text-xs text-[#636366] mt-0.5">
                  {g.setsPerWeek.toFixed(1)} sets/wk{g.weighted ? ` · ${compact(g.vol)} lb` : ''}{g.prs ? ` · ${g.prs} PR${g.prs > 1 ? 's' : ''}` : ''}
                </p>
              </div>
              <Sparkline values={g.index.points} />
              {isOpen ? <ChevronDown className="w-4 h-4 text-[#AEAEB2]" /> : <ChevronRight className="w-4 h-4 text-[#AEAEB2]" />}
            </button>

            {isOpen && (
              <div className="px-4 pb-4 space-y-4 border-t border-[#F2F2F7] pt-3">
                <div>
                  <ChartTitle
                    title={g.group === 'Conditioning' ? 'Work capacity change' : 'Strength change'}
                    note={g.index.n ? `Average across ${g.index.n} exercise${g.index.n > 1 ? 's' : ''} logged twice or more` : 'Log an exercise twice in this range to start the line'}
                  />
                  <LineChart labels={labels} values={g.index.points} fmt={(v) => (v > 0 ? '+' : '') + Math.round(v) + '%'} tipFmt={(v) => pct(v) + ' vs start'} zeroLine />
                </div>
                <div>
                  <ChartTitle title="Sets per week" />
                  <BarChart labels={labels} values={g.weekSets} tipFmt={(v, i) => `${v} sets · ${weekLabel(i).toLowerCase()}`} />
                </div>
                {g.weighted && (
                  <div>
                    <ChartTitle title="Volume per week" note="Total pounds moved (weight × reps)" />
                    <BarChart labels={labels} values={g.weekVol} fmt={compact} tipFmt={(v) => v.toLocaleString() + ' lb'} />
                  </div>
                )}
                {g.rows.some((r) => r.change !== null) && (
                  <div>
                    <ChartTitle title="Which exercises moved" note="First to latest session in this range" />
                    <div className="mt-2">
                      <DivergingBars labelW={118} rows={g.rows.filter((r) => r.change !== null).map((r) => ({ key: r.ex.id, label: r.ex.name, value: r.change, onClick: () => onOpenExercise(r.ex.id) }))} />
                    </div>
                  </div>
                )}
                <div>
                  <ChartTitle title="Exercises" note="First to latest session in this range. Tap one for its full history." />
                  <div className="divide-y divide-[#F2F2F7]">
                    {g.rows.map((r) => {
                      const bw = r.ex.type !== 'weighted';
                      const unit = unitOf(r.ex);
                      return (
                        <button key={r.ex.id} onClick={() => onOpenExercise(r.ex.id)} className="w-full flex items-center gap-2.5 py-2 text-left">
                          <Thumbnail exId={r.ex.id} size="sm" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-[#1C1C1E] truncate">{r.ex.name}</p>
                            <p className="text-[11px] text-[#8E8E93]">
                              {r.sessions} session{r.sessions > 1 ? 's' : ''}
                              {r.sessions > 1 ? ` · ${r.firstM} → ${r.lastM}${unit}` : ` · ${r.lastM}${unit}`}
                              {!bw && r.topW ? ` · top ${r.topW} lb` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            {r.change === null ? <p className="text-sm text-[#AEAEB2]">-</p> : <Delta v={Math.round(r.change * 10) / 10} unit="%" digits={Math.abs(r.change) < 10 ? 1 : 0} />}
                            {r.prs > 0 && (
                              <p className="text-[11px] text-[#8E8E93] inline-flex items-center gap-0.5">
                                <Trophy className="w-3 h-3" /> {r.prs}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </Card>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Single exercise view ----------
export function ExerciseStats({ ex, history, range, weeksStart }) {
  const all = history[ex.id] || [];
  const list = all.filter((s) => s.week >= weeksStart);
  const bw = ex.type === 'bodyweight';
  const timed = ex.type === 'timed';
  const hold = ex.type === 'hold';
  if (!list.length) {
    return (
      <Card>
        <p className="text-sm text-[#636366]">{all.length ? 'Nothing logged for this exercise in this range. Try a longer range.' : 'Log this exercise in a workout to start its history.'}</p>
      </Card>
    );
  }
  const labels = list.map((s) => shortDate(s.date));
  const best = Math.max(...all.map((s) => s.m));
  const first = list[0], last = list[list.length - 1];
  const change = list.length >= 2 && first.m > 0 ? (last.m / first.m - 1) * 100 : null;
  const setStr = (s) => s.sets.map((x) => (bw && num(x.weight) ? `+${num(x.weight)}×${x.reps}` : hold ? `${num(x.weight) ? num(x.weight) + ' lb ' : ''}${fmtSecs(x.secs)}` : timed ? fmtSecs(x.secs) : bw ? `${x.reps}` : `${num(x.weight)}×${x.reps}`)).join(', ');

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Tile label={hold ? 'Longest hold (all time)' : timed ? 'Most time in a session' : bw && !BODYWEIGHT ? 'Best set (all time)' : 'Best est. max (all time)'} value={best + unitOf(ex)} />
        <Card className="!p-3.5">
          <p className="text-xs text-[#8E8E93] font-medium">Change in range</p>
          <div className="mt-0.5"><Trend v={change} /></div>
          <p className="text-[11px] text-[#8E8E93]">{list.length} session{list.length > 1 ? 's' : ''}</p>
        </Card>
      </div>

      {hold ? (
        <>
          <Card>
            <ChartTitle title="Longest hold" note="Your longest single hold each session, in seconds" />
            <LineChart labels={labels} values={list.map((s) => s.longest)} tipFmt={(v, i) => `${fmtSecs(v)}${list[i].topW ? ` with ${list[i].topW} lb` : ''}`} dots />
          </Card>
          {list.length >= 2 && (
            <Card>
              <ChartTitle title="Change from the session before" note="Longest hold, in seconds. Green up, red down." />
              <DeltaColumns labels={labels} values={list.map((s) => (s.prev ? s.longest - s.prev.longest : null))} unit=" s" />
            </Card>
          )}
          <Card>
            <ChartTitle title="Total time held" note="All sets added together" />
            <BarChart labels={labels} values={list.map((s) => s.totalSecs)} fmt={(v) => fmtSecs(v)} tipFmt={(v, i) => `${fmtSecs(v)} · ${list[i].nSets} set${list[i].nSets === 1 ? '' : 's'}`} />
          </Card>
          {list.some((s) => s.topW > 0) && (
            <Card>
              <ChartTitle title="Weight held" />
              <LineChart labels={labels} values={list.map((s) => s.topW)} tipFmt={(v) => (v ? v + ' lb' : 'Bodyweight')} dots />
            </Card>
          )}
        </>
      ) : timed ? (
        <>
          <Card>
            <ChartTitle title="Minutes per session" note="All rounds added together" />
            <BarChart labels={labels} values={list.map((s) => Math.round((s.totalSecs / 60) * 10) / 10)} tipFmt={(v, i) => `${fmtSecs(list[i].totalSecs)} · ${list[i].nSets} round${list[i].nSets === 1 ? '' : 's'}`} />
          </Card>
          {list.length >= 2 && (
            <Card>
              <ChartTitle title="Change from the session before" note="Minutes of work. Green up, red down." />
              <DeltaColumns labels={labels} values={list.map((s) => (s.prev ? Math.round(((s.totalSecs - s.prev.totalSecs) / 60) * 10) / 10 : null))} unit=" min" />
            </Card>
          )}
          <Card>
            <ChartTitle title="Rounds per session" />
            <BarChart labels={labels} values={list.map((s) => s.nSets)} tipFmt={(v) => `${v} round${v === 1 ? '' : 's'}`} />
          </Card>
        </>
      ) : bw ? (
        <>
          {BODYWEIGHT > 0 && (
            <>
              <Card>
                <ChartTitle title="Estimated max" note={`Your bodyweight (${BODYWEIGHT} lb) plus any added weight, worked out with your reps`} />
                <LineChart labels={labels} values={list.map((s) => s.m)} tipFmt={(v, i) => `${v} lb${list[i].topW ? ` (+${list[i].topW} lb added)` : ''}`} dots />
              </Card>
              {list.length >= 2 && (
                <Card>
                  <ChartTitle title="Change from the session before" note="Estimated max, in pounds. Green up, red down." />
                  <DeltaColumns labels={labels} values={list.map((s) => (s.prev ? s.m - s.prev.m : null))} unit=" lb" />
                </Card>
              )}
            </>
          )}
          <Card>
            <ChartTitle title="Best set" note="Most reps in a single set, each session" />
            <LineChart labels={labels} values={list.map((s) => s.bestReps)} tipFmt={(v) => v + ' reps'} dots />
          </Card>
          {list.length >= 2 && !BODYWEIGHT && (
            <Card>
              <ChartTitle title="Change from the session before" note="Best set, in reps. Green up, red down." />
              <DeltaColumns labels={labels} values={list.map((s) => (s.prev ? s.bestReps - s.prev.bestReps : null))} unit=" reps" />
            </Card>
          )}
          {list.some((s) => s.topW > 0) && (
            <Card>
              <ChartTitle title="Added weight" note="Heaviest vest, belt or plate you wore, each session" />
              <LineChart labels={labels} values={list.map((s) => s.topW)} tipFmt={(v, i) => (v ? `+${v} lb × ${list[i].repsAtTop}` : 'Bodyweight only')} dots />
            </Card>
          )}
          <Card>
            <ChartTitle title="Total reps" note="All sets added together, each session" />
            <BarChart labels={labels} values={list.map((s) => s.totalReps)} tipFmt={(v) => v + ' reps'} />
          </Card>
        </>
      ) : (
        <>
          <Card>
            <ChartTitle title="Estimated max" note="What you could lift once, worked out from your best set's weight and reps" />
            <LineChart labels={labels} values={list.map((s) => s.best1RM)} tipFmt={(v) => v + ' lb'} dots />
          </Card>
          {list.length >= 2 && (
            <Card>
              <ChartTitle title="Change from the session before" note="Estimated max, in pounds. Green up, red down." />
              <DeltaColumns labels={labels} values={list.map((s) => (s.prev ? s.best1RM - s.prev.best1RM : null))} unit=" lb" />
            </Card>
          )}
          <Card>
            <ChartTitle title="Heaviest weight used" />
            <LineChart labels={labels} values={list.map((s) => s.topW)} tipFmt={(v, i) => `${v} lb × ${Math.max(...list[i].sets.filter((x) => num(x.weight) === v).map((x) => num(x.reps)))}`} dots />
          </Card>
          <Card>
            <ChartTitle title="Volume" note="Weight × reps, all sets" />
            <BarChart labels={labels} values={list.map((s) => s.vol)} fmt={compact} tipFmt={(v) => v.toLocaleString() + ' lb'} />
          </Card>
        </>
      )}

      <Card className="space-y-0">
        <h3 className="text-xs font-semibold text-[#8E8E93] uppercase mb-1">Every session</h3>
        {list
          .slice()
          .reverse()
          .map((s, si) => (
            <div key={s.date + si} className="flex items-start justify-between gap-3 text-sm border-t border-[#F2F2F7] py-2">
              <div className="min-w-0">
                <p className="font-medium text-[#1C1C1E] flex items-center gap-1">
                  {parseISO(s.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  {s.pr && <Trophy className="w-3.5 h-3.5 text-[#E04F3E]" aria-label="Personal record" />}
                </p>
                <p className="text-xs text-[#636366] break-words">{setStr(s)}</p>
                {s.prev && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {hold ? (
                      <>
                        <Delta v={s.longest - s.prev.longest} unit=" s longest" />
                        {(s.topW || s.prev.topW) ? <Delta v={s.topW - s.prev.topW} unit=" lb" /> : null}
                      </>
                    ) : timed ? (
                      <>
                        <Delta v={s.nSets - s.prev.nSets} unit=" rounds" />
                        <Delta v={Math.round(((s.totalSecs - s.prev.totalSecs) / 60) * 10) / 10} unit=" min" digits={1} />
                      </>
                    ) : bw ? (
                      <>
                        {(s.topW || s.prev.topW) ? <Delta v={s.topW - s.prev.topW} unit=" lb added" /> : null}
                        <Delta v={s.bestReps - s.prev.bestReps} unit=" best set" />
                        {BODYWEIGHT > 0 && <Delta v={s.m - s.prev.m} unit=" lb est. max" />}
                        <Delta v={s.totalReps - s.prev.totalReps} unit=" total reps" />
                      </>
                    ) : (
                      <>
                        <Delta v={s.topW - s.prev.topW} unit=" lb" />
                        {s.topW === s.prev.topW && <Delta v={s.repsAtTop - s.prev.repsAtTop} unit=" reps at top weight" />}
                        <Delta v={s.best1RM - s.prev.best1RM} unit=" lb est. max" />
                      </>
                    )}
                  </div>
                )}
              </div>
              <span className="text-xs text-[#636366] shrink-0">{hold ? `best ${fmtSecs(s.longest)}` : timed ? `${fmtSecs(s.totalSecs)} total` : bw ? (BODYWEIGHT ? `max ${s.m} lb` : `${s.totalReps} reps`) : `max ${s.best1RM} lb`}</span>
            </div>
          ))}
      </Card>
    </div>
  );
}
