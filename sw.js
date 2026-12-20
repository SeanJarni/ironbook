/* Ironbook service worker: caches the whole app so it opens with no internet (gym basements).
   The block between the BUILD markers is written by tools/build_sw.py. */
// BUILD:START
const VERSION='edb2df6375ed';
const ASSETS=[
  './',
  'index.html',
  'manifest.webmanifest',
  'logo.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'img/ab-banana-boat.jpg',
  'img/ab-bicycle.jpg',
  'img/ab-clock.jpg',
  'img/ab-crunchy-frog.jpg',
  'img/ab-fifer.jpg',
  'img/ab-golden-gate.jpg',
  'img/ab-hip-rock.jpg',
  'img/ab-in-outs.jpg',
  'img/ab-knee-high-crunch.jpg',
  'img/ab-leg-climbs.jpg',
  'img/ab-leg-raise-hip.jpg',
  'img/ab-leg-raises.jpg',
  'img/ab-mason.jpg',
  'img/ab-oblique-vup.jpg',
  'img/ab-plank-knee.jpg',
  'img/ab-pulse-ups.jpg',
  'img/ab-side-plank-hip.jpg',
  'img/ab-vhold-bicycle.jpg',
  'img/ab-vhold-reverse-bike.jpg',
  'img/ab-vup-rollup.jpg',
  'img/bk-back-ext.jpg',
  'img/bk-barbell-row.jpg',
  'img/bk-chinups.jpg',
  'img/bk-deadlift.jpg',
  'img/bk-face-pulls.jpg',
  'img/bk-incline-row.jpg',
  'img/bk-renegade-row.jpg',
  'img/bk-reverse-fly.jpg',
  'img/bk-single-db-row.jpg',
  'img/bk-straight-arm.jpg',
  'img/bk-superman.jpg',
  'img/bk-tbar-row.jpg',
  'img/bulgarian-split.jpg',
  'img/bx-body.jpg',
  'img/bx-burnout.jpg',
  'img/bx-hooks.jpg',
  'img/bx-jab-cross.jpg',
  'img/bx-pivot.jpg',
  'img/bx-power.jpg',
  'img/bx-shadow-db.jpg',
  'img/bx-shadow-slips.jpg',
  'img/bx-shadow.jpg',
  'img/bx-speed.jpg',
  'img/bx-uppercuts.jpg',
  'img/calf-raises.jpg',
  'img/cd-jump-rope.jpg',
  'img/cd-rope-side.jpg',
  'img/cd-rope-slams.jpg',
  'img/cd-rope-waves.jpg',
  'img/cd-tire-box-jump.jpg',
  'img/cd-tire-flip.jpg',
  'img/ch-close-db.jpg',
  'img/ch-decline-bb.jpg',
  'img/ch-decline-fly.jpg',
  'img/ch-flat-bb.jpg',
  'img/ch-flat-db.jpg',
  'img/ch-flat-fly.jpg',
  'img/ch-floor-press.jpg',
  'img/ch-incline-bb.jpg',
  'img/ch-incline-db.jpg',
  'img/ch-incline-fly.jpg',
  'img/ch-pullover.jpg',
  'img/ch-single-db.jpg',
  'img/concentration-curls.jpg',
  'img/dive-bomber.jpg',
  'img/front-raises.jpg',
  'img/hammer-curls.jpg',
  'img/heavy-pants.jpg',
  'img/in-out-curls.jpg',
  'img/jump-squats.jpg',
  'img/lat-raises.jpg',
  'img/lawnmowers.jpg',
  'img/lg-curtsy-lunge.jpg',
  'img/lg-forward-lunge.jpg',
  'img/lg-jumping-lunge.jpg',
  'img/lg-lateral-lunge.jpg',
  'img/lg-reverse-lunge.jpg',
  'img/lg-walking-lunge.jpg',
  'img/lsit-normal.jpg',
  'img/lsit-side.jpg',
  'img/lsit-wide.jpg',
  'img/m-abduction.jpg',
  'img/m-adduction.jpg',
  'img/m-cable-row.jpg',
  'img/m-chest-press.jpg',
  'img/m-hack-squat.jpg',
  'img/m-lat-pull.jpg',
  'img/m-leg-curl.jpg',
  'img/m-leg-ext.jpg',
  'img/m-leg-press.jpg',
  'img/m-pec-deck.jpg',
  'img/m-shoulder-press.jpg',
  'img/m-tricep-push.jpg',
  'img/pu-archer.jpg',
  'img/pu-clapping.jpg',
  'img/pu-decline.jpg',
  'img/pu-diamond.jpg',
  'img/pu-incline.jpg',
  'img/pu-military.jpg',
  'img/pu-one-arm.jpg',
  'img/pu-pike.jpg',
  'img/pu-spiderman.jpg',
  'img/pu-staggered.jpg',
  'img/pu-standard.jpg',
  'img/pu-wide.jpg',
  'img/pullups-normal.jpg',
  'img/pullups-side.jpg',
  'img/pullups-single.jpg',
  'img/pullups-wide.jpg',
  'img/shoulder-press.jpg',
  'img/shrugs-front.jpg',
  'img/shrugs-lean.jpg',
  'img/shrugs-side.jpg',
  'img/side-lunges.jpg',
  'img/skull-crushers.jpg',
  'img/step-ups.jpg',
  'img/tr-barbell-shrug.jpg',
  'img/tr-btb-shrug.jpg',
  'img/tr-farmers.jpg',
  'img/tr-incline-db-shrug.jpg',
  'img/tr-overhead-shrug.jpg',
  'img/tr-prone-t.jpg',
  'img/tr-prone-y.jpg',
  'img/tricep-ext.jpg',
  'img/tricep-kick.jpg',
  'img/upright-rows.jpg',
  'img/wall-squats.jpg',
  'img/zottman-curls.jpg'
];
// BUILD:END

const CACHE = 'ironbook-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('ironbook-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      const hit = (await c.match('./')) || (await c.match('index.html'));
      return hit || fetch(req);
    }
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); } catch (err) { return new Response('', { status: 504, statusText: 'Offline' }); }
  })());
});
