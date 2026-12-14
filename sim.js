// The Other Line: checkout model shared by the game and the explainer.
// Times are in seconds. Everything is seeded, so a store and every "what if" lane are exact.
"use strict";

const SIM = (() => {
  const PER_ITEM = 2.8;      // seconds a staffed till takes per item
  const PER_CUSTOMER = 20;   // greeting, payment, bagging: paid once per shopper, whatever the cart
  const SELF_PER_ITEM = 4.5; // shoppers scan slower than cashiers
  const SELF_PER_CUSTOMER = 22;

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = (r, xs) => xs[Math.floor(r() * xs.length)];

  function cartSize(r, cap) {
    const u = r();
    let n = u < 0.3 ? int(r, 1, 8) : u < 0.75 ? int(r, 9, 25) : int(r, 26, 60);
    return Math.min(n, cap || 99);
  }

  function shopper(r, opts = {}) {
    const items = opts.items || cartSize(r, opts.cap);
    const u = r();
    const pay = u < 0.2 ? "cash" : u < 0.3 ? "coupons" : "card";
    // Hidden trouble nobody can see from the queue.
    const v = r();
    let event = null;
    if (opts.self) event = v < 0.25 ? "attendant" : null;
    else if (v < 0.1) event = "price check";
    else if (v < 0.16 && pay === "card") event = "card declined";
    return { items, pay, event, hue: int(r, 0, 359) };
  }

  const EVENT_COST = { "price check": 45, "card declined": 35, attendant: 30 };
  const PAY_COST = { cash: 12, coupons: 25, card: 0 };

  function serviceTime(c, lane) {
    if (lane.kind === "self") {
      return SELF_PER_CUSTOMER + c.items * SELF_PER_ITEM + (c.pay === "cash" ? 10 : 0) + (c.event ? EVENT_COST[c.event] : 0);
    }
    const t = PER_CUSTOMER + c.items * PER_ITEM * lane.speed + PAY_COST[c.pay] + (c.event ? EVENT_COST[c.event] : 0);
    return t + (lane.tell === "chatty" ? 14 : 0);
  }

  const CASHIERS = [
    { tell: null, speed: 1 }, { tell: null, speed: 1 }, { tell: null, speed: 1 },
    { tell: "trainee", speed: 1.7 }, { tell: "veteran", speed: 0.7 }, { tell: "chatty", speed: 1 },
  ];

  // Trip plans: what the store holds on each of the five daily trips.
  const PLANS = [
    { staffed: 4, tells: false, you: [14, 30], crowd: [1, 4], title: "A normal Tuesday" },
    { staffed: 4, tells: true, you: [18, 35], crowd: [1, 5], title: "Who is on the till?" },
    { staffed: 3, tells: true, express: true, you: [5, 10], crowd: [1, 5], title: "Express lane open" },
    { staffed: 3, tells: true, self: true, you: [8, 20], crowd: [2, 5], title: "Self-checkout is open" },
    { staffed: 4, tells: true, express: true, self: true, you: [6, 10], crowd: [2, 6], title: "Saturday rush" },
  ];

  function makeStore(seed, planIndex) {
    const r = rng(seed);
    const plan = PLANS[planIndex % PLANS.length];
    const you = { items: int(r, plan.you[0], plan.you[1]), pay: "card", event: null, you: true };
    const lanes = [];
    for (let i = 0; i < plan.staffed; i++) {
      const c = plan.tells ? pick(r, CASHIERS) : CASHIERS[0];
      lanes.push({ kind: "staffed", speed: c.speed, tell: c.tell, queue: [] });
    }
    if (plan.express) lanes.splice(int(r, 0, lanes.length), 0, { kind: "express", speed: 1, tell: null, limit: 10, queue: [] });
    if (plan.self) lanes.push({ kind: "self", machines: 4, queue: [], busy: [] });

    for (const lane of lanes) {
      if (lane.kind === "self") {
        const n = int(r, plan.crowd[0] + 1, plan.crowd[1] + 3);
        for (let i = 0; i < n; i++) lane.queue.push(shopper(r, { self: true, cap: 25 }));
        // Machines already in use when you arrive: seconds left on each.
        for (let m = 0; m < lane.machines; m++) lane.busy.push(r() < 0.85 ? Math.round(10 + r() * 80) : 0);
      } else {
        const n = lane.kind === "express" ? int(r, plan.crowd[0] + 2, plan.crowd[1] + 2) : int(r, plan.crowd[0], plan.crowd[1]);
        for (let i = 0; i < n; i++) lane.queue.push(shopper(r, { cap: lane.limit }));
        // The first shopper is already part-way through.
        if (lane.queue.length) lane.queue[0].done = 0.15 + r() * 0.7;
      }
    }
    return { seed, plan: planIndex, title: plan.title, you, lanes };
  }

  // A store worth playing: the visible clues decide it (best guess clearly ahead of the next),
  // and at least one naive rule (fewest shoppers, fewest items) costs 20 s or more. Deterministic per seed.
  function makeFairStore(seed, planIndex) {
    let fallback = null;
    for (let k = 0; k < 40; k++) {
      const store = makeStore(hash(`${seed}/${k}`), planIndex);
      store.seed = seed;
      fallback = fallback || store;
      const ok = store.lanes.map((l, i) => (eligible(l, store.you) ? i : -1)).filter(i => i >= 0);
      const est = ok.map(i => estimate(store.lanes[i], store.you)).sort((a, b) => a - b);
      if (est[1] - est[0] < 15) continue;
      const f = outcomes(store);
      const best = Math.min(...ok.map(i => f[i]));
      const by = fn => ok.reduce((a, i) => (fn(i) < fn(a) ? i : a), ok[0]);
      const items = by(i => store.lanes[i].queue.reduce((a, c) => a + c.items, 0));
      const people = by(i => store.lanes[i].queue.length);
      if (f[items] - best >= 20 || f[people] - best >= 20) return store;
    }
    return fallback;
  }

  // Exact schedule if you join `lane`: start and end time of everyone ahead of you, then you.
  function schedule(lane, you) {
    const people = lane.queue.map(c => ({ ...c }));
    if (you) people.push({ ...you });
    if (lane.kind === "self") {
      const free = lane.busy.slice();
      for (const p of people) {
        let m = 0;
        for (let k = 1; k < free.length; k++) if (free[k] < free[m]) m = k;
        p.start = free[m];
        p.end = p.start + serviceTime(p, lane);
        p.machine = m;
        free[m] = p.end;
      }
    } else {
      let t = 0;
      people.forEach((p, i) => {
        const full = serviceTime(p, lane);
        p.start = t;
        p.end = t + (i === 0 && p.done ? full * (1 - p.done) : full);
        t = p.end;
      });
    }
    return people;
  }

  const eligible = (lane, you) => !(lane.kind === "express" && you.items > lane.limit);

  // Finish time for you in every lane (null where you are not allowed).
  function outcomes(store) {
    return store.lanes.map(l => (eligible(l, store.you) ? schedule(l, store.you).at(-1).end : null));
  }

  // What a sharp shopper can estimate from what is visible (no hidden events).
  function estimate(lane, you) {
    const seen = c => ({ ...c, event: null });
    return schedule({ ...lane, queue: lane.queue.map(seen) }, you).at(-1).end;
  }

  return { rng, hash, makeStore, makeFairStore, schedule, outcomes, eligible, estimate, serviceTime, shopper, PLANS, PER_ITEM, PER_CUSTOMER };
})();
