import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  Dumbbell,
  Calendar,
  TrendingUp,
  Settings,
  Plus,
  Check,
  Trash2,
  X,
  Link2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Repeat,
  Pencil,
  Image as ImageIcon,
  CheckSquare,
  Square,
  RotateCcw,
  Download,
  Upload,
  Copy,
  Play,
  Pause,
  Square as StopIcon,
  Timer,
  Minus as MinusIcon,
} from 'lucide-react';
import { DEFAULT_EXERCISES, DEFAULT_ROUTINES, GROUPS } from './exercises.js';
import { computeGroupStats, GroupStats, ExerciseStats, RANGES } from './Stats.jsx';

// One color per superset, in fixed order: A blue, B purple, C orange, D teal...
const SS_COLORS = ['#007AFF', '#AF52DE', '#FF9500', '#30B0C7', '#FF2D55', '#5856D6'];
const ssColor = (letter) => SS_COLORS[((letter || 'A').charCodeAt(0) - 65) % SS_COLORS.length];
const nextLetter = (list) => {
  const used = new Set(list.map((i) => i.supersetGroup).filter(Boolean));
  let c = 65;
  while (used.has(String.fromCharCode(c))) c++;
  return String.fromCharCode(c);
};
// Keep supersets tidy: a group must sit together and have 2+ exercises
const tidyGroups = (list) => {
  const out = list.map((i) => ({ ...i }));
  const seen = new Set();
  let prev = null;
  for (let k = 0; k < out.length; k++) {
    const g = out[k].supersetGroup;
    if (!g) { prev = null; continue; }
    if (g !== prev && seen.has(g)) {
      const L = nextLetter(out);
      for (let j = k; j < out.length && out[j].supersetGroup === g; j++) out[j].supersetGroup = L;
      seen.add(L); prev = L; continue;
    }
    seen.add(g); prev = g;
  }
  const n = {};
  out.forEach((i) => { if (i.supersetGroup) n[i.supersetGroup] = (n[i.supersetGroup] || 0) + 1; });
  out.forEach((i) => { if (i.supersetGroup && n[i.supersetGroup] < 2) i.supersetGroup = null; });
  return out;
};
// Where an item sits inside its superset run (for drawing the bracket)
const runInfo = (list, idx) => {
  const g = list[idx]?.supersetGroup;
  if (!g) return null;
  let a = idx, b = idx;
  while (a > 0 && list[a - 1].supersetGroup === g) a--;
  while (b < list.length - 1 && list[b + 1].supersetGroup === g) b++;
  return { g, color: ssColor(g), first: idx === a, last: idx === b, pos: idx - a + 1, size: b - a + 1 };
};

// A saved workout's key is its date, plus a suffix when there is more than one that day
const entryDate = (k) => k.slice(0, 10);

const QUICK_ACTIVITIES = ['Run', 'Bike', 'Swim', 'Walk', 'Abs', 'Climb', 'Hike', 'Stretch'];
// Stretch is logged with how long: under 30 minutes, or 30 minutes and up
const STRETCH_OPTIONS = ['Stretch <30 min', 'Stretch 30+ min'];
const ACTIVITY_VALUES = [...QUICK_ACTIVITIES, ...STRETCH_OPTIONS];
const isStretch = (a) => a === 'Stretch' || STRETCH_OPTIONS.includes(a);

// Local calendar date (toISOString is UTC, which flips to tomorrow after 7 pm Eastern)
const pad2 = (n) => String(n).padStart(2, '0');
const localISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayISO = () => localISO(new Date());
const prettyDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};

const estimate1RM = (weight, reps) => {
  const w = Number(weight) || 0;
  const r = Number(reps) || 0;
  if (w === 0 || r === 0) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30));
};

// localStorage can be missing or full; never let it break the app
const load = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) {
    return fallback;
  }
};
const store = (key, value) => {
  idbPut(key, value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
};

// A second copy of everything in IndexedDB. iPhone clears localStorage more readily,
// so on start-up anything missing from localStorage is restored from here.
const IDB_KEYS = ['wl_logs_v3', 'wl_activities_v3', 'wl_custom_v3', 'wl_photos_v3', 'wl_draft_v3', 'wl_profile_v3'];
// Which keys were missing from localStorage when the app opened (checked before anything is written)
const LS_MISSING = new Set(IDB_KEYS.filter((k) => { try { return !localStorage.getItem(k); } catch (e) { return true; } }));
let idbReady = false; // no IndexedDB writes until its saved copy has been read
const idbQueue = {};
let idbP = null;
const idb = () => {
  if (idbP) return idbP;
  idbP = new Promise((res) => {
    try {
      const r = indexedDB.open('ironbook', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch (e) {
      res(null);
    }
  });
  return idbP;
};
function idbPut(key, value) {
  if (!IDB_KEYS.includes(key)) return;
  if (!idbReady) { idbQueue[key] = value; return; }
  idb().then((db) => {
    if (!db) return;
    try { db.transaction('kv', 'readwrite').objectStore('kv').put(value, key); } catch (e) {}
  });
}
const idbGetAll = () =>
  idb().then(
    (db) =>
      new Promise((res) => {
        if (!db) return res({});
        const out = {};
        try {
          const tx = db.transaction('kv', 'readonly');
          const st = tx.objectStore('kv');
          IDB_KEYS.forEach((k) => {
            const g = st.get(k);
            g.onsuccess = () => { if (g.result !== undefined) out[k] = g.result; };
          });
          tx.oncomplete = () => res(out);
          tx.onerror = () => res(out);
        } catch (e) {
          res(out);
        }
      })
  );

// Shrink a photo before keeping it on the device
const shrinkPhoto = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const S = 256;
        const scale = Math.min(S / img.width, S / img.height);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = S;
        canvas.height = S;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, S, S);
        ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const fmtSecs = (secs) => {
  const n = Math.max(0, Math.round(Number(secs) || 0));
  return `${Math.floor(n / 60)}:${pad2(n % 60)}`;
};
const ROUND_CHOICES = [60, 120, 180, 300];
const REST_CHOICES = [0, 30, 60, 90];

const newSets = (last) =>
  last
    ? last.map((s) => ({ weight: '', reps: '', prevWeight: s.weight, prevReps: s.reps, done: false }))
    : [{ weight: '', reps: '', prevWeight: '', prevReps: '', done: false }];

export default function WorkoutLogger() {
  const hasDraft = () => (load('wl_draft_v3', {}).items || []).length > 0;
  const [activeTab, setActiveTab] = useState(() => (hasDraft() ? 'workout' : 'today'));
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [customExercises, setCustomExercises] = useState(() => load('wl_custom_v3', []));
  const [profile, setProfile] = useState(() => load('wl_profile_v3', {})); // { bodyweight }
  useEffect(() => { store('wl_profile_v3', profile); }, [profile]);
  const bodyweight = Number(profile.bodyweight) || 0;
  const exercises = [...DEFAULT_EXERCISES, ...customExercises];
  const routines = DEFAULT_ROUTINES;
  const [photos, setPhotos] = useState(() => load('wl_photos_v3', {}));
  const [logs, setLogs] = useState(() => load('wl_logs_v3', {}));
  const [activities, setActivities] = useState(() => load('wl_activities_v3', {}));

  // Workout tab state
  const [workoutMode, setWorkoutMode] = useState(() => (hasDraft() ? 'active' : 'list')); // 'list' | 'library' | 'active'
  const [filterGroup, setFilterGroup] = useState('All');
  // An in-progress workout survives a reload or the phone closing the page
  const [activeSessionName, setActiveSessionName] = useState(() => load('wl_draft_v3', {}).name || 'Free-Form Workout');
  const [activeItems, setActiveItems] = useState(() => load('wl_draft_v3', {}).items || []);
  const [activeDate, setActiveDate] = useState(() => load('wl_draft_v3', {}).date || todayISO());
  const [editingKey, setEditingKey] = useState(() => load('wl_draft_v3', {}).key || null);
  useEffect(() => {
    store('wl_draft_v3', { name: activeSessionName, items: activeItems, date: activeDate, key: editingKey });
  }, [activeSessionName, activeItems, activeDate, editingKey]);
  const [openEntry, setOpenEntry] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [linkSel, setLinkSel] = useState([]);

  // History calendar state
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // Progress tab state
  const [progressExId, setProgressExId] = useState('shoulder-press');
  const [progressView, setProgressView] = useState('groups'); // 'groups' | 'exercise'
  const [range, setRange] = useState('12w');

  // Setup state
  const [newExName, setNewExName] = useState('');
  const [newExGroup, setNewExGroup] = useState('Shoulders');
  const [newExType, setNewExType] = useState('weighted');
  const singlePhotoRef = useRef(null);
  const [uploadingExId, setUploadingExId] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Toast
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);
  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  };

  // --- Persistence: this device first, then your Claude account ---
  useEffect(() => { store('wl_custom_v3', customExercises); }, [customExercises]);
  useEffect(() => {
    if (!store('wl_photos_v3', photos)) showToast('Phone storage is full; photo not kept');
  }, [photos]);
  useEffect(() => { store('wl_logs_v3', logs); }, [logs]);
  useEffect(() => { store('wl_activities_v3', activities); }, [activities]);

  useEffect(() => {
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
    idbGetAll().then((saved) => {
      const missing = (k) => LS_MISSING.has(k);
      idbReady = true;
      if (saved.wl_logs_v3 && missing('wl_logs_v3') && Object.keys(saved.wl_logs_v3).length) setLogs(saved.wl_logs_v3);
      if (saved.wl_activities_v3 && missing('wl_activities_v3')) setActivities(saved.wl_activities_v3);
      if (saved.wl_custom_v3 && missing('wl_custom_v3')) setCustomExercises(saved.wl_custom_v3);
      if (saved.wl_photos_v3 && missing('wl_photos_v3')) setPhotos(saved.wl_photos_v3);
      if (saved.wl_profile_v3 && missing('wl_profile_v3')) setProfile(saved.wl_profile_v3);
      if (saved.wl_draft_v3 && missing('wl_draft_v3') && (saved.wl_draft_v3.items || []).length) {
        const d = saved.wl_draft_v3;
        setActiveItems(d.items); setActiveSessionName(d.name || 'Workout'); if (d.date) setActiveDate(d.date); setEditingKey(d.key || null);
      }
      // write anything that changed while we were reading, and make sure both copies exist from now on
      IDB_KEYS.forEach((k) => {
        if (k in idbQueue && !(missing(k) && saved[k])) idbPut(k, idbQueue[k]);
        else if (!saved[k]) { const v = load(k, null); if (v !== null) idbPut(k, v); }
      });
    });
  }, []);

  const [sync, setSync] = useState('local'); // 'local' | 'connecting' | 'synced' | 'offline'
  const syncRef = useRef({ col: null, ready: false, chains: {}, pending: {} });

  const pushDoc = (key, data) => {
    const s = syncRef.current;
    if (!s.col) return;
    if (!s.ready) {
      s.pending[key] = data; // sent once the account has answered
      return;
    }
    const prev = s.chains[key] || Promise.resolve();
    s.chains[key] = prev
      .then(() => s.col.doc(key).set(data))
      .catch((e) => {
        console.warn('Sync write failed', e);
        setSync('offline');
      });
  };

  const deleteDoc = (key) => {
    const s = syncRef.current;
    if (!s.col || !s.ready) return;
    const prev = s.chains[key] || Promise.resolve();
    s.chains[key] = prev.then(() => s.col.doc(key).delete()).catch((e) => console.warn('Sync delete failed', e));
  };

  useEffect(() => {
    let unsub = null;
    let timer = null;
    let cancelled = false;
    (async () => {
      if (!window.claude || !window.claude.use) return;
      setSync('connecting');
      const db = await window.claude.use('db');
      const user = await window.claude.use('user');
      const id = user ? await user.id() : null;
      if (cancelled) return;
      if (!db || !id) {
        setSync('local');
        return;
      }
      const s = syncRef.current;
      s.col = db.collection('data/users/' + id);
      timer = setTimeout(() => setSync((v) => (v === 'synced' ? v : 'offline')), 10000);
      unsub = s.col.onSnapshot(
        (snap) => {
          if (snap.metadata.fromCache) return;
          clearTimeout(timer);
          const rLogs = {};
          const rActs = {};
          let rCustom = null;
          snap.docs.forEach((d) => {
            const v = d.data() || {};
            if (d.id.startsWith('log_')) rLogs[d.id.slice(4)] = v;
            else if (d.id.startsWith('act_')) rActs[d.id.slice(4)] = v.list || [];
            else if (d.id === 'custom') rCustom = v.exercises || [];
            else if (d.id === 'profile' && !snap.metadata.hasPendingWrites) setProfile({ bodyweight: v.bodyweight || '' });
          });
          if (!s.ready) {
            // First answer from the account: keep anything made on this device that the
            // account doesn't have yet, and send it up.
            s.ready = true;
            const localLogs = load('wl_logs_v3', {});
            const localActs = load('wl_activities_v3', {});
            const localCustom = load('wl_custom_v3', []);
            const toPush = { ...s.pending };
            Object.keys(localLogs).forEach((k) => {
              if (!rLogs[k]) { rLogs[k] = localLogs[k]; toPush['log_' + k] = localLogs[k]; }
            });
            Object.keys(localActs).forEach((k) => {
              if (!rActs[k] && localActs[k].length) { rActs[k] = localActs[k]; toPush['act_' + k] = { list: localActs[k] }; }
            });
            const remoteIds = new Set((rCustom || []).map((e) => e.id));
            const extra = localCustom.filter((e) => !remoteIds.has(e.id));
            if (extra.length) {
              rCustom = [...(rCustom || []), ...extra];
              toPush.custom = { exercises: rCustom };
            }
            Object.entries(s.pending).forEach(([k, v]) => {
              if (k.startsWith('log_')) rLogs[k.slice(4)] = v;
              else if (k.startsWith('act_')) rActs[k.slice(4)] = v.list;
              else if (k === 'custom') rCustom = v.exercises;
            });
            s.pending = {};
            Object.entries(toPush).forEach(([k, v]) => pushDoc(k, v));
          }
          setLogs(rLogs);
          setActivities(rActs);
          if (rCustom) setCustomExercises(rCustom);
          setSync('synced');
        },
        (err) => {
          clearTimeout(timer);
          console.warn('Sync stopped', err);
          setSync('offline');
        }
      );
    })().catch(() => setSync('local'));
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (unsub) unsub();
    };
  }, []);

  // Helper: get most recent previous session sets for an exercise
  const getLastPerformance = (exId, before = activeDate) => {
    const dates = Object.keys(logs)
      .filter((k) => entryDate(k) < before && k !== editingKey)
      .sort()
      .reverse();
    for (const d of dates) {
      const match = (logs[d]?.items || []).find((i) => i.exerciseId === exId);
      if (match && match.sets.length > 0) return match.sets;
    }
    return null;
  };

  const makeItem = (exId, before) => {
    const last = getLastPerformance(exId, before);
    const ex = exercises.find((e) => e.id === exId);
    const base = { instanceId: `${exId}-${Math.random().toString(36).slice(2, 7)}`, exerciseId: exId, supersetGroup: null };
    if (ex && ex.type === 'hold') {
      return {
        ...base,
        kind: 'hold',
        restSecs: 30,
        sets: last
          ? last.map((s) => ({ weight: '', secs: '', prevWeight: s.weight || '', prevSecs: s.secs || '', done: false }))
          : [{ weight: '', secs: '', prevWeight: '', prevSecs: '', done: false }],
      };
    }
    if (ex && ex.type === 'timed') {
      return {
        ...base,
        roundSecs: (last && Number(last[0]?.secs)) || 180,
        restSecs: 60,
        sets: last
          ? last.map((s) => ({ secs: '', prevSecs: s.secs, done: false }))
          : [{ secs: '', prevSecs: '', done: false }],
      };
    }
    return { ...base, sets: newSets(last) };
  };

  const updateItem = (instanceId, patch) =>
    setActiveItems((prev) => prev.map((it) => (it.instanceId === instanceId ? { ...it, ...patch } : it)));

  // Don't let a new workout wipe one that's under way
  const workoutBusy = () => activeItems.length > 0 && (editingKey || activeItems.some((i) => i.sets.some((x) => x.done)));
  const guardNew = () => {
    if (!workoutBusy()) return true;
    showToast('Finish or discard the workout in progress first');
    setWorkoutMode('list');
    setActiveTab('workout');
    return false;
  };
  const beginWorkout = (name, items, mode) => {
    setActiveSessionName(name);
    setActiveItems(items);
    setActiveDate(todayISO());
    setEditingKey(null);
    setWorkoutMode(mode);
    setActiveTab('workout');
    window.scrollTo(0, 0);
  };
  const startRoutine = (routine) => {
    if (!guardNew()) return;
    const today = todayISO();
    beginWorkout(routine.name, routine.exerciseIds.filter((id) => exercises.some((e) => e.id === id)).map((id) => makeItem(id, today)), 'active');
  };
  const startFreeForm = () => {
    if (!guardNew()) return;
    beginWorkout('Free-Form Workout', [], 'library');
  };

  const entrySummary = (e) => {
    let sets = 0, vol = 0, secs = 0;
    (e.items || []).forEach((it) => {
      const ex = exercises.find((x) => x.id === it.exerciseId);
      (it.sets || []).forEach((st) => {
        sets++;
        if (ex?.type === 'timed' || ex?.type === 'hold') secs += Number(st.secs) || 0;
        else vol += (Number(st.weight) || 0) * (Number(st.reps) || 0);
      });
    });
    const parts = [`${(e.items || []).length} exercise${(e.items || []).length === 1 ? '' : 's'}`, `${sets} set${sets === 1 ? '' : 's'}`];
    if (vol) parts.push(`${vol >= 10000 ? Math.round(vol / 1000) + 'k' : vol.toLocaleString()} lb`);
    if (secs) parts.push(`${Math.round(secs / 60)} min`);
    return parts.join(' · ');
  };

  const editEntry = (key) => {
    if (editingKey !== key && !guardNew()) return;
    const e = logs[key];
    if (!e) return;
    setActiveItems(
      (e.items || []).map((it) => {
        const ex = exercises.find((x) => x.id === it.exerciseId);
        const base = { instanceId: `${it.exerciseId}-${Math.random().toString(36).slice(2, 7)}`, exerciseId: it.exerciseId, supersetGroup: it.supersetGroup || null };
        if (ex?.type === 'hold') {
          return { ...base, kind: 'hold', restSecs: 30, sets: (it.sets || []).map((x) => ({ weight: x.weight ?? '', secs: x.secs ?? '', prevWeight: '', prevSecs: '', done: !!x.done })) };
        }
        if (ex?.type === 'timed') {
          return { ...base, roundSecs: Number(it.sets?.[0]?.secs) || 180, restSecs: 60, sets: (it.sets || []).map((x) => ({ secs: x.secs, prevSecs: '', done: true })) };
        }
        const sets = (it.sets || []).map((x) => ({ weight: x.weight ?? '', reps: x.reps ?? '', prevWeight: '', prevReps: '', done: !!x.done }));
        return { ...base, sets: sets.length ? sets : newSets(null) };
      })
    );
    setActiveSessionName(e.name || 'Workout');
    setActiveDate(entryDate(key));
    setEditingKey(key);
    setWorkoutMode('active');
    window.scrollTo(0, 0);
  };

  const repeatEntry = (key) => {
    if (!guardNew()) return;
    const e = logs[key];
    if (!e) return;
    const today = todayISO();
    beginWorkout(
      e.name || 'Workout',
      (e.items || []).filter((it) => exercises.some((x) => x.id === it.exerciseId)).map((it) => ({ ...makeItem(it.exerciseId, today), supersetGroup: it.supersetGroup || null })),
      'active'
    );
  };

  const deleteEntry = (key) => {
    setLogs((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    deleteDoc('log_' + key);
    setConfirmDel(null);
    setOpenEntry(null);
    showToast('Workout deleted');
  };

  const discardActive = () => {
    setActiveItems([]);
    setEditingKey(null);
    setActiveSessionName('Free-Form Workout');
    setConfirmDiscard(false);
    setWorkoutMode('list');
  };

  const toggleExerciseInSession = (exId) => {
    const exists = activeItems.find((i) => i.exerciseId === exId);
    if (exists) {
      setActiveItems(tidyGroups(activeItems.filter((i) => i.exerciseId !== exId)));
    } else {
      setActiveItems([...activeItems, makeItem(exId)]);
    }
  };

  const updateSet = (instanceId, setIdx, field, value) => {
    setActiveItems((prev) =>
      prev.map((item) => {
        if (item.instanceId !== instanceId) return item;
        const sets = [...item.sets];
        sets[setIdx] = { ...sets[setIdx], [field]: value };
        return { ...item, sets };
      })
    );
  };

  const toggleSetDone = (instanceId, setIdx) => {
    setActiveItems((prev) =>
      prev.map((item) => {
        if (item.instanceId !== instanceId) return item;
        const sets = [...item.sets];
        const s = sets[setIdx];
        sets[setIdx] = {
          ...s,
          ...(item.kind === 'hold'
            ? { secs: s.secs !== '' ? s.secs : s.prevSecs || '30', weight: s.weight !== '' ? s.weight : s.prevWeight || '' }
            : item.roundSecs
            ? { secs: s.secs ? s.secs : String(item.roundSecs) }
            : {
                weight: s.weight !== '' ? s.weight : s.prevWeight || '',
                reps: s.reps !== '' ? s.reps : s.prevReps || '',
              }),
          done: !s.done,
        };
        return { ...item, sets };
      })
    );
  };

  const addSet = (instanceId) => {
    setActiveItems((prev) =>
      prev.map((item) => {
        if (item.instanceId !== instanceId) return item;
        const lastSet = item.sets[item.sets.length - 1] || {};
        if (item.roundSecs) return { ...item, sets: [...item.sets, { secs: '', prevSecs: '', done: false }] };
        if (item.kind === 'hold')
          return { ...item, sets: [...item.sets, { weight: '', secs: '', prevWeight: lastSet.weight || lastSet.prevWeight || '', prevSecs: lastSet.secs || lastSet.prevSecs || '', done: false }] };
        return {
          ...item,
          sets: [
            ...item.sets,
            { weight: '', reps: '', prevWeight: lastSet.weight || lastSet.prevWeight || '', prevReps: lastSet.reps || lastSet.prevReps || '', done: false },
          ],
        };
      })
    );
  };

  const removeSet = (instanceId, setIdx) => {
    setActiveItems((prev) =>
      prev.map((item) => {
        if (item.instanceId !== instanceId) return item;
        return { ...item, sets: item.sets.filter((_, i) => i !== setIdx) };
      })
    );
  };

  // Link this exercise with the next one. Chains of 3+ (giant sets) share one letter.
  const toggleSuperset = (idx) => {
    if (idx >= activeItems.length - 1) return;
    setActiveItems((prev) => {
      const next = [...prev];
      const cur = next[idx], nb = next[idx + 1];
      if (cur.supersetGroup && cur.supersetGroup === nb.supersetGroup) {
        // split the chain between these two
        const g = cur.supersetGroup, L = nextLetter(next);
        for (let k = idx + 1; k < next.length && next[k].supersetGroup === g; k++) next[k] = { ...next[k], supersetGroup: L };
      } else {
        const L = cur.supersetGroup || nb.supersetGroup || nextLetter(next);
        const old = nb.supersetGroup;
        next[idx] = { ...cur, supersetGroup: L };
        for (let k = idx + 1; k < next.length && (k === idx + 1 || (old && next[k].supersetGroup === old)); k++) next[k] = { ...next[k], supersetGroup: L };
      }
      return tidyGroups(next);
    });
  };

  // Tick any exercises, then link them: they move together where the first one was
  const confirmLink = () => {
    if (linkSel.length < 2) return;
    setActiveItems((prev) => {
      const firstIdx = prev.findIndex((i) => linkSel.includes(i.instanceId));
      const sel = prev.filter((i) => linkSel.includes(i.instanceId));
      const rest = prev.filter((i) => !linkSel.includes(i.instanceId));
      const L = nextLetter(rest);
      const at = prev.slice(0, firstIdx).filter((i) => !linkSel.includes(i.instanceId)).length;
      return tidyGroups([...rest.slice(0, at), ...sel.map((i) => ({ ...i, supersetGroup: L })), ...rest.slice(at)]);
    });
    showToast(linkSel.length > 2 ? `Circuit of ${linkSel.length} linked` : 'Superset linked');
    setLinkMode(false);
    setLinkSel([]);
  };
  const unlinkGroup = (g) => setActiveItems((prev) => prev.map((i) => (i.supersetGroup === g ? { ...i, supersetGroup: null } : i)));


  // --- Round timer for timed exercises (boxing, jump rope) ---
  const [timer, setTimer] = useState(null); // { instanceId, setIdx, phase: 'work'|'rest', total, endsAt, left }
  const [, setTick] = useState(0);
  const audioRef = useRef(null);
  const wakeRef = useRef(null);

  const beep = (times = 1, freq = 880) => {
    try {
      const ctx = audioRef.current;
      if (!ctx) return;
      for (let k = 0; k < times; k++) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = freq;
        o.connect(g);
        g.connect(ctx.destination);
        const t0 = ctx.currentTime + k * 0.35;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
        o.start(t0);
        o.stop(t0 + 0.3);
      }
    } catch (e) {}
    try { navigator.vibrate && navigator.vibrate(times > 1 ? [200, 100, 200] : 300); } catch (e) {}
  };

  const keepAwake = async (on) => {
    try {
      if (on && navigator.wakeLock && !wakeRef.current) wakeRef.current = await navigator.wakeLock.request('screen');
      if (!on && wakeRef.current) { await wakeRef.current.release(); wakeRef.current = null; }
    } catch (e) {}
  };

  const startRound = (item) => {
    try {
      if (!audioRef.current) audioRef.current = new (window.AudioContext || window.webkitAudioContext)();
      audioRef.current.resume && audioRef.current.resume();
    } catch (e) {}
    const hold = item.kind === 'hold';
    let setIdx = item.sets.findIndex((s) => !s.done);
    let total = item.roundSecs;
    if (setIdx === -1) {
      setIdx = item.sets.length;
      const last = item.sets[item.sets.length - 1] || {};
      const fresh = hold
        ? { weight: '', secs: '', prevWeight: last.weight || last.prevWeight || '', prevSecs: last.secs || last.prevSecs || '', done: false }
        : { secs: '', prevSecs: '', done: false };
      if (hold) total = Number(fresh.prevSecs) || 30;
      setActiveItems((prev) => prev.map((it) => (it.instanceId === item.instanceId ? { ...it, sets: [...it.sets, fresh] } : it)));
    } else if (hold) {
      const st = item.sets[setIdx];
      total = Number(st.secs) || Number(st.prevSecs) || 30;
    }
    setTimer({ instanceId: item.instanceId, name: exercises.find((e) => e.id === item.exerciseId)?.name || '', label: hold ? 'Hold' : 'Round', setIdx, phase: 'work', total, endsAt: Date.now() + total * 1000, left: null });
    keepAwake(true);
    beep(1, 660);
  };

  const finishRound = (t, secsDone) => {
    setActiveItems((prev) =>
      prev.map((it) => {
        if (it.instanceId !== t.instanceId) return it;
        const sets = [...it.sets];
        const st = sets[t.setIdx];
        if (st) sets[t.setIdx] = { ...st, secs: String(secsDone), done: true, ...(st.prevWeight !== undefined && st.weight === '' && st.prevWeight ? { weight: st.prevWeight } : {}) };
        return { ...it, sets };
      })
    );
  };

  const timerLeft = timer ? (timer.left !== null ? timer.left : Math.max(0, (timer.endsAt - Date.now()) / 1000)) : 0;

  useEffect(() => {
    if (!timer || timer.left !== null) return;
    const id = setInterval(() => {
      const left = (timer.endsAt - Date.now()) / 1000;
      if (left > 0) { setTick((n) => n + 1); return; }
      clearInterval(id);
      if (timer.phase === 'work') {
        finishRound(timer, timer.total);
        beep(3, 880);
        const item = activeItems.find((i) => i.instanceId === timer.instanceId);
        const rest = item ? item.restSecs : 0;
        if (rest > 0) {
          setTimer({ ...timer, phase: 'rest', total: rest, endsAt: Date.now() + rest * 1000, left: null });
        } else {
          setTimer(null);
          keepAwake(false);
          showToast(`${timer.label || 'Round'} ${timer.setIdx + 1} done`);
        }
      } else {
        beep(2, 660);
        setTimer(null);
        keepAwake(false);
        showToast('Rest over. Start the next round when ready');
      }
    }, 250);
    return () => clearInterval(id);
  }, [timer]);

  const pauseTimer = () => {
    if (!timer) return;
    if (timer.left === null) setTimer({ ...timer, left: Math.max(0, (timer.endsAt - Date.now()) / 1000) });
    else setTimer({ ...timer, endsAt: Date.now() + timer.left * 1000, left: null });
  };
  const stopTimer = () => {
    if (!timer) return;
    if (timer.phase === 'work') {
      const done = Math.round(timer.total - timerLeft);
      if (done >= 5) finishRound(timer, done); // keep the part of the round you did
    }
    setTimer(null);
    keepAwake(false);
  };

  const saveActiveWorkout = () => {
    if (activeItems.length === 0) return;
    const entry = {
      name: activeSessionName,
      items: activeItems.map((i) => ({
        exerciseId: i.exerciseId,
        supersetGroup: i.supersetGroup,
        sets: i.sets
          .filter((s) => (i.kind === 'hold' ? s.done || s.secs !== '' : i.roundSecs ? s.done : s.done || s.reps !== '' || s.weight !== ''))
          .map((s) =>
            i.kind === 'hold'
              ? { weight: s.weight, secs: s.secs || s.prevSecs || '30', done: s.done }
              : i.roundSecs
              ? { secs: s.secs || String(i.roundSecs), done: true }
              : { weight: s.weight, reps: s.reps, done: s.done }
          ),
      })).filter((it) => it.sets.length > 0), // skipped exercises aren't saved
    };
    if (!entry.items.length) {
      showToast('Log at least one set before saving');
      return;
    }
    let key = editingKey && entryDate(editingKey) === activeDate ? editingKey : null;
    if (!key) key = logs[activeDate] ? `${activeDate}_${Math.random().toString(36).slice(2, 6)}` : activeDate;
    const oldKey = editingKey && editingKey !== key ? editingKey : null; // date was changed while editing
    entry.date = activeDate;
    setLogs((prev) => {
      const next = { ...prev, [key]: entry };
      if (oldKey) delete next[oldKey];
      return next;
    });
    pushDoc('log_' + key, entry);
    if (oldKey) deleteDoc('log_' + oldKey);
    stopTimer();
    setActiveItems([]);
    setEditingKey(null);
    setActiveSessionName('Free-Form Workout');
    setWorkoutMode('list');
    setOpenEntry(key);
    window.scrollTo(0, 0);
    showToast(`Saved: ${entry.name}`);
  };

  const [stretchPick, setStretchPick] = useState(false);
  const setStretch = (choice) => {
    const dayActs = activities[selectedDate] || [];
    const list = [...dayActs.filter((a) => !isStretch(a)), ...(choice ? [choice] : [])];
    setActivities((prev) => ({ ...prev, [selectedDate]: list }));
    pushDoc('act_' + selectedDate, { list });
    setStretchPick(false);
  };

  const toggleQuickActivity = (act) => {
    const dayActs = activities[selectedDate] || [];
    const list = dayActs.includes(act) ? dayActs.filter((a) => a !== act) : [...dayActs, act];
    setActivities((prev) => ({ ...prev, [selectedDate]: list }));
    pushDoc('act_' + selectedDate, { list });
  };

  const handleSinglePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    const exId = uploadingExId;
    e.target.value = '';
    if (!file || !exId) return;
    try {
      const url = await shrinkPhoto(file);
      setPhotos((prev) => ({ ...prev, [exId]: url }));
    } catch (err) {
      showToast('Could not read that photo');
    }
    setUploadingExId(null);
  };

  const addCustomExercise = () => {
    if (!newExName.trim()) return;
    const id = `custom-${Date.now()}`;
    const next = [...customExercises, { id, name: newExName.trim(), group: newExGroup, type: newExType }];
    setCustomExercises(next);
    pushDoc('custom', { exercises: next });
    setNewExName('');
    showToast('Added to library');
  };

  // --- Backup & restore: one .json file holding everything ---
  const restoreRef = useRef(null);
  const [restorePreview, setRestorePreview] = useState(null); // parsed backup waiting for a choice
  const [confirmReplace, setConfirmReplace] = useState(false);

  const backupText = () =>
    JSON.stringify(
      {
        app: 'workout-logger',
        format: 1,
        exportedAt: new Date().toISOString(),
        logs,
        activities,
        customExercises,
        photos,
        profile,
      },
      null,
      1
    );

  const downloadBackup = async () => {
    const filename = `ironbook-backup-${todayISO()}.json`;
    const data = backupText();
    try {
      const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
      if (dl) {
        await dl.save({ filename, data });
        showToast('Backup saved');
        return;
      }
      // Outside Claude (your own website). On iPhone the share sheet lets you save to Files or iCloud Drive.
      const file = typeof File !== 'undefined' ? new File([data], filename, { type: 'application/json' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
        try {
          await navigator.share({ files: [file], title: 'Ironbook backup' });
          showToast('Backup ready');
        } catch (err) {
          if (err && err.name !== 'AbortError') showToast('Could not share the backup; try Copy backup');
        }
        return;
      }
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast('Backup saved');
    } catch (e) {
      showToast('Save was blocked; try Copy backup');
    }
  };

  const copyBackup = async () => {
    try {
      await navigator.clipboard.writeText(backupText());
      showToast('Backup copied; paste it into a note or email');
    } catch (e) {
      showToast('Copy was blocked');
    }
  };

  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  const readBackup = (text) => {
    const b = JSON.parse(text);
    if (!isObj(b) || b.app !== 'workout-logger') throw new Error('not ours');
    const logsIn = {};
    Object.entries(isObj(b.logs) ? b.logs : {}).forEach(([d, v]) => {
      if (/^\d{4}-\d{2}-\d{2}(_[a-z0-9]{1,12})?$/.test(d) && isObj(v) && Array.isArray(v.items)) {
        logsIn[d] = {
          name: String(v.name || 'Workout').slice(0, 80),
          date: d.slice(0, 10),
          items: v.items
            .filter((it) => isObj(it) && typeof it.exerciseId === 'string')
            .map((it) => ({
              exerciseId: it.exerciseId,
              supersetGroup: typeof it.supersetGroup === 'string' ? it.supersetGroup.slice(0, 2) : null,
              sets: (Array.isArray(it.sets) ? it.sets : []).map((st) =>
                st && st.secs !== undefined
                  ? { secs: String(Number(st.secs) || 0), done: !!st.done, ...(st.weight !== undefined ? { weight: String(st.weight ?? '') } : {}) }
                  : { weight: String(st?.weight ?? ''), reps: String(st?.reps ?? ''), done: !!st?.done }
              ),
            })),
        };
      }
    });
    const actsIn = {};
    Object.entries(isObj(b.activities) ? b.activities : {}).forEach(([d, v]) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Array.isArray(v)) actsIn[d] = v.filter((a) => ACTIVITY_VALUES.includes(a));
    });
    const customIn = (Array.isArray(b.customExercises) ? b.customExercises : [])
      .filter((e) => isObj(e) && typeof e.id === 'string' && typeof e.name === 'string')
      .map((e) => ({ id: e.id, name: e.name.slice(0, 80), group: String(e.group || 'Other'), type: ['bodyweight', 'timed', 'hold'].includes(e.type) ? e.type : 'weighted' }));
    const photosIn = {};
    Object.entries(isObj(b.photos) ? b.photos : {}).forEach(([k, v]) => {
      if (typeof v === 'string' && v.startsWith('data:image/')) photosIn[k] = v;
    });
    const profileIn = isObj(b.profile) && Number(b.profile.bodyweight) > 0 ? { bodyweight: String(Number(b.profile.bodyweight)) } : null;
    return { exportedAt: b.exportedAt, logs: logsIn, activities: actsIn, customExercises: customIn, photos: photosIn, profile: profileIn };
  };

  const onRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setRestorePreview(readBackup(await file.text()));
      setConfirmReplace(false);
    } catch (err) {
      showToast("That file isn't an Ironbook backup");
    }
  };

  const applyRestore = (mode) => {
    const b = restorePreview;
    if (!b) return;
    let nLogs, nActs, nCustom;
    if (mode === 'replace') {
      Object.keys(logs).filter((d) => !b.logs[d]).forEach((d) => deleteDoc('log_' + d));
      Object.keys(activities).filter((d) => !b.activities[d]).forEach((d) => deleteDoc('act_' + d));
      nLogs = b.logs;
      nActs = b.activities;
      nCustom = b.customExercises;
      setPhotos(b.photos);
      if (b.profile) { setProfile(b.profile); pushDoc('profile', b.profile); }
    } else {
      nLogs = { ...logs, ...b.logs };
      nActs = { ...activities };
      Object.entries(b.activities).forEach(([d, list]) => {
        nActs[d] = Array.from(new Set([...(nActs[d] || []), ...list]));
      });
      const ids = new Set(customExercises.map((x) => x.id));
      nCustom = [...customExercises, ...b.customExercises.filter((x) => !ids.has(x.id))];
      setPhotos((prev) => ({ ...prev, ...b.photos }));
      if (b.profile && !bodyweight) { setProfile(b.profile); pushDoc('profile', b.profile); }
    }
    setLogs(nLogs);
    setActivities(nActs);
    setCustomExercises(nCustom);
    Object.keys(b.logs).forEach((d) => pushDoc('log_' + d, nLogs[d]));
    Object.keys(b.activities).forEach((d) => pushDoc('act_' + d, { list: nActs[d] }));
    pushDoc('custom', { exercises: nCustom });
    setRestorePreview(null);
    showToast(mode === 'replace' ? 'Data replaced from backup' : 'Backup merged in');
  };

  const thumbSrc = (exId) => {
    if (photos[exId]) return photos[exId];
    const ex = exercises.find((e) => e.id === exId);
    return ex && ex.img ? `img/${exId}.jpg` : null;
  };

  const Thumbnail = ({ exId, size = 'md' }) => {
    const src = thumbSrc(exId);
    const dims = size === 'sm' ? 'w-11 h-11' : 'w-14 h-14';
    return (
      <div className={`${dims} shrink-0 rounded-xl bg-white border border-[#E5E5EA] flex items-center justify-center overflow-hidden`}>
        {src ? (
          <img src={src} alt="" loading="lazy" className="w-full h-full object-contain" />
        ) : (
          <div className="flex flex-col items-center justify-center text-[#AEAEB2]">
            <ImageIcon className="w-4 h-4" />
            <span className="text-[7px] font-semibold tracking-wider mt-0.5">PHOTO</span>
          </div>
        )}
      </div>
    );
  };

  // --- RENDER TABS ---
  const renderToday = () => {
    const dayActs = activities[selectedDate] || [];
    const dayKeys = Object.keys(logs).filter((k) => entryDate(k) === selectedDate).sort();
    const isToday = selectedDate === todayISO();
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="logo.png" alt="" className="w-10 h-10 rounded-xl" />
            <h1 className="text-3xl font-bold tracking-tight text-[#1C1C1E]">Today</h1>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="bg-white border border-[#E5E5EA] rounded-xl px-3 py-1.5 text-sm font-medium text-[#1C1C1E]"
          />
        </div>

        {(dayKeys.length > 0 || dayActs.length > 0) && (
          <div className="bg-white rounded-2xl border border-[#E5E5EA] p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider">
              {isToday ? 'Logged today' : `Logged ${prettyDate(selectedDate)}`}
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {dayKeys.map((k) => (
                <button
                  key={k}
                  onClick={() => { setActiveTab('workout'); setWorkoutMode('list'); setOpenEntry(k); window.scrollTo(0, 0); }}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#1E7B3A] bg-[#34C759]/12 px-2.5 py-1 rounded-full max-w-full"
                >
                  <Dumbbell className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{logs[k].name}</span>
                </button>
              ))}
              {dayActs.map((a) => (
                <span key={a} className="inline-flex items-center gap-1 text-sm font-semibold text-[#007AFF] bg-[#007AFF]/10 px-2.5 py-1 rounded-full">
                  <Check className="w-3.5 h-3.5" /> {a}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-[#E5E5EA] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider">Lift</h2>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {routines.map((r) => (
              <button
                key={r.id}
                onClick={() => startRoutine(r)}
                className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBEF] transition text-left"
              >
                <Thumbnail exId={r.exerciseIds[0]} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[#1C1C1E] truncate">{r.name}</p>
                  <p className="text-xs text-[#8E8E93]">{r.exerciseIds.length} exercises</p>
                </div>
                <span className="text-xs font-semibold text-white bg-[#1C1C1E] px-3 py-1.5 rounded-lg">Start</span>
              </button>
            ))}
          </div>
          <button
            onClick={startFreeForm}
            className="w-full py-2.5 rounded-xl bg-[#E04F3E] text-white font-semibold text-sm hover:opacity-95 transition"
          >
            Start Free-Form Workout
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5EA] p-4 space-y-3">
          <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider">Did the thing</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {QUICK_ACTIVITIES.map((act) => {
              if (act === 'Stretch') {
                const got = dayActs.find(isStretch);
                return (
                  <button
                    key={act}
                    onClick={() => (got ? setStretch(null) : setStretchPick(!stretchPick))}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border transition text-left ${
                      got ? 'bg-[#007AFF]/10 border-[#007AFF] text-[#007AFF]' : stretchPick ? 'bg-white border-[#007AFF] text-[#1C1C1E]' : 'bg-[#F5F5F7] border-transparent text-[#1C1C1E]'
                    }`}
                    aria-expanded={stretchPick}
                  >
                    {got ? <CheckSquare className="w-5 h-5 shrink-0" /> : <Square className="w-5 h-5 text-[#8E8E93] shrink-0" />}
                    <span className="font-medium text-sm leading-tight">
                      Stretch{got && got !== 'Stretch' ? <span className="block text-xs font-semibold">{got.replace('Stretch ', '')}</span> : null}
                    </span>
                  </button>
                );
              }
              const checked = dayActs.includes(act);
              return (
                <button
                  key={act}
                  onClick={() => toggleQuickActivity(act)}
                  className={`flex items-center gap-2.5 p-3 rounded-xl border transition ${
                    checked ? 'bg-[#007AFF]/10 border-[#007AFF] text-[#007AFF]' : 'bg-[#F5F5F7] border-transparent text-[#1C1C1E]'
                  }`}
                >
                  {checked ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-[#8E8E93]" />}
                  <span className="font-medium text-sm">{act}</span>
                </button>
              );
            })}
            {stretchPick && !dayActs.some(isStretch) && (
              <div className="col-span-2 rounded-xl bg-[#007AFF]/5 border border-[#007AFF]/30 p-2.5 space-y-2">
                <p className="text-xs font-semibold text-[#007AFF]">How long did you stretch?</p>
                <div className="grid grid-cols-2 gap-2">
                  {STRETCH_OPTIONS.map((o) => (
                    <button key={o} onClick={() => setStretch(o)} className="py-2.5 rounded-lg bg-[#007AFF] text-white text-sm font-semibold">
                      {o === STRETCH_OPTIONS[0] ? 'Under 30 min' : '30 min or more'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // The Workout tab's front page: one card per workout, newest first
  const renderWorkoutList = () => {
    // Workouts and check-off days together, newest first (a day's workouts, then its check-offs)
    const rows = [
      ...Object.keys(logs).map((k) => ({ k, date: entryDate(k), sort: entryDate(k) + '|b' + k })),
      ...Object.keys(activities).filter((d) => (activities[d] || []).length).map((d) => ({ k: 'act:' + d, date: d, act: true, sort: d + '|a' })),
    ].sort((a, b) => (a.sort < b.sort ? 1 : -1));
    const keys = rows.map((r) => r.k);
    const months = [];
    rows.forEach((r) => {
      const [y, m] = r.date.split('-').map(Number);
      const label = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      if (!months.length || months[months.length - 1].label !== label) months.push({ label, keys: [] });
      months[months.length - 1].keys.push(r.k);
    });
    const doneSets = activeItems.reduce((a, i) => a + i.sets.filter((x) => x.done).length, 0);
    const allSets = activeItems.reduce((a, i) => a + i.sets.length, 0);

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold tracking-tight text-[#1C1C1E]">Workouts</h1>
          <button onClick={startFreeForm} className="flex items-center gap-1 bg-[#1C1C1E] text-white text-sm font-semibold px-3.5 py-2 rounded-xl">
            <Plus className="w-4 h-4" /> New
          </button>
        </div>

        {activeItems.length > 0 && (
          <div className="bg-white rounded-2xl border-2 border-[#E04F3E] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#E04F3E]">{editingKey ? 'Editing' : 'In progress'}</p>
                <p className="font-semibold text-[#1C1C1E] truncate">{activeSessionName}</p>
                <p className="text-xs text-[#8E8E93]">
                  {prettyDate(activeDate)} · {activeItems.length} exercise{activeItems.length === 1 ? '' : 's'} · {doneSets} of {allSets} sets done
                </p>
              </div>
              <div className="flex -space-x-2 shrink-0">
                {activeItems.slice(0, 3).map((i) => (
                  <div key={i.instanceId} className="ring-2 ring-white rounded-xl"><Thumbnail exId={i.exerciseId} size="sm" /></div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => setWorkoutMode('active')} className="col-span-2 py-2.5 rounded-xl bg-[#E04F3E] text-white text-sm font-semibold">Continue</button>
              <button
                onClick={() => {
                  if (!confirmDiscard) { setConfirmDiscard(true); setTimeout(() => setConfirmDiscard(false), 3000); return; }
                  discardActive();
                }}
                className="py-2.5 rounded-xl bg-[#F5F5F7] text-[#FF3B30] text-xs font-semibold"
              >
                {confirmDiscard ? 'Tap again' : 'Discard'}
              </button>
            </div>
          </div>
        )}

        {keys.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5E5EA] p-6 text-center space-y-1">
            <p className="text-sm font-semibold text-[#1C1C1E]">No saved workouts yet</p>
            <p className="text-xs text-[#8E8E93]">Tap New, or start a routine from Today. Each workout you save shows up here as its own page.</p>
          </div>
        ) : (
          months.map((mo) => (
            <div key={mo.label} className="space-y-2">
              <h2 className="text-xs font-semibold text-[#8E8E93] uppercase tracking-wider px-1 pt-1">{mo.label}</h2>
              {mo.keys.map((k) => {
                if (k.startsWith('act:')) {
                  const d = k.slice(4);
                  const [yy, mm, dd] = d.split('-').map(Number);
                  const dt = new Date(yy, mm - 1, dd);
                  return (
                    <div key={k} className="flex items-center gap-3 px-3 py-2 rounded-2xl bg-white/60 border border-dashed border-[#D1D1D6]">
                      <div className="w-12 shrink-0 text-center">
                        <p className="text-[10px] font-bold uppercase text-[#007AFF] leading-none">{dt.toLocaleDateString(undefined, { weekday: 'short' })}</p>
                        <p className="text-base font-bold text-[#1C1C1E] leading-tight">{dt.getDate()}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
                        {activities[d].map((a) => (
                          <span key={a} className="inline-flex items-center gap-1 text-xs font-semibold text-[#007AFF] bg-[#007AFF]/10 px-2 py-0.5 rounded-full">
                            <Check className="w-3 h-3" /> {a}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                }
                const e = logs[k];
                const open = openEntry === k;
                const d = (() => { const [y, m, dd] = entryDate(k).split('-').map(Number); return new Date(y, m - 1, dd); })();
                return (
                  <div key={k} className="bg-white rounded-2xl border border-[#E5E5EA] overflow-hidden">
                    <button onClick={() => setOpenEntry(open ? null : k)} className="w-full flex items-center gap-3 p-3 text-left" aria-expanded={open}>
                      <div className="w-12 shrink-0 text-center rounded-xl bg-[#F5F5F7] py-1.5">
                        <p className="text-[10px] font-bold uppercase text-[#E04F3E] leading-none">{d.toLocaleDateString(undefined, { weekday: 'short' })}</p>
                        <p className="text-xl font-bold text-[#1C1C1E] leading-tight">{d.getDate()}</p>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-[#1C1C1E] truncate">{e.name}</p>
                        <p className="text-xs text-[#8E8E93] truncate">{entrySummary(e)}</p>
                        {!open && (
                          <div className="flex gap-1 mt-1.5">
                            {(e.items || []).slice(0, 5).map((it, i) => (
                              <img key={i} src={thumbSrc(it.exerciseId) || ''} alt="" loading="lazy" className="w-7 h-7 rounded-md border border-[#E5E5EA] object-contain bg-white" style={{ visibility: thumbSrc(it.exerciseId) ? 'visible' : 'hidden' }} />
                            ))}
                            {(e.items || []).length > 5 && <span className="text-[11px] text-[#8E8E93] self-center">+{e.items.length - 5}</span>}
                          </div>
                        )}
                      </div>
                      {open ? <ChevronDown className="w-4 h-4 text-[#AEAEB2]" /> : <ChevronRight className="w-4 h-4 text-[#AEAEB2]" />}
                    </button>

                    {open && (
                      <div className="px-3 pb-3 border-t border-[#F2F2F7]">
                        {(e.items || []).map((it, idx) => {
                          const ex = exercises.find((x) => x.id === it.exerciseId);
                          const run = runInfo(e.items, idx);
                          return (
                            <div key={idx} className={`relative flex items-start gap-2.5 py-2 border-b border-[#F2F2F7] last:border-none ${run ? 'pl-3.5' : ''}`}>
                              {run && <div className="absolute left-0 w-1.5" style={{ background: run.color, top: run.first ? 10 : 0, bottom: run.last ? 10 : -1, borderRadius: `${run.first ? 6 : 0}px ${run.first ? 6 : 0}px ${run.last ? 6 : 0}px ${run.last ? 6 : 0}px` }} aria-hidden="true" />}
                              <Thumbnail exId={it.exerciseId} size="sm" />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-[#1C1C1E]">
                                  {run && <span className="font-bold mr-1" style={{ color: run.color }}>{run.g}{run.pos}</span>}
                                  {ex?.name || it.exerciseId}
                                </p>
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {(it.sets || []).length === 0 && <span className="text-xs text-[#AEAEB2]">No sets logged</span>}
                                  {(it.sets || []).map((st, si) => (
                                    <span key={si} className="text-xs font-medium text-[#1C1C1E] bg-[#F5F5F7] rounded-md px-1.5 py-0.5 tabular-nums">
                                      {ex?.type === 'timed' ? fmtSecs(st.secs) : ex?.type === 'hold' ? `${Number(st.weight) ? st.weight + ' lb · ' : ''}${fmtSecs(st.secs)} hold` : ex?.type === 'bodyweight' ? (Number(st.weight) ? `BW+${st.weight} × ${st.reps}` : `${st.reps} reps`) : `${st.weight || 0} × ${st.reps}`}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        <div className="grid grid-cols-3 gap-2 pt-3">
                          <button onClick={() => editEntry(k)} className="py-2 rounded-xl bg-[#F5F5F7] text-[#1C1C1E] text-xs font-semibold flex items-center justify-center gap-1">
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button onClick={() => repeatEntry(k)} className="py-2 rounded-xl bg-[#1C1C1E] text-white text-xs font-semibold flex items-center justify-center gap-1">
                            <Repeat className="w-3.5 h-3.5" /> Do again
                          </button>
                          <button
                            onClick={() => {
                              if (confirmDel !== k) { setConfirmDel(k); setTimeout(() => setConfirmDel((v) => (v === k ? null : v)), 3000); return; }
                              deleteEntry(k);
                            }}
                            className="py-2 rounded-xl bg-[#F5F5F7] text-[#FF3B30] text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> {confirmDel === k ? 'Tap again' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    );
  };

  const renderWorkout = () => {
    if (workoutMode === 'list') return renderWorkoutList();
    const filtered = filterGroup === 'All' ? exercises : exercises.filter((e) => e.group === filterGroup);
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button onClick={() => setWorkoutMode('list')} className="flex items-center text-[#E04F3E] font-semibold text-base -ml-1.5 py-1">
            <ChevronLeft className="w-5 h-5" /> Workouts
          </button>
          <div className="bg-[#E5E5EA]/70 p-1 rounded-xl flex text-xs font-semibold">
            <button
              onClick={() => setWorkoutMode('library')}
              className={`px-3 py-1.5 rounded-lg transition ${workoutMode === 'library' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'}`}
            >
              Library
            </button>
            <button
              onClick={() => setWorkoutMode('active')}
              className={`px-3 py-1.5 rounded-lg transition ${workoutMode === 'active' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'}`}
            >
              Active ({activeItems.length})
            </button>
          </div>
        </div>

        {workoutMode === 'library' ? (
          <div className="space-y-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {GROUPS.map((g) => (
                <button
                  key={g}
                  onClick={() => setFilterGroup(g)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                    filterGroup === g ? 'bg-[#1C1C1E] text-white border-[#1C1C1E]' : 'bg-white text-[#636366] border-[#E5E5EA]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filtered.map((ex) => {
                const selected = activeItems.some((i) => i.exerciseId === ex.id);
                return (
                  <button
                    key={ex.id}
                    onClick={() => toggleExerciseInSession(ex.id)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-2xl border bg-white text-left transition ${
                      selected ? 'border-[#E04F3E] ring-1 ring-[#E04F3E]/20' : 'border-[#E5E5EA]'
                    }`}
                  >
                    <Thumbnail exId={ex.id} />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-[#1C1C1E] truncate">{ex.name}</p>
                      <p className="text-xs text-[#8E8E93]">
                        {ex.group} • {ex.type === 'timed' ? 'Timed rounds' : ex.type === 'hold' ? 'Timed hold' : ex.type === 'bodyweight' ? 'Reps · add weight optional' : 'Weight × Reps'}
                      </p>
                    </div>
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                        selected ? 'bg-[#E04F3E] border-[#E04F3E] text-white' : 'border-[#C7C7CC] text-[#8E8E93]'
                      }`}
                    >
                      {selected ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {activeItems.length > 0 && (
              <button
                onClick={() => setWorkoutMode('active')}
                className="sticky bottom-24 w-full py-3 px-4 rounded-2xl bg-[#E04F3E] text-white font-semibold text-sm shadow-lg truncate"
              >
                Back to {activeSessionName} ({activeItems.length})
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl border border-[#E5E5EA] px-4 py-3 flex items-center justify-between gap-2">
              <input
                value={activeSessionName}
                onChange={(e) => setActiveSessionName(e.target.value)}
                className="font-semibold text-[#1C1C1E] bg-transparent outline-none flex-1 min-w-0"
              />
              <input
                type="date"
                value={activeDate}
                onChange={(e) => e.target.value && setActiveDate(e.target.value)}
                className="text-sm font-medium text-[#636366] bg-[#F5F5F7] px-2 py-1 rounded-lg shrink-0 max-w-[140px]"
                aria-label="Workout date"
              />
            </div>

            {linkMode && (
              <p className="text-xs font-semibold text-[#007AFF] px-1">Tick the exercises to alternate between, then tap Link at the bottom.</p>
            )}

            {activeItems.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E5E5EA] p-8 text-center space-y-2">
                <p className="text-sm text-[#8E8E93]">No exercises selected yet.</p>
                <button onClick={() => setWorkoutMode('library')} className="text-sm font-semibold text-[#E04F3E]">
                  Open Library to add exercises
                </button>
              </div>
            ) : (
              activeItems.map((item, idx) => {
                const ex = exercises.find((e) => e.id === item.exerciseId);
                if (!ex) return null;
                const linkedNext = item.supersetGroup && activeItems[idx + 1]?.supersetGroup === item.supersetGroup;
                const run = runInfo(activeItems, idx);
                const picked = linkSel.includes(item.instanceId);
                return (
                  <div key={item.instanceId} className={`relative ${run ? 'pl-4' : ''}`}>
                    {run && (
                      <div
                        className="absolute left-0 w-1.5"
                        style={{ background: run.color, top: run.first ? 14 : 0, bottom: run.last ? 14 : -12, borderRadius: `${run.first ? 6 : 0}px ${run.first ? 6 : 0}px ${run.last ? 6 : 0}px ${run.last ? 6 : 0}px` }}
                        aria-hidden="true"
                      />
                    )}
                    {run && run.first && (
                      <div className="flex items-center justify-between mb-1.5 pl-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: run.color }}>
                          <Link2 className="w-3.5 h-3.5" /> {run.size > 2 ? 'Circuit' : 'Superset'} {run.g} · alternate {run.size}
                        </span>
                        {!linkMode && (
                          <button onClick={() => unlinkGroup(run.g)} className="text-[11px] font-semibold text-[#8E8E93] px-1">Unlink</button>
                        )}
                      </div>
                    )}
                  <div
                    className="bg-white rounded-2xl border p-3.5 space-y-3 transition"
                    style={{
                      borderColor: picked ? '#007AFF' : run ? run.color + '55' : '#E5E5EA',
                      boxShadow: picked ? '0 0 0 2px #007AFF33' : undefined,
                    }}
                  >
                    {linkMode && (
                      <button
                        onClick={() => setLinkSel((v) => (v.includes(item.instanceId) ? v.filter((x) => x !== item.instanceId) : [...v, item.instanceId]))}
                        className={`w-full flex items-center gap-2 py-2 px-2.5 rounded-xl text-sm font-semibold ${picked ? 'bg-[#007AFF] text-white' : 'bg-[#F5F5F7] text-[#636366]'}`}
                      >
                        {picked ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
                        {picked ? `Selected (${linkSel.indexOf(item.instanceId) + 1})` : 'Select for superset'}
                      </button>
                    )}
                    {run && !run.first && (
                      <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: run.color }}>
                        {run.g}{run.pos} of {run.size}
                      </span>
                    )}
                    {run && run.first && (
                      <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: run.color }}>
                        {run.g}1 of {run.size}
                      </span>
                    )}
                    <div className="flex items-center gap-3">
                      <Thumbnail exId={ex.id} />
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-[#1C1C1E] truncate">{ex.name}</h3>
                        <p className="text-xs text-[#8E8E93]">{ex.type === 'timed' ? 'Timed rounds' : ex.type === 'hold' ? 'Timed hold · weight optional' : ex.type === 'bodyweight' ? 'Bodyweight · extra weight optional' : 'Weighted'}</p>
                      </div>
                      <button
                        onClick={() => setActiveItems(tidyGroups(activeItems.filter((i) => i.instanceId !== item.instanceId)))}
                        className="text-[#AEAEB2] hover:text-[#FF3B30] p-1"
                        aria-label="Remove exercise"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {ex.type === 'hold' ? (
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-12 text-[10px] font-semibold text-[#8E8E93] uppercase px-1">
                            <span className="col-span-2">Set</span>
                            <span className="col-span-4">Weight (opt.)</span>
                            <span className="col-span-3">Seconds</span>
                            <span className="col-span-3 text-right">Done</span>
                          </div>
                          {item.sets.map((s, sIdx) => {
                            const live = timer && timer.instanceId === item.instanceId && timer.setIdx === sIdx && timer.phase === 'work';
                            return (
                              <div key={sIdx} className="grid grid-cols-12 gap-1.5 items-center">
                                <span className="col-span-2 text-sm font-semibold text-[#636366] pl-2">{sIdx + 1}</span>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  placeholder={s.prevWeight || 'BW'}
                                  value={s.weight}
                                  onChange={(e) => updateSet(item.instanceId, sIdx, 'weight', e.target.value)}
                                  className="col-span-4 min-w-0 bg-[#F5F5F7] rounded-lg px-2.5 py-1.5 text-base font-medium outline-none"
                                  aria-label="Weight in pounds, optional"
                                />
                                {live ? (
                                  <span className="col-span-3 text-base font-bold text-[#E04F3E] tabular-nums pl-1">{fmtSecs(Math.ceil(timerLeft))}</span>
                                ) : (
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    placeholder={s.prevSecs || '30'}
                                    value={s.secs}
                                    onChange={(e) => updateSet(item.instanceId, sIdx, 'secs', e.target.value)}
                                    className="col-span-3 min-w-0 bg-[#F5F5F7] rounded-lg px-2.5 py-1.5 text-base font-medium outline-none"
                                    aria-label="Seconds held"
                                  />
                                )}
                                <div className="col-span-3 flex items-center justify-end gap-1">
                                  <button onClick={() => toggleSetDone(item.instanceId, sIdx)} className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${s.done ? 'bg-[#34C759] text-white' : 'bg-[#F5F5F7] text-[#8E8E93]'}`} aria-label="Mark hold done">
                                    <Check className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => removeSet(item.instanceId, sIdx)} className="w-7 h-8 rounded-lg flex items-center justify-center text-[#AEAEB2] hover:text-[#FF3B30]" aria-label="Delete set">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[#8E8E93] uppercase w-10">Rest</span>
                          {REST_CHOICES.map((v) => (
                            <button key={v} onClick={() => updateItem(item.instanceId, { restSecs: v })} className={`flex-1 py-1 rounded-lg text-xs font-semibold ${item.restSecs === v ? 'bg-[#1C1C1E] text-white' : 'bg-[#F5F5F7] text-[#636366]'}`}>{v === 0 ? 'None' : fmtSecs(v)}</button>
                          ))}
                        </div>
                        {(() => {
                          const ni = item.sets.findIndex((x) => !x.done);
                          const nxt = ni === -1 ? null : item.sets[ni];
                          const secs = nxt ? Number(nxt.secs) || Number(nxt.prevSecs) || 30 : Number(item.sets[item.sets.length - 1]?.secs) || 30;
                          return (
                            <button onClick={() => startRound(item)} disabled={!!timer} className="w-full py-2.5 rounded-xl bg-[#E04F3E] disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-1.5">
                              <Play className="w-4 h-4" /> Start hold {ni === -1 ? item.sets.length + 1 : ni + 1} · {fmtSecs(secs)}
                            </button>
                          );
                        })()}
                      </div>
                    ) : ex.type === 'timed' ? (
                      <div className="space-y-3">
                        <div className="rounded-xl bg-[#F5F5F7] p-2.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-[#8E8E93] uppercase">Round length</span>
                            <div className="flex items-center gap-1.5">
                              <button onClick={() => updateItem(item.instanceId, { roundSecs: Math.max(15, item.roundSecs - 15) })} className="w-8 h-8 rounded-lg bg-white flex items-center justify-center" aria-label="15 seconds shorter"><MinusIcon className="w-4 h-4" /></button>
                              <span className="w-12 text-center text-base font-bold tabular-nums">{fmtSecs(item.roundSecs)}</span>
                              <button onClick={() => updateItem(item.instanceId, { roundSecs: Math.min(1800, item.roundSecs + 15) })} className="w-8 h-8 rounded-lg bg-white flex items-center justify-center" aria-label="15 seconds longer"><Plus className="w-4 h-4" /></button>
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            {ROUND_CHOICES.map((v) => (
                              <button key={v} onClick={() => updateItem(item.instanceId, { roundSecs: v })} className={`flex-1 py-1 rounded-lg text-xs font-semibold ${item.roundSecs === v ? 'bg-[#1C1C1E] text-white' : 'bg-white text-[#636366]'}`}>{v / 60} min</button>
                            ))}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-[#8E8E93] uppercase w-10">Rest</span>
                            {REST_CHOICES.map((v) => (
                              <button key={v} onClick={() => updateItem(item.instanceId, { restSecs: v })} className={`flex-1 py-1 rounded-lg text-xs font-semibold ${item.restSecs === v ? 'bg-[#1C1C1E] text-white' : 'bg-white text-[#636366]'}`}>{v === 0 ? 'None' : fmtSecs(v)}</button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="grid grid-cols-12 text-[10px] font-semibold text-[#8E8E93] uppercase px-1">
                            <span className="col-span-3">Round</span>
                            <span className="col-span-6">Time</span>
                            <span className="col-span-3 text-right">Done</span>
                          </div>
                          {item.sets.map((s, sIdx) => {
                            const live = timer && timer.instanceId === item.instanceId && timer.setIdx === sIdx && timer.phase === 'work';
                            return (
                              <div key={sIdx} className="grid grid-cols-12 gap-1.5 items-center">
                                <span className="col-span-3 text-sm font-semibold text-[#636366] pl-2">{sIdx + 1}</span>
                                <span className={`col-span-6 text-base font-medium tabular-nums ${s.done ? 'text-[#1C1C1E]' : live ? 'text-[#E04F3E]' : 'text-[#AEAEB2]'}`}>
                                  {live ? fmtSecs(timerLeft) + ' left' : fmtSecs(s.done ? s.secs : item.roundSecs)}
                                  {!s.done && !live && s.prevSecs ? <span className="text-[11px] text-[#AEAEB2]"> · last {fmtSecs(s.prevSecs)}</span> : null}
                                </span>
                                <div className="col-span-3 flex items-center justify-end gap-1">
                                  <button onClick={() => toggleSetDone(item.instanceId, sIdx)} className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${s.done ? 'bg-[#34C759] text-white' : 'bg-[#F5F5F7] text-[#8E8E93]'}`} aria-label="Mark round done">
                                    <Check className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => removeSet(item.instanceId, sIdx)} className="w-7 h-8 rounded-lg flex items-center justify-center text-[#AEAEB2] hover:text-[#FF3B30]" aria-label="Delete round">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <button
                          onClick={() => startRound(item)}
                          disabled={!!timer}
                          className="w-full py-2.5 rounded-xl bg-[#E04F3E] disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Play className="w-4 h-4" /> Start round {Math.min(item.sets.findIndex((x) => !x.done) === -1 ? item.sets.length + 1 : item.sets.findIndex((x) => !x.done) + 1, 99)} · {fmtSecs(item.roundSecs)}
                        </button>
                      </div>
                    ) : (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-12 text-[10px] font-semibold text-[#8E8E93] uppercase px-1">
                        <span className="col-span-2">Set</span>
                        <span className="col-span-4">{ex.type === 'bodyweight' ? 'Added lb' : 'Weight (lb)'}</span>
                        <span className="col-span-3">Reps</span>
                        <span className="col-span-3 text-right">Done</span>
                      </div>
                      {item.sets.map((s, sIdx) => (
                        <div key={sIdx} className="grid grid-cols-12 gap-1.5 items-center">
                          <span className="col-span-2 text-sm font-semibold text-[#636366] pl-2">{sIdx + 1}</span>
                          {ex.type === 'bodyweight' ? (
                            <div className="col-span-4 min-w-0 relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-base font-medium text-[#8E8E93] pointer-events-none">+</span>
                              <input
                                type="number"
                                inputMode="decimal"
                                placeholder={Number(s.prevWeight) ? s.prevWeight : 'BW'}
                                value={s.weight}
                                onChange={(e) => updateSet(item.instanceId, sIdx, 'weight', e.target.value)}
                                className="w-full bg-[#F5F5F7] rounded-lg pl-6 pr-2 py-1.5 text-base font-medium outline-none placeholder:text-[#C7C7CC]"
                                aria-label="Added weight in pounds, leave blank for bodyweight only"
                              />
                            </div>
                          ) : (
                            <input
                              type="number"
                              inputMode="decimal"
                              placeholder={s.prevWeight || '0'}
                              value={s.weight}
                              onChange={(e) => updateSet(item.instanceId, sIdx, 'weight', e.target.value)}
                              className="col-span-4 min-w-0 bg-[#F5F5F7] rounded-lg px-2.5 py-1.5 text-base font-medium outline-none"
                            />
                          )}
                          <input
                            type="number"
                            inputMode="numeric"
                            placeholder={s.prevReps || '0'}
                            value={s.reps}
                            onChange={(e) => updateSet(item.instanceId, sIdx, 'reps', e.target.value)}
                            className="col-span-3 min-w-0 bg-[#F5F5F7] rounded-lg px-2.5 py-1.5 text-base font-medium outline-none"
                          />
                          <div className="col-span-3 flex items-center justify-end gap-1">
                            <button
                              onClick={() => toggleSetDone(item.instanceId, sIdx)}
                              className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                                s.done ? 'bg-[#34C759] text-white' : 'bg-[#F5F5F7] text-[#8E8E93]'
                              }`}
                              aria-label="Mark set done"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => removeSet(item.instanceId, sIdx)}
                              className="w-7 h-8 rounded-lg flex items-center justify-center text-[#AEAEB2] hover:text-[#FF3B30]"
                              aria-label="Delete set"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => addSet(item.instanceId)}
                        className="text-xs font-semibold bg-[#F5F5F7] text-[#1C1C1E] px-3 py-1.5 rounded-lg"
                      >
                        {ex.type === 'timed' ? '+ Add Round' : '+ Add Set'}
                      </button>
                      {idx < activeItems.length - 1 && (
                        <button
                          onClick={() => toggleSuperset(idx)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1 bg-[#F5F5F7] text-[#636366]"
                        >
                          <Link2 className="w-3.5 h-3.5" /> {linkedNext ? 'Split here' : 'Link with next'}
                        </button>
                      )}
                    </div>
                  </div>
                  </div>
                );
              })
            )}

            {linkMode && (
              <div className="sticky bottom-24 z-30 flex gap-2">
                <button
                  onClick={() => { setLinkMode(false); setLinkSel([]); }}
                  className="px-4 py-3 rounded-2xl bg-white border border-[#E5E5EA] text-[#1C1C1E] font-semibold text-sm shadow-lg"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmLink}
                  disabled={linkSel.length < 2}
                  className="flex-1 py-3 rounded-2xl bg-[#007AFF] disabled:bg-[#AEAEB2] text-white font-semibold text-sm shadow-lg flex items-center justify-center gap-1.5"
                >
                  <Link2 className="w-4 h-4" />
                  {linkSel.length < 2 ? 'Pick 2 or more' : linkSel.length > 2 ? `Link ${linkSel.length} as a circuit` : 'Link 2 as a superset'}
                </button>
              </div>
            )}

            {activeItems.length > 0 && !linkMode && (
              <button
                onClick={() => {
                  setWorkoutMode('library');
                  window.scrollTo(0, 0);
                }}
                className="w-full py-3 rounded-2xl border-2 border-dashed border-[#C7C7CC] text-[#636366] font-semibold text-sm flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add exercises
              </button>
            )}

            {activeItems.length > 0 && !linkMode && (
              <button
                onClick={saveActiveWorkout}
                className="w-full py-3 rounded-2xl bg-[#1C1C1E] text-white font-semibold text-sm shadow-sm"
              >
                {editingKey ? 'Save Changes' : 'Finish & Save'}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderHistory = () => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = Array.from({ length: firstDay }, () => null).concat(Array.from({ length: daysInMonth }, (_, i) => i + 1));
    const dayKeys = Object.keys(logs).filter((k) => entryDate(k) === selectedDate).sort();
    const dayActs = activities[selectedDate] || [];

    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight text-[#1C1C1E]">History</h1>

        <div className="bg-white rounded-2xl border border-[#E5E5EA] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <button onClick={() => setCalMonth(new Date(year, month - 1, 1))} className="p-1 text-[#8E8E93]" aria-label="Previous month">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="font-semibold text-[#1C1C1E]">{calMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}</h2>
            <button onClick={() => setCalMonth(new Date(year, month + 1, 1))} className="p-1 text-[#8E8E93]" aria-label="Next month">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[#8E8E93]">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-2 text-center">
            {cells.map((day, i) => {
              if (!day) return <div key={i} />;
              const iso = `${year}-${pad2(month + 1)}-${pad2(day)}`;
              const hasLift = Object.keys(logs).some((k) => entryDate(k) === iso);
              const hasAct = (activities[iso] || []).length > 0;
              const isSelected = iso === selectedDate;
              return (
                <button
                  key={i}
                  onClick={() => setSelectedDate(iso)}
                  className={`mx-auto w-9 h-9 rounded-full flex flex-col items-center justify-center text-sm font-medium ${
                    isSelected ? 'bg-[#1C1C1E] text-white' : 'text-[#1C1C1E]'
                  }`}
                >
                  <span>{day}</span>
                  <div className="flex gap-0.5 mt-0.5 h-1.5">
                    {hasLift && <span className="w-1.5 h-1.5 rounded-full bg-[#E04F3E]" />}
                    {hasAct && <span className="w-1.5 h-1.5 rounded-full bg-[#007AFF]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5EA] p-4 space-y-2">
          <h3 className="font-semibold text-sm text-[#1C1C1E]">{prettyDate(selectedDate)}</h3>
          {dayActs.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {dayActs.map((a) => (
                <span key={a} className="text-xs bg-[#007AFF]/10 text-[#007AFF] px-2.5 py-0.5 rounded-full font-medium">
                  {a}
                </span>
              ))}
            </div>
          )}
          {dayKeys.length ? dayKeys.map((dk) => { const dayLog = logs[dk]; return (
            <div key={dk} className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#8E8E93] uppercase">{dayLog.name}</p>
                <button onClick={() => { setActiveTab('workout'); setWorkoutMode('list'); setOpenEntry(dk); }} className="text-xs font-semibold text-[#007AFF]">Open</button>
              </div>
              {dayLog.items.map((it, idx) => {
                const ex = exercises.find((e) => e.id === it.exerciseId);
                return (
                  <div key={idx} className="flex items-center gap-2.5 text-sm border-t border-[#F2F2F7] pt-2">
                    <Thumbnail exId={it.exerciseId} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-[#1C1C1E] truncate">
                        {it.supersetGroup && <span className="font-bold mr-1" style={{ color: ssColor(it.supersetGroup) }}>{it.supersetGroup}</span>}
                        {ex?.name || it.exerciseId}
                      </p>
                      <p className="text-xs text-[#636366]">
                        {ex?.type === 'hold'
                          ? it.sets.map((x) => `${Number(x.weight) ? x.weight + ' lb ' : ''}${fmtSecs(x.secs)}`).join(', ')
                          : ex?.type === 'timed'
                          ? `${it.sets.length} round${it.sets.length === 1 ? '' : 's'} · ${fmtSecs(it.sets.reduce((a, x) => a + (Number(x.secs) || 0), 0))} total`
                          : it.sets.map((s) => (ex?.type === 'bodyweight' ? (Number(s.weight) ? `+${s.weight}×${s.reps}` : `${s.reps}`) : `${s.weight}×${s.reps}`)).join(', ') || 'No sets'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ); }) : (
            <p className="text-xs text-[#8E8E93]">No lifting workout logged for this day.</p>
          )}
        </div>
      </div>
    );
  };

  const renderProgress = () => {
    const ex = exercises.find((e) => e.id === progressExId) || exercises[0];
    const stats = computeGroupStats(logs, exercises, GROUPS.filter((g) => g !== 'All').concat(
      Array.from(new Set(exercises.map((e) => e.group).filter((g) => !GROUPS.includes(g))))
    ), range, activities, bodyweight);
    const openExercise = (id) => {
      setProgressExId(id);
      setProgressView('exercise');
      window.scrollTo(0, 0);
    };
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold tracking-tight text-[#1C1C1E]">Progress</h1>
          <div className="bg-[#E5E5EA]/70 p-1 rounded-xl flex text-xs font-semibold">
            {[['groups', 'Groups'], ['exercise', 'Exercise']].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setProgressView(id)}
                className={`px-3 py-1.5 rounded-lg transition ${progressView === id ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-1.5">
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              className={`flex-1 py-1.5 rounded-full text-xs font-semibold border transition ${
                range === r.id ? 'bg-[#1C1C1E] text-white border-[#1C1C1E]' : 'bg-white text-[#636366] border-[#E5E5EA]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {progressView === 'groups' ? (
          <GroupStats stats={stats} range={range} onOpenExercise={openExercise} Thumbnail={Thumbnail} />
        ) : (
          <>
            <div className="bg-white rounded-2xl border border-[#E5E5EA] p-3 flex items-center gap-3">
              <Thumbnail exId={ex.id} />
              <select
                value={ex.id}
                onChange={(e) => setProgressExId(e.target.value)}
                className="flex-1 min-w-0 bg-transparent font-semibold text-base text-[#1C1C1E] outline-none"
              >
                {GROUPS.filter((g) => g !== 'All').map((g) => (
                  <optgroup key={g} label={g}>
                    {exercises
                      .filter((e) => e.group === g)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
                {exercises.some((e) => !GROUPS.includes(e.group)) && (
                  <optgroup label="Other">
                    {exercises
                      .filter((e) => !GROUPS.includes(e.group))
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                  </optgroup>
                )}
              </select>
            </div>
            <ExerciseStats ex={ex} history={stats.history} range={range} weeksStart={stats.weeks[0]} />
          </>
        )}
      </div>
    );
  };

  const syncLabel = {
    local: 'Saved on this device',
    connecting: 'Connecting to your account…',
    synced: 'Saved to your Claude account',
    offline: "Can't reach your account; saving on this device",
  }[sync];

  const renderSetup = () => (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold tracking-tight text-[#1C1C1E]">Setup</h1>

      <div className="bg-white rounded-2xl border border-[#E5E5EA] p-4 space-y-2">
        <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider">Your Bodyweight</h2>
        <div className="flex items-center gap-2">
          <input
            type="number"
            inputMode="decimal"
            placeholder="e.g. 175"
            value={profile.bodyweight || ''}
            onChange={(e) => setProfile({ ...profile, bodyweight: e.target.value })}
            onBlur={() => pushDoc('profile', { bodyweight: profile.bodyweight || '' })}
            className="w-28 bg-[#F5F5F7] rounded-xl px-3 py-2 text-base outline-none"
            aria-label="Your bodyweight in pounds"
          />
          <span className="text-sm text-[#636366]">lb</span>
        </div>
        <p className="text-xs text-[#8E8E93]">
          Optional. With it, a weighted pull-up or push-up counts toward your strength trend as your bodyweight plus the added weight, so 8 reps with +25 lb scores higher than 10 reps without. Leave blank and bodyweight moves are scored by reps alone.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-[#E5E5EA] p-4 space-y-3">
        <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider">Add Exercise</h2>
        <input
          placeholder="Exercise name..."
          value={newExName}
          onChange={(e) => setNewExName(e.target.value)}
          className="w-full bg-[#F5F5F7] rounded-xl px-3 py-2 text-base outline-none"
        />
        <div className="flex gap-2">
          <select
            value={newExGroup}
            onChange={(e) => setNewExGroup(e.target.value)}
            className="flex-1 bg-[#F5F5F7] rounded-xl px-3 py-2 text-base outline-none"
          >
            {GROUPS.filter((g) => g !== 'All').map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <select
            value={newExType}
            onChange={(e) => setNewExType(e.target.value)}
            className="flex-1 bg-[#F5F5F7] rounded-xl px-3 py-2 text-base outline-none"
          >
            <option value="weighted">Weighted</option>
            <option value="bodyweight">Bodyweight</option>
            <option value="timed">Timed rounds</option>
            <option value="hold">Timed hold</option>
          </select>
        </div>
        <button onClick={addCustomExercise} className="w-full py-2 rounded-xl bg-[#1C1C1E] text-white text-sm font-semibold">
          Add to Library
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-[#E5E5EA] p-4 space-y-2">
        <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider">Exercise Pictures</h2>
        <p className="text-xs text-[#8E8E93]">Chart cutouts are built in. Swap any for your own photo (kept on this device).</p>
        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {exercises.map((ex) => (
            <div key={ex.id} className="flex items-center gap-3 py-1 border-b border-[#F2F2F7] last:border-none">
              <Thumbnail exId={ex.id} size="sm" />
              <span className="flex-1 text-sm font-medium text-[#1C1C1E] truncate">{ex.name}</span>
              <button
                onClick={() => {
                  setUploadingExId(ex.id);
                  singlePhotoRef.current?.click();
                }}
                className="text-xs font-semibold text-[#007AFF] bg-[#007AFF]/10 px-2.5 py-1 rounded-lg"
              >
                Photo
              </button>
            </div>
          ))}
        </div>
      </div>

      {Object.keys(photos).length > 0 && (
        <button
          onClick={() => {
            if (!confirmReset) {
              setConfirmReset(true);
              setTimeout(() => setConfirmReset(false), 3000);
              return;
            }
            setPhotos({});
            setConfirmReset(false);
            showToast('Back to chart cutouts');
          }}
          className="w-full py-2.5 rounded-xl bg-white border border-[#E5E5EA] text-xs font-semibold text-[#FF3B30] flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> {confirmReset ? 'Tap again to remove your photos' : 'Remove My Photos'}
        </button>
      )}

      <div className="bg-white rounded-2xl border border-[#E5E5EA] p-4 space-y-3">
        <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-wider">Backup & Restore</h2>
        <p className="text-xs text-[#636366]">
          Saves every workout, check-off, added exercise and photo into one .json file. Keep it in Files, iCloud or email it to yourself; Restore reads it back on any device.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={downloadBackup} className="py-2.5 rounded-xl bg-[#1C1C1E] text-white text-sm font-semibold flex items-center justify-center gap-1.5">
            <Download className="w-4 h-4" /> Back Up
          </button>
          <button onClick={() => restoreRef.current?.click()} className="py-2.5 rounded-xl bg-[#F5F5F7] text-[#1C1C1E] text-sm font-semibold flex items-center justify-center gap-1.5">
            <Upload className="w-4 h-4" /> Restore
          </button>
        </div>
        <button onClick={copyBackup} className="w-full text-xs font-semibold text-[#007AFF] flex items-center justify-center gap-1">
          <Copy className="w-3.5 h-3.5" /> Copy backup as text instead
        </button>
        <input ref={restoreRef} type="file" accept=".json,application/json" onChange={onRestoreFile} className="hidden" />

        {restorePreview && (
          <div className="rounded-xl bg-[#F5F5F7] p-3 space-y-2">
            <p className="text-sm font-semibold text-[#1C1C1E]">
              Backup{restorePreview.exportedAt ? ` from ${new Date(restorePreview.exportedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
            </p>
            <p className="text-xs text-[#636366]">
              {Object.keys(restorePreview.logs).length} workouts · {Object.keys(restorePreview.activities).length} check-off days · {restorePreview.customExercises.length} added exercises
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => applyRestore('merge')} className="py-2 rounded-lg bg-[#1C1C1E] text-white text-xs font-semibold">
                Merge in
              </button>
              <button
                onClick={() => {
                  if (!confirmReplace) {
                    setConfirmReplace(true);
                    return;
                  }
                  applyRestore('replace');
                }}
                className="py-2 rounded-lg bg-white border border-[#E5E5EA] text-[#FF3B30] text-xs font-semibold"
              >
                {confirmReplace ? 'Tap again: erases current' : 'Replace all'}
              </button>
            </div>
            <p className="text-[11px] text-[#8E8E93]">Merge keeps what's here and adds the backup (the backup wins on the same day). Replace makes the app match the file exactly.</p>
            <button onClick={() => setRestorePreview(null)} className="w-full text-xs font-semibold text-[#8E8E93]">
              Cancel
            </button>
          </div>
        )}
      </div>

      <p className="text-xs text-center text-[#8E8E93]">{syncLabel}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1C1C1E] max-w-md mx-auto">
      <input ref={singlePhotoRef} type="file" accept="image/*" onChange={handleSinglePhotoUpload} className="hidden" />

      <div className="p-4" style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
        {activeTab === 'today' && renderToday()}
        {activeTab === 'workout' && renderWorkout()}
        {activeTab === 'history' && renderHistory()}
        {activeTab === 'progress' && renderProgress()}
        {activeTab === 'setup' && renderSetup()}
      </div>

      <footer className="text-center text-[11px] text-[#AEAEB2] pt-2 pb-28">Sean Jarnagin</footer>

      {activeTab === 'workout' && workoutMode === 'active' && activeItems.length >= 2 && !linkMode && (
        <button
          onClick={() => { setLinkMode(true); setLinkSel([]); }}
          className="fixed z-40 flex items-center gap-1.5 bg-[#007AFF] text-white text-sm font-semibold pl-3.5 pr-4 h-12 rounded-full shadow-lg active:scale-95 transition"
          style={{
            right: 'max(16px, calc(50% - 224px + 16px))',
            bottom: `calc(env(safe-area-inset-bottom) + ${timer ? 164 : 84}px)`,
            boxShadow: '0 6px 20px rgba(0,122,255,0.35)',
          }}
          aria-label="Link exercises into a superset"
        >
          <Link2 className="w-5 h-5" /> Link
        </button>
      )}

      {timer && (
        <div className={`fixed left-1/2 -translate-x-1/2 bottom-[76px] z-50 w-[calc(100%-24px)] max-w-[424px] rounded-2xl shadow-lg px-4 py-3 flex items-center gap-3 ${timer.phase === 'work' ? 'bg-[#E04F3E] text-white' : 'bg-[#1C1C1E] text-white'}`} role="timer" aria-live="off">
          <Timer className="w-5 h-5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80 truncate">
              {timer.phase === 'work' ? `${timer.label || 'Round'} ${timer.setIdx + 1} · ${timer.name}` : `Rest · then ${(timer.label || 'round').toLowerCase()} ${timer.setIdx + 2}`}
            </p>
            <p className="text-3xl font-bold tabular-nums leading-none mt-0.5">{fmtSecs(Math.ceil(timerLeft))}</p>
          </div>
          <button onClick={pauseTimer} className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center" aria-label={timer.left === null ? 'Pause' : 'Resume'}>
            {timer.left === null ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
          </button>
          <button onClick={stopTimer} className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center" aria-label={timer.phase === 'work' ? 'End round now' : 'Skip rest'}>
            <StopIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {toast && (
        <div className={`fixed left-1/2 -translate-x-1/2 ${timer ? 'bottom-44' : 'bottom-24'} z-50 bg-[#1C1C1E] text-white text-sm font-semibold px-4 py-2.5 rounded-xl shadow-lg`} role="status">
          {toast}
        </div>
      )}

      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white/90 backdrop-blur-md border-t border-[#E5E5EA] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex justify-around items-center z-40">
        {[
          { id: 'today', label: 'Today', icon: Activity },
          { id: 'workout', label: 'Workouts', icon: Dumbbell },
          { id: 'history', label: 'History', icon: Calendar },
          { id: 'progress', label: 'Progress', icon: TrendingUp },
          { id: 'setup', label: 'Setup', icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                window.scrollTo(0, 0);
              }}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition ${active ? 'text-[#E04F3E]' : 'text-[#8E8E93]'}`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
