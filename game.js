// The Other Line: the daily game. Rendering, the race, scoring and sharing.
"use strict";

(() => {
  const URL = "https://denzil10.github.io/other-line/";
  const LAUNCH = Date.UTC(2026, 11, 14);
  const TRIPS = SIM.PLANS.length;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  const now = new Date();
  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const dayNo = Math.max(1, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - LAUNCH) / 864e5) + 1);
  const saveKey = `other-line:${dateKey}`;
  const load = () => { try { return JSON.parse(localStorage.getItem(saveKey)) || { trips: [] }; } catch { return { trips: [] }; } };
  const save = s => { try { localStorage.setItem(saveKey, JSON.stringify(s)); } catch {} };

  let saved = load();
  let practice = false;
  let store, trip, picked = null, racing = null;

  const fmt = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`.replace(/:60$/, ":59");
  const secs = s => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`);
  const grade = lost => (lost <= 5 ? "g" : lost <= 45 ? "y" : "r");
  const laneName = (l, i) => (l.kind === "self" ? "Self-checkout" : l.kind === "express" ? "Express" : `Lane ${i + 1}`);
  const shade = h => `hsl(${h} 32% 46%)`;
  const payTag = c => (c.pay === "cash" ? "cash" : c.pay === "coupons" ? "coupons" : "card");

  function header() {
    $("day").textContent = practice ? "Practice" : `#${dayNo}`;
    const t = $("trips");
    t.replaceChildren();
    if (practice) return;
    for (let i = 0; i < TRIPS; i++) {
      const r = saved.trips[i];
      const dot = el("i", r ? r.grade : i === saved.trips.length ? "now" : "");
      dot.title = r ? `Trip ${i + 1}: ${r.lost ? `lost ${secs(r.lost)}` : "best line"}` : `Trip ${i + 1}`;
      t.append(dot);
    }
  }

  function shopperEl(c) {
    const s = el("div", "s");
    s.style.background = shade(c.hue);
    s.style.minHeight = `${Math.min(26 + c.items * 0.9, 74)}px`;
    s.append(String(c.items), el("small", "", payTag(c)));
    return s;
  }

  function renderStore() {
    const root = $("store");
    root.replaceChildren();
    root.className = "store pick";
    store.lanes.forEach((lane, i) => {
      const ok = SIM.eligible(lane, store.you);
      const L = el("div", `lane ${ok ? "ok" : "no"}`);
      L.dataset.i = i;
      L.setAttribute("role", "button");
      L.setAttribute("tabindex", ok ? "0" : "-1");
      L.setAttribute("aria-label", `${laneName(lane, i)}, ${lane.queue.length} shoppers${ok ? "" : ", not allowed"}`);
      L.append(el("h3", "", laneName(lane, i)));
      L.append(el("div", "sub", lane.kind === "express" ? "10 items or fewer" : lane.kind === "self" ? "4 machines, one queue" : ""));
      if (lane.kind === "self") {
        const m = el("div", "machines");
        lane.busy.forEach(b => { const d = el("div", `machine${b ? "" : " free"}`); d.append(el("span", "fill")); m.append(d); });
        L.append(m);
      } else {
        const till = el("div", "till", "till");
        if (lane.tell) till.append(el("span", `tell ${lane.tell}`, lane.tell));
        till.append(el("span", "fill"));
        L.append(till);
      }
      const q = el("div", "q");
      lane.queue.forEach(c => q.append(shopperEl(c)));
      L.append(q);
      if (ok) {
        const go = () => choose(i);
        L.addEventListener("click", go);
        L.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
      }
      root.append(L);
    });
  }

  function startTrip() {
    $("result").hidden = true;
    $("summary").hidden = true;
    if (!practice && saved.trips.length >= TRIPS) return showSummary();
    trip = practice ? Math.floor(Math.random() * TRIPS) : saved.trips.length;
    const seed = practice ? (Math.random() * 2 ** 32) >>> 0 : SIM.hash(`${dateKey}:${trip}`);
    store = SIM.makeFairStore(seed, trip);
    picked = null;
    header();
    $("brief").hidden = false;
    $("title").textContent = practice ? `Practice · ${store.title}` : `Trip ${trip + 1} of ${TRIPS} · ${store.title}`;
    $("items").textContent = store.you.items;
    $("ask").firstChild.textContent = "You have ";
    renderStore();
  }

  function choose(i) {
    if (picked !== null) return;
    picked = i;
    $("store").classList.remove("pick");
    race();
  }

  // Play every lane forward at once, with you in all of them.
  function race() {
    const lanes = [...$("store").children];
    const plans = store.lanes.map((lane, i) => (SIM.eligible(lane, store.you) ? SIM.schedule(lane, store.you) : SIM.schedule(lane, null)));
    const finish = SIM.outcomes(store);
    const end = Math.max(...finish.filter(x => x != null));
    const best = Math.min(...finish.filter(x => x != null));
    const duration = Math.min(Math.max(end / 70, 4.5), 8) * 1000;

    // Add your cart (solid in your lane, a dashed ghost in the others).
    lanes.forEach((L, i) => {
      if (finish[i] == null) return;
      const you = shopperEl({ ...store.you, hue: 0 });
      you.classList.add(i === picked ? "you" : "ghost-you");
      you.lastChild.textContent = i === picked ? "you" : "you?";
      L.querySelector(".q").append(you);
      if (i === picked) L.classList.add("mine");
    });
    lanes[picked].prepend(el("div", "flag", "Your line"));

    $("clockbar").hidden = false;
    const t0 = performance.now();
    let stop = false;
    $("skip").onclick = () => { stop = true; };
    const popped = new Set();

    function frame(nowMs) {
      const t = stop ? end + 1 : ((nowMs - t0) / duration) * (end + 1);
      $("clock").textContent = fmt(Math.min(t, end));
      lanes.forEach((L, i) => {
        const lane = store.lanes[i];
        const people = plans[i];
        const blocks = L.querySelectorAll(".q .s");
        people.forEach((p, k) => {
          const b = blocks[k];
          if (!b) return;
          if ((lane.kind === "self" ? t >= p.start : t >= p.end) && !b.classList.contains("gone")) {
            b.classList.add("gone");
            setTimeout(() => { b.style.display = "none"; }, 250);
          }
          const key = `${i}:${k}`;
          if (p.event && !popped.has(key) && t >= p.start + (p.end - p.start) * 0.35 && t < p.end) {
            popped.add(key);
            const target = lane.kind === "self" ? L.querySelectorAll(".machine")[p.machine] : b;
            const pop = el("span", "pop", p.event);
            target.append(pop);
            setTimeout(() => pop.remove(), 1400);
          }
        });
        if (lane.kind === "self") {
          const ms = L.querySelectorAll(".machine");
          ms.forEach((m, mi) => {
            const on = people.find(p => p.machine === mi && p.start <= t && t < p.end);
            const pre = lane.busy[mi];
            const fill = m.querySelector(".fill");
            if (on) { m.classList.remove("free"); m.style.background = on.you ? "var(--you)" : shade(on.hue); fill.style.width = `${((t - on.start) / (on.end - on.start)) * 100}%`; }
            else if (t < pre) { fill.style.width = `${(t / pre) * 100}%`; }
            else { m.classList.add("free"); m.style.background = ""; fill.style.width = "0"; }
          });
        } else {
          const cur = people.find(p => p.start <= t && t < p.end);
          const fill = L.querySelector(".till .fill");
          fill.style.width = cur ? `${((t - cur.start) / (cur.end - cur.start)) * 100}%` : "0";
        }
        if (finish[i] != null && t >= finish[i] && !L.querySelector(".done")) {
          L.append(el("div", "done", fmt(finish[i])));
          if (finish[i] === best) L.classList.add("best");
        }
      });
      if (t < end + 1) requestAnimationFrame(frame);
      else { $("clockbar").hidden = true; finishTrip(finish, best); }
    }
    requestAnimationFrame(frame);
  }

  function why(finish, best) {
    const mineI = picked;
    const bestI = finish.indexOf(best);
    const mine = store.lanes[mineI];
    const plan = SIM.schedule(mine, store.you);
    const hit = plan.slice(0, -1).find(p => p.event);
    if (bestI === mineI) {
      const second = Math.min(...finish.filter((x, i) => x != null && i !== mineI));
      return `Best line by ${secs(second - best)}.` + (mine.kind === "self" ? " One queue feeding four machines moves fast when carts are small." : "");
    }
    const b = store.lanes[bestI];
    if (hit && finish[mineI] - best <= (hit.event === "price check" ? 45 : hit.event === "attendant" ? 30 : 35) + 5)
      return `A ${hit.event} in your line cost ${secs(hit.event === "price check" ? 45 : hit.event === "attendant" ? 30 : 35)}. Nobody in the queue could have seen it coming.`;
    if (b.kind === "self" && mine.kind !== "self") return "Self-checkout is one queue feeding four machines: the line looked long but moved four at a time.";
    if (mine.kind === "self") return "Self-checkout: shoppers scan slower than cashiers, and the machines keep calling for the attendant.";
    // Break the visible work ahead of you into parts and name the biggest difference.
    const parts = (l, i) => {
      const ahead = SIM.schedule(l, null).map(p => ({ ...p, event: null }));
      const items = ahead.reduce((a, c) => a + c.items, 0);
      return {
        n: ahead.length, items,
        overhead: ahead.length * SIM.PER_CUSTOMER,
        scan: items * SIM.PER_ITEM * l.speed,
        pay: ahead.reduce((a, c) => a + ({ cash: 12, coupons: 25, card: 0 })[c.pay], 0),
        chat: l.tell === "chatty" ? ahead.length * 14 : 0,
        speedCost: items * SIM.PER_ITEM * (l.speed - 1),
      };
    };
    const m = parts(mine, mineI), o = parts(b, bestI);
    const name = laneName(b, bestI);
    const diffs = [
      ["speed", m.speedCost - o.speedCost],
      ["people", m.overhead - o.overhead],
      ["items", m.items * SIM.PER_ITEM - o.items * SIM.PER_ITEM],
      ["pay", m.pay - o.pay],
      ["chat", m.chat - o.chat],
    ].sort((x, y) => y[1] - x[1]);
    const [k, v] = diffs[0];
    if (k === "speed" && mine.tell === "trainee") return `The trainee scans about 1.7× slower: ${secs(v)} extra on ${m.items} items. The badge was the tell.`;
    if (k === "speed" && b.tell === "veteran") return `${name} had a veteran who scans ~30% faster, worth ${secs(-o.speedCost)} on that queue. The badge was the tell.`;
    if (k === "chat") return `The chatty cashier spends ~14 s of small talk per shopper: ${secs(v)} with ${m.n} ahead of you.`;
    if (k === "pay") return `Cash and coupons ahead of you added ${secs(v)}. Watch the payment tags, not just the carts.`;
    if (k === "people") return o.items > m.items
      ? `${name} had ${o.items - m.items} more items but ${m.n - o.n} fewer ${m.n - o.n === 1 ? "shopper" : "shoppers"}. Each shopper costs ~20 s of hello, paying and bagging before an item is scanned.`
      : `${name} had ${m.n - o.n} fewer ${m.n - o.n === 1 ? "shopper" : "shoppers"} ahead. Each one costs ~20 s before a single item is scanned.`;
    return `${name} had less to scan: ${o.items} items ahead vs ${m.items} in yours.`;
  }

  function finishTrip(finish, best) {
    const mine = finish[picked];
    const lost = Math.max(0, Math.round(mine - best));
    const est = store.lanes.map((l, i) => (SIM.eligible(l, store.you) ? SIM.estimate(l, store.you) : Infinity));
    const goodRead = est[picked] - Math.min(...est) <= 5;
    const g = grade(lost);
    if (!practice) { saved.trips.push({ lane: picked, lost, read: goodRead, grade: g }); save(saved); header(); }

    const r = $("result");
    r.replaceChildren();
    r.append(el("h2", "", lost === 0 ? "You picked the fastest line." : `You lost ${secs(lost)}.`));
    r.append(el("p", "", `You were out at ${fmt(mine)}. The best line finished at ${fmt(best)}.`));
    r.append(el("p", "why", why(finish, best)));
    r.append(el("p", "read", goodRead ? (lost ? "Your read was right on what was visible. Bad luck." : "Your read was right.") : "The visible clues pointed to a different line."));
    const next = el("button", "btn alt", practice ? "Another store" : saved.trips.length >= TRIPS ? "See today's result" : `Next trip (${saved.trips.length + 1}/${TRIPS})`);
    next.onclick = () => { scrollTo({ top: 0, behavior: "smooth" }); startTrip(); };
    r.append(next);
    r.hidden = false;
    r.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function shareText() {
    const total = saved.trips.reduce((a, t) => a + t.lost, 0);
    const squares = saved.trips.map(t => ({ g: "🟩", y: "🟨", r: "🟥" })[t.grade]).join("");
    const reads = saved.trips.filter(t => t.read).length;
    return `The Other Line #${dayNo} 🛒\n${squares}\n${total ? `Lost ${secs(total)} to the other line` : "Fastest line every time"} · reads ${reads}/${TRIPS}\n${URL}`;
  }

  function toast(msg) {
    const t = el("div", "toast", msg);
    document.body.append(t);
    setTimeout(() => t.remove(), 1800);
  }

  async function share() {
    const text = shareText();
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ text }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(text); toast("Copied. Paste it anywhere."); }
    catch { prompt("Copy your result:", text); }
  }

  function showSummary() {
    header();
    $("brief").hidden = true;
    $("store").replaceChildren();
    const s = $("summary");
    s.replaceChildren();
    const total = saved.trips.reduce((a, t) => a + t.lost, 0);
    const best = saved.trips.filter(t => t.grade === "g").length;
    s.append(el("p", "kicker", `The Other Line #${dayNo}`));
    s.append(el("h2", "", total === 0 ? "Fastest line, every trip." : best >= 3 ? "Sharp eye." : best >= 1 ? "Not bad. The other line won." : "The other line always moves faster."));
    const grid = el("div", "grid");
    saved.trips.forEach(t => grid.append(el("i", t.grade)));
    s.append(grid);
    s.append(el("div", "big", total ? secs(total) : "0s"));
    s.append(el("p", "", `lost to the other line today · right read ${saved.trips.filter(t => t.read).length} of ${TRIPS}`));
    const sh = el("button", "btn alt", "Share result");
    sh.onclick = share;
    const pr = el("button", "btn light", "Practice store");
    pr.onclick = goPractice;
    s.append(sh, pr);
    s.append(el("p", "", "New store tomorrow."));
    s.hidden = false;
  }

  function goPractice() { practice = true; scrollTo({ top: 0 }); startTrip(); }
  $("practice").onclick = goPractice;

  startTrip();
  window.__otherLine = { shareText, get store() { return store; } };
})();
