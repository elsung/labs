(() => {
  "use strict";

  const { TIERS, DISTRICTS, CREW, STREET_LINES, LANDMARK_DURABILITY, RIVAL_ARCHETYPES, ENCOUNTER, TEAM, STAGE_COUNT } = window.NEON_DATA;
  const tuning = window.NEON_TUNING;
  const { buildUpSec, peakSec, reliefSec, maxLiveEnemies, spawnStaggerSec, streetPace } = tuning;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const pink = "#ff319e", cyan = "#62f3ff", gold = "#ffd772", ink = "#0c081b";
  const palette = ["#eb56a3", "#5ecdf8", "#ab90ff", "#ffd676", "#81ffc1"];
  const interval = 310;
  const anchors = Array.from({ length: STAGE_COUNT + 2 }, (_, i) => 145 + i * interval);
  const length = anchors.at(-1) + 145;
  const venues = [];
  const portraits = new Map();
  const backdrops = new Map();
  const assistArt = new Map();
  const assistStickers = ["sticker_lowrider", "tag_chrome", "tag_bass", "tag_void", "sticker_crown_skull"];
  const garrisonPowers = [23, 30, 38, 46, 55, 64, 73, 82, 91, 100];
  const eraPressure = [1, 1.4, 2, 2.8, 4.8, 8, 23, 68];
  const peakEnd = buildUpSec + peakSec;
  const nextArrival = () => Math.max(buildUpSec, encounter.lastArrival + spawnStaggerSec);
  const phase = () => encounter.elapsed < buildUpSec ? "build" : encounter.reliefAt === null ? "peak" : "relief";
  const hqLine = anchors[0] + 42;
  const stars = Array.from({ length: 105 }, (_, i) => [(i * 113 + 17) % 997, (i * 71 + 11) % 491]);
  let canvas, ctx, width, height, dpr, zoom, camera, pan, tier, artEra, now = 0, road, shift, border, viewWidth;
  let initialCamera, streetTravel;
  const squadLimit = 22;
  let bubbles, chatterClock, lineIndex, squadKey, squadHybrids, formationRotation, strikeIndex, hybridIndex;
  let field, encounter, recentPayouts, squad, rivals, drops, particles, model;
  let cooldown, jabCooldown, guard, combo, comboTime, sweep, echo, clashClock, captureBoost;
  let hitStop, frozenAnimationMs, rivalPressure, dustClock, jabIndex, shockwave, telemetry, lastWave;

  function emptyDensity() {
    return { activeSec: 0, enemySec: 0, zeroSec: 0, maxZeroEnemySec: 0, hits: 0, kills: 0, captures: 0, captureSec: 0 };
  }

  function densityReading(data) {
    return {
      avgEnemiesOnScreen: data.activeSec ? data.enemySec / data.activeSec : 0,
      maxZeroEnemySec: data.maxZeroEnemySec,
      hitsPerSec: data.activeSec ? data.hits / data.activeSec : 0,
      secPerKill: data.kills ? data.activeSec / data.kills : null,
      landmarkCaptureSec: data.captures ? data.captureSec / data.captures : null,
    };
  }

  function sampleDensity(dt) {
    const onScreen = rivals.filter(unit => unit.x >= camera && unit.x <= camera + viewWidth).length;
    for (const sample of [telemetry, encounter.density]) {
      sample.activeSec += dt;
      sample.enemySec += onScreen * dt;
      sample.zeroSec = onScreen ? 0 : sample.zeroSec + dt;
      sample.maxZeroEnemySec = Math.max(sample.maxZeroEnemySec, sample.zeroSec);
    }
  }

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function rect(x, y, w, h, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }

  function poly(points, fill, stroke, size = 2) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = size;
      ctx.stroke();
    }
  }

  function line(x, y, toX, toY, color, size = 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(toX, toY);
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.stroke();
  }

  function oval(x, y, rx, ry, fill, stroke, size = 1) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = size;
      ctx.stroke();
    }
  }

  function glow(x, y, radius, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + "00");
    rect(x - radius, y - radius, radius * 2, radius * 2, light);
  }

  function label(value, x, y, size, color, maxWidth = 350) {
    ctx.font = "900 " + size + "px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, maxWidth);
  }

  function firstRival(progress) {
    const first = progress.findIndex(value => value < 1);
    return first === -1 ? Math.min(progress.length, STAGE_COUNT) : first;
  }

  function garrisonPower(index, pressure = 1) {
    return Math.round((garrisonPowers[index] || 0) * eraPressure[tier] * pressure);
  }

  function reset(index, progress = []) {
    tier = index;
    artEra = TIERS[tier].artEra;
    camera = pan = 0;
    shift = tier ? 1.4 : 0;
    startEncounter(firstRival(progress));
    field = border = anchors[encounter.index + 1] - tuning.approachStartGap;
    streetTravel = 0;
    telemetry = emptyDensity();
    lastWave = null;
    recentPayouts = [];
    cooldown = jabCooldown = guard = combo = comboTime = captureBoost = hitStop = frozenAnimationMs = dustClock = jabIndex = 0;
    sweep = echo = shockwave = null;
    squad = [];
    squadKey = squadHybrids = null;
    formationRotation = strikeIndex = hybridIndex = 0;
    rivals = [];
    drops = [];
    particles = [];
    bubbles = [];
    chatterClock = 0;
    lineIndex = 0;
    venues.splice(0, venues.length, ...anchors.slice(1).map((x, i) => ({
      x, name: TIERS[tier].venues[i], boss: TIERS[tier].bosses.find(boss => boss.stage === i + 1),
      w: 176, h: 92 + (i * 31) % 68 + artEra * 8,
    })));
    model = null;
    initialCamera = true;
  }

  function init(element, index, progress) {
    canvas = element;
    ctx = canvas.getContext("2d");
    reset(index, progress);
    resize();
    window.NEON_ASSETS.art.then(manifest => {
      for (const [slots, cache] of [[manifest.portraits, portraits], [manifest.backdrops, backdrops],
        [manifest.stickers?.filter(slot => assistStickers.includes(slot.id)), assistArt]]) {
        for (const slot of slots || []) {
          window.NEON_ASSETS.loadImage(slot).then(picture => {
            if (picture) cache.set(slot.id, picture);
          });
        }
      }
    });
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    zoom = clamp(Math.min(width / 412, height / 450), .52, 1.5) * [1, .97, .94, .91, .865, .82, .74, .66][tier];
    zoom *= 1 + (motion.matches ? 0 : shift * .15);
    const tutorialView = tier === 0 && encounter.index === 0;
    if (width < 540 && tutorialView) zoom *= .8;
    viewWidth = width / zoom;
    road = height * (width < 540 ? .65 : .67);
    if (initialCamera) {
      const point = anchors[encounter.index + 1];
      camera = clamp(Math.min(point - viewWidth * .77, field - viewWidth * .33), 0, Math.max(0, length - viewWidth));
      initialCamera = false;
    }
  }

  function popup(x, y, message, color = "#b8ff9b", size = 17, sticker = false) {
    particles.push({ x, y, message, color, size, sticker, vx: 0, vy: -32, life: 1.15, full: 1.15 });
  }

  function burst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996;
      const life = .25 + i % 4 * .07;
      particles.push({ x, y, color, size: 2 + i % 4, vx: Math.cos(angle) * (44 + i * 5),
        vy: Math.sin(angle) * 98, life, full: life });
    }
  }

  function crate(x, value, y = 57, automatic = true) {
    drops.push({ x, y, value, age: 0, automatic });
  }

  function speak(unit, x, y, rival = false) {
    const lines = STREET_LINES[tier];
    bubbles = bubbles.filter(bubble => bubble.unit !== unit || !unit).slice(-1);
    bubbles.push({ unit, x, y, rival, text: unit?.role ? RIVAL_ARCHETYPES[unit.role].lines[artEra] : lines[lineIndex++ % lines.length], life: 3.5 });
    chatterClock = 3.9;
  }

  function claim(index, message) {
    const { x } = venues[index];
    burst(x, -15, pink, 27);
    popup(x, -venues[index].h - 15, "CLAIMED!!", "#e2ff75", 25, true);
    popup(x, -50, message, "#c8ffab", 20);
    const leader = squad[0];
    speak(leader, x - 55, 55);
    squad.forEach((unit, i) => { unit.cheer = 2.5 - i * .035; });
  }

  function cashConfetti(x, y, count) {
    for (let i = 0; i < count; i++) {
      particles.push({ x: x + i % 7 * 8 - 24, y, vx: (i % 9 - 4) * 29,
        vy: -105 - i % 5 * 23, life: 1.25, full: 1.25, bill: true });
    }
  }

  function aim(x, y, state, events) {
    const found = drops.find(drop => Math.abs(drop.x - x) < 26 && Math.abs(drop.y - y) < 30);
    if (found) return takeDrop(found, events);
    if (state.bossGate || encounter.index === STAGE_COUNT) {
      if (Math.abs(venues[Math.min(encounter.index, STAGE_COUNT - 1)].x - x) < 105 && y < 100) events.boss();
      return false;
    }
    if (jabCooldown > 0 || !squad.length) return false;
    jabCooldown = tuning.jabCooldownSec;
    const target = rivals.find(unit => unit.x <= field + tuning.jabReach);
    const impactX = Math.min(field + 88, target?.x ?? field + 54);
    const impactY = target?.y ?? squad[0].y;
    squad[0].swing = 1;
    shockwave = { x: impactX, y: impactY - 25, time: tuning.jabShockwaveSec };
    popup(impactX, impactY - 34, tuning.jabWords[jabIndex++ % tuning.jabWords.length], gold, 24, true);
    burst(impactX, impactY - 25, gold, 11);
    if (target) {
      const splash = rivals.filter(unit => unit !== target &&
        Math.hypot(unit.x - target.x, unit.y - target.y) <= tuning.jabSplashRadius);
      const before = rivals.length;
      const boost = state.overdriveRemaining > 0 ? 1.5 : 1;
      hit(target, tuning.jabDamage * boost, events, tuning.jabLaunch, gold, 2);
      for (const unit of splash) hit(unit, tuning.jabSplashDamage * boost, events, tuning.jabSplashLaunch);
      multiKo(before, impactX, impactY, false);
    }
    return true;
  }

  function startEncounter(index) {
    encounter = { index, elapsed: 0, lineup: [], launched: 0, lastArrival: -Infinity, echoUsed: false,
      reliefAt: null, density: emptyDensity() };
    rivals = [];
    rivalPressure = clashClock = 0;
    if (telemetry) telemetry.zeroSec = 0;
  }

  function plan(index, stakes) {
    const base = tuning.waveBudgets[index];
    const budget = base * (1 + stakes * .2);
    const lineup = ENCOUNTER.lineups[Math.min(4, Math.floor(index / 2))].slice();
    let spare = base - lineup.reduce((sum, role) => sum + ENCOUNTER.costs[role], 0);
    for (let i = 0; i < spare; i++) lineup.push("brawler");
    spare = Math.floor(budget + 1e-8) - base;
    while (spare > 0) {
      const role = spare >= 2 ? (lineup.length % 2 ? "bomber" : "tank") : "brawler";
      lineup.push(role);
      spare -= ENCOUNTER.costs[role];
    }
    return { lineup, budget, stakes };
  }

  function spawnRival(role, slot) {
    const { x } = venues[encounter.index];
    const hp = RIVAL_ARCHETYPES[role].hp * Math.max(tuning.rivalHealthFloor,
      1 - encounter.index * tuning.rivalHealthFalloff - encounter.stakes * tuning.stakesHealthFalloff);
    const unit = { role, x, y: 43 + slot * 21 % 79, type: 0, hit: 0, hp, maxHp: hp,
      weaponClock: tuning.rivalFirstAttackSec, stagger: 0, lift: 0, liftSpeed: tuning.entranceHopSpeed, knockback: 0 };
    rivals.push(unit);
    burst(x, 36, palette[encounter.index % palette.length], 14);
    if (chatterClock <= 0) speak(unit, x, unit.y, true);
  }

  function knockOut(unit, events) {
    rivals.splice(rivals.indexOf(unit), 1);
    telemetry.kills++;
    encounter.density.kills++;
    particles.push({ x: unit.x, y: unit.y - unit.lift, unit, vx: Math.max(106, unit.knockback),
      vy: -133, gravity: 460, life: .62, full: .62 });
    const offset = recentPayouts.length * 17;
    recentPayouts.push(.42);
    popup(unit.x + offset, unit.y - 46 - offset, "+$" + events.bounty(encounter.stakes), "#baff9b", 17);
  }

  function hit(unit, damage, events, launch = 0, sparks = gold, hits = 1) {
    unit.hp -= damage;
    unit.hit = 1;
    if (launch) {
      unit.knockback = launch * tuning.knockbackSpeed * streetPace;
      unit.liftSpeed = tuning.launchBaseSpeed + launch * tuning.launchSpeed * streetPace;
      unit.stagger = Math.max(unit.stagger, .19 + launch * .004);
    }
    particles.push({ x: unit.x, y: unit.y - 32, vx: 0, vy: -12, life: .31, full: .31, impact: true });
    burst(unit.x, unit.y - 29, sparks, hits > 1 ? 12 : 5);
    combo = comboTime > 0 ? combo + hits : hits;
    comboTime = tuning.comboWindowSec;
    telemetry.hits += hits;
    encounter.density.hits += hits;
    if (unit.hp <= 0) knockOut(unit, events);
  }

  function multiKo(before, x, y, stop = true) {
    const count = before - rivals.length;
    if (count < 2) return;
    cashConfetti(x, y, count * 6);
    popup(x + 43, y - 60, count + "× KO!!", "#eaff9b", 23, true);
    if (stop && !motion.matches) hitStop = tuning.multiKoHitStopSec;
  }

  function assist(state, events, repeated = false) {
    sweep = { time: tuning.assistSweepSec, hyper: false, color: ["#ff813b", "#ffdc75", "#62f3ff", "#de9aff", "#cfff52"][artEra] };
    captureBoost += repeated ? .08 : .14 * state.rules.assist;
    const targets = [...rivals];
    for (const unit of targets) {
      const crowded = targets.some(other => other !== unit && Math.abs(other.x - unit.x) < 80);
      const damage = tuning.assistDamage * state.rules.assist * ((tier === 3 || tier === 4) && unit.role === "tank" ? 1.75 : 1) *
        (state.overdriveRemaining > 0 ? 2 : 1);
      hit(unit, damage, events, tier === 6 ? 96 : (tier <= 1 && crowded || tier === 4 && unit.role === "tank") ? 68 : 48, sweep.color, 6);
    }
    if (tier === 6) {
      for (const unit of [...rivals]) {
        if (rivals.some(other => other !== unit && Math.abs(other.x - unit.x) < 85)) hit(unit, .85, events, 12, sweep.color, 3);
      }
    }
    if (tier === 7 && !repeated && !encounter.echoUsed && phase() === "peak") {
      encounter.echoUsed = true;
      echo = tuning.assistEchoSec;
    }
    if (tier === 0) {
      for (const offset of [-35, 0, 35, 70]) burst(field + offset, 42 - offset * .2, sweep.color, 14);
    }
    multiKo(targets.length, field + 65, 46);
    popup(field + 21, 14, repeated ? "DOUBLE TAG!!" : tier === 0 ? "FIRE SCATTER!!" : "TAG TEAM!!", sweep.color, 23, true);
  }

  function command(action, state, events) {
    if (cooldown > 0 || encounter.index === STAGE_COUNT) return false;
    cooldown = tuning.assistCooldownSec;
    if (action === "assist") assist(state, events);
    else {
      const before = rivals.length;
      guard = tuning.guardTime;
      popup(field, 12, tier === 5 ? "RADIO SHOCK!!" : "GUARD UP!!", cyan, 23, true);
      let previous = field;
      for (const unit of [...rivals].filter(unit => unit.x <= field + 210)) {
        if (tier === 5) {
          particles.push({ from: { x: previous, y: 24 }, x: unit.x, y: unit.y - 21, vx: 0, vy: 0, life: .36, full: .36 });
          previous = unit.x;
          hit(unit, 1.1, events, 44, cyan, 4);
          unit.stagger = Math.max(unit.stagger, 1.3);
        } else if (unit.role === "tank" || unit.role === "bomber") {
          unit.weaponClock = Math.max(unit.weaponClock, guard + .35);
          hit(unit, .75, events, 30, cyan, 2);
          if (tier === 2) unit.stagger = Math.max(unit.stagger, 1.4);
        }
      }
      multiKo(before, field + 65, 46, false);
    }
    return true;
  }

  function hyper(events) {
    sweep = { time: tuning.hyperSweepSec, hyper: true, color: "#ff64e5" };
    if (!rivals.length) return;
    const targets = [...rivals];
    const hits = Math.min(tuning.hyperHitsPerRival, Math.floor(tuning.hyperHitLimit / targets.length));
    for (const unit of targets) hit(unit, tuning.hyperDamage, events, 76, sweep.color, hits);
    multiKo(targets.length, field + 72, 42);
  }

  function takeDrop(drop, events) {
    drops.splice(drops.indexOf(drop), 1);
    burst(drop.x, drop.y, gold);
    events.collect(drop);
  }

  function move(unit, target, speed, dt) {
    const step = clamp(target - unit.x, -speed * dt * streetPace, speed * dt * streetPace);
    unit.x += step;
    unit.running = Math.abs(step) > dt * 12;
    unit.hit = Math.max(0, unit.hit - dt * 1.9);
    unit.swing = Math.max(0, (unit.swing || 0) - dt * 2.1);
    unit.cheer = Math.max(0, (unit.cheer || 0) - dt);
  }

  const emptyHybrids = [];

  function setSquad(counts, hybrids = emptyHybrids) {
    const rank = Math.floor(formationRotation / 4);
    const numbers = CREW.map(({ id }) => counts[id] || 0);
    const total = numbers.reduce((sum, n) => sum + n, 0);
    const hybridTotal = hybrids.reduce((sum, { count }) => sum + count, 0);
    const room = squadLimit - 1;
    const hybridSlots = Math.min(hybridTotal, room - Math.min(total, 6));
    const cycle = hybridTotal > hybridSlots && hybrids.length > 0 ? rank % hybrids.length : 0;
    const key = numbers.join("/") + ":" + cycle;
    if (squadKey === key && squadHybrids === hybrids) return;
    squadKey = key;
    squadHybrids = hybrids;

    const next = [{ key: "leader", type: -1 }];
    const rotated = [...hybrids.slice(cycle), ...hybrids.slice(0, cycle)];
    for (let copy = 0; next.length <= hybridSlots; copy++) {
      for (const { recipe, count } of rotated) {
        if (copy < count && next.length <= hybridSlots) next.push({ key: recipe.id + "/" + copy, recipe });
      }
    }
    for (let copy = 0; next.length < Math.min(squadLimit, 1 + hybridSlots + total); copy++) {
      numbers.forEach((count, type) => {
        if (copy < count && next.length < squadLimit) next.push({ key: type + "/" + copy, type });
      });
    }
    const previous = new Map(squad.map(unit => [unit.key, unit]));
    squad = next.map((entry, i) => {
      const slot = entry.recipe ? i - 1 : Math.max(0, i - hybridSlots);
      const offset = entry.recipe ? 41 + slot % 3 * 72 + Math.floor(slot / 3) * 24 :
        Math.floor(slot / 4) * 29 + slot % 4 * 11;
      const lane = entry.recipe ? 83 + slot % 3 * 11 - Math.floor(slot / 3) % 3 * 24 :
        34 + slot % 4 * 25 + Math.floor(slot / 4) % 2 * 6;
      const unit = previous.get(entry.key) || { ...entry, x: formationX(offset), y: lane, hit: 0 };
      return Object.assign(unit, { offset, lane });
    });
  }

  function formationX(offset) {
    return Math.max(anchors[0] - 23, field - offset);
  }

  function update(dt, state, events) {
    model = state;
    const { venueProgress: progress } = state;
    const activeIndex = firstRival(progress);
    if (activeIndex !== encounter.index && (encounter.reliefAt === null ||
        encounter.elapsed >= encounter.reliefAt + reliefSec - 1e-6)) {
      startEncounter(activeIndex);
      captureBoost = 0;
      echo = null;
    }
    const index = encounter.index;
    const point = anchors[index + 1];
    const drive = state.overdriveRemaining > 0;
    formationRotation += dt;
    setSquad(state.crewCounts, state.hybrids);
    const push = 1 + (state.streetPush || 0);
    chatterClock -= dt;
    cooldown = Math.max(0, cooldown - dt);
    jabCooldown = Math.max(0, jabCooldown - dt);
    guard = Math.max(0, guard - dt);
    comboTime = Math.max(0, comboTime - dt);
    if (shockwave && (shockwave.time -= dt) <= 0) shockwave = null;
    const freeze = Math.min(hitStop, dt);
    hitStop -= freeze;
    frozenAnimationMs += freeze * 1000;
    const motionDt = dt - freeze;
    if (sweep && (sweep.time -= dt) <= 0) sweep = null;
    if (echo !== null && (echo -= dt) <= 0) {
      echo = null;
      if (phase() === "peak") assist(state, events, true);
    }

    const previousField = field;
    let focus = point;
    if (index < STAGE_COUNT && !state.bossGate) {
      const previous = phase();
      encounter.elapsed += dt;
      const current = phase();
      if (current === "peak") {
        if (previous === "build") {
          Object.assign(encounter, plan(index, state.stakesLevel));
          popup(field + 70, 15, "INCOMING!", gold, 25, true);
        }
        if (encounter.launched < encounter.lineup.length && rivals.length < maxLiveEnemies &&
            encounter.elapsed >= nextArrival()) {
          const slot = encounter.launched++;
          spawnRival(encounter.lineup[slot], slot);
          encounter.lastArrival = encounter.elapsed;
        }
        const engaged = rivals.some(unit => unit.x <= field + tuning.meleeRange);
        const speed = engaged ? tuning.combatAdvanceSpeed : tuning.chargeSpeed;
        field += clamp(point - (engaged ? 14 : 64) - field, 0, speed * streetPace * push * motionDt);
        sampleDensity(dt);
        if (motionDt > 0 && fight(motionDt, state, events, drive)) return;
        const cleared = rivals.length === 0 && encounter.launched === encounter.lineup.length;
        if (cleared || encounter.elapsed >= peakEnd) {
          encounter.reliefAt = encounter.elapsed;
          cashConfetti(field + 43, 42, 13);
          if (cleared) events.waveCleared(encounter.stakes);
          else {
            for (const unit of rivals) burst(unit.x, unit.y - 26, gold, 8);
            popup(field + 32, 20, "RIVALS RETREAT!", gold, 21, true);
            rivals = [];
          }
          events.relief(encounter.stakes);
        }
      } else if (current === "relief") {
        const reliefElapsed = encounter.elapsed - encounter.reliefAt;
        const nextDoor = venues[index].boss ? point + 145 : anchors[index + 2];
        focus = Math.max(point, field + 108);
        const nextApproach = nextDoor - tuning.approachStartGap -
          Math.max(0, reliefSec - reliefElapsed) * tuning.reliefAdvanceSpeed;
        field += clamp(nextApproach - field, 0, tuning.chargeSpeed * streetPace * push * motionDt);
        if (progress[index] < 1) {
          const rate = push * (.252 + Math.min(.045, .009 * Math.log1p(state.crewPower)) +
            Math.min(.02, (state.rules.capture - 1) * .04)) / LANDMARK_DURABILITY[index];
          const surge = Math.min(captureBoost, dt * .16);
          captureBoost -= surge;
          progress[index] = reliefElapsed >= reliefSec - 1e-6 ? 1 :
            Math.min(.995, progress[index] + rate * dt * (drive ? 1.2 : 1) + surge);
          if (progress[index] === 1) {
            telemetry.captures++;
            telemetry.captureSec += encounter.elapsed;
            encounter.density.captures = 1;
            encounter.density.captureSec = encounter.elapsed;
            lastWave = { index, ...densityReading(encounter.density) };
            events.claim(index, encounter.stakes);
          }
        }
      } else {
        const gap = tuning.approachStartGap -
          (tuning.approachStartGap - tuning.approachEndGap) * encounter.elapsed / buildUpSec;
        field += clamp(point - gap - field, 0, tuning.chargeSpeed * streetPace * push * motionDt);
      }
    } else {
      field += clamp(point - 30 - field, 0, tuning.chargeSpeed * streetPace * push * motionDt);
    }
    const advance = field - previousField;
    streetTravel += Math.max(advance * .27, 6 * motionDt);
    if (motionDt > 0) {
      for (const unit of squad) {
        move(unit, formationX(unit.offset), tuning.formationSpeed, motionDt);
        unit.y += (unit.lane - unit.y) * Math.min(1, motionDt * 8);
      }
      dustClock = Math.max(0, dustClock - motionDt);
      if (advance > motionDt * 32 && dustClock === 0 && !motion.matches) {
        for (const unit of squad.slice(0, 4)) burst(unit.x - 13, unit.y + 1, "#be9875", 3);
        dustClock = tuning.dustIntervalSec;
      }
    }
    for (const drop of [...drops]) {
      drop.age += dt;
      if (drop.automatic && drop.age > 2.7) takeDrop(drop, events);
      else if (drop.age > 20) drops.splice(drops.indexOf(drop), 1);
    }
    updateParticles(motionDt);
    shift = Math.max(0, shift - dt);
    const target = Math.min(focus - viewWidth * .77, field - viewWidth * .33);
    const delta = clamp(target + pan, 0, Math.max(0, length - viewWidth)) - camera;
    const scrollStep = tuning.scrollSpeedPxPerSec * streetPace * motionDt;
    camera += clamp(delta * Math.min(1, motionDt * 7), -scrollStep, scrollStep);
    border += (field - border) * Math.min(1, dt * 7);
  }

  function fight(dt, state, events, drive) {
    const index = encounter.index;
    const pressure = garrisonPower(index, 1 + encounter.stakes * .2);
    const power = (14 + 32 * state.crewPower) * state.rules.capture * state.upgradePower;
    const ratio = Math.min(1, power / Math.max(1, pressure));
    rivalPressure = Math.max(0, rivalPressure - dt);
    rivals.sort((a, b) => a.x - b.x);
    for (const [i, unit] of [...rivals].entries()) {
      unit.x += unit.knockback * dt;
      unit.knockback *= Math.exp(-tuning.knockbackDrag * dt);
      unit.lift = Math.max(0, unit.lift + unit.liftSpeed * dt);
      unit.liftSpeed = unit.lift > 0 ? unit.liftSpeed - tuning.launchGravity * dt : 0;
      unit.stagger = Math.max(0, unit.stagger - dt);
      const gap = unit.role === "bomber" ? 66 : 28 + i % 4 * 15;
      const speed = unit.stagger > 0 ? 0 : (RIVAL_ARCHETYPES[unit.role].speed + tier * 6) * tuning.enemySpeedMult;
      move(unit, field + gap, speed, dt);
      if (unit.stagger > 0 || unit.x > field + tuning.meleeRange) continue;
      const floor = rivalPressure > 0 ? tuning.rivalWindupSec : 0;
      if (unit.weaponClock > floor) unit.weaponClock = Math.max(floor, unit.weaponClock - dt);
      if (rivalPressure > 0) continue;
      if (unit.weaponClock > 0) continue;
      unit.weaponClock = tuning.rivalAttackSec;
      rivalPressure = tuning.rivalPressureCooldownSec;
      unit.swing = 1;
      const ally = squad[i % squad.length];
      ally.hit = 1;
      const incoming = (unit.role === "brawler" ? 3 : unit.role === "champion" ? 7 : 5) + encounter.stakes;
      if (guard > 0) {
        hit(unit, .65, events, 35, cyan, 2);
      } else {
        comboTime = 0;
        burst(ally.x, ally.y - 27, pink, 9);
      }
      if (events.hqHit(incoming * (guard > 0 ? state.guardDamage ?? tuning.guardDamage : 1), "RIVAL HIT")) return true;
    }
    const target = rivals.find(unit => unit.x <= field + tuning.meleeRange);
    if (!target) return false;
    clashClock -= dt;
    if (clashClock > 0) return false;
    clashClock += 1 / tuning.crewAttackRate;
    const armor = target.role === "tank" ? .8 : target.role === "champion" && !drive ? .8 : 1;
    // Keep the wave populated between the hybrids’ pack-wide strikes.
    const boost = .06 * (state.fusionPower || 0) / Math.max(1, state.crewPower);
    const damage = tuning.crewDamage * (.85 + .15 * ratio + boost) * armor * (drive ? 1.55 : 1);
    strikeIndex++;
    const hybrids = strikeIndex % 9 === 0 ? squad.filter(unit => unit.recipe) : [];
    if (hybrids.length) fusionStrike(hybrids[hybridIndex++ % hybrids.length], target, damage, events);
    else {
      squad[Math.floor(Math.random() * squad.length)].swing = 1;
      hit(target, damage, events);
    }
    events.clash();
    return false;
  }

  const fusionStyles = {
    slushie: { scale: 1.55, reach: 82, launch: 32, splash: .18 },
    nyan: { scale: 1.64, reach: 115, launch: 14, splash: .19, chain: true },
    bus: { scale: 1.72, reach: 190, launch: 46, splash: .12 },
    kaiju: { scale: 1.86, reach: 132, launch: 35, splash: .25 },
    fleet: { scale: 1.95, reach: 195, launch: 24, splash: .28 },
    custom: { scale: 1.58, reach: 75, launch: 18, splash: .15 },
  };

  function fusionStrike(unit, target, damage, events) {
    const { recipe } = unit;
    const style = fusionStyles[recipe.kind];
    const colors = recipe.parts.map(part => part.color);
    const before = rivals.length;
    const targets = [target, ...rivals.filter(rival => rival !== target && Math.abs(rival.x - target.x) <= style.reach)];
    let from = { x: unit.x + 25, y: unit.y - 38 };
    unit.swing = 1;
    for (const [i, rival] of targets.entries()) {
      const x = rival.x, y = rival.y - 33 - rival.lift;
      particles.push({ from, x, y, colors, spectrum: recipe.kind === "fleet", vx: 0, vy: 0, life: .34, full: .34 });
      if (style.chain) from = { x, y };
      hit(rival, damage * (i ? style.splash : 1.12), events, i ? style.launch : style.launch / 2, colors[i % 2], i ? 1 : 2);
      burst(x, y, colors[1 - i % 2], i ? 6 : 14);
    }
    particles.push({ x: target.x, y: target.y + 2, ring: style.reach, colors, vx: 0, vy: 0, life: .48, full: .48 });
    popup(target.x, 7, recipe.call, colors[0], 19, true);
    if (recipe.kind === "kaiju" && !motion.matches) hitStop = Math.max(hitStop, tuning.multiKoHitStopSec);
    multiKo(before, target.x, target.y);
  }

  function updateParticles(dt) {
    bubbles = bubbles.filter(bubble => (bubble.life -= dt) > 0);
    recentPayouts = recentPayouts.map(life => life - dt).filter(life => life > 0);
    particles = particles.filter(p => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!p.message && !p.from && !p.ring) p.vy += (p.gravity ?? 140) * dt;
      return p.life > 0;
    });
  }

  function skyline() {
    const scale = DISTRICTS[tier].color;
    const art = backdrops.get(TIERS[tier].backdrop);
    if (art) {
      const scaleToCover = Math.max(width * 1.14 / art.naturalWidth, height / art.naturalHeight);
      const w = art.naturalWidth * scaleToCover;
      const h = art.naturalHeight * scaleToCover;
      const travel = clamp((camera + streetTravel * .18) / Math.max(1, length - viewWidth), 0, 1);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(art, (width - w) / 2 + (width - w) * .38 * (travel * 2 - 1), (height - h) / 2, w, h);
      const tint = ctx.createLinearGradient(0, 0, 0, height);
      tint.addColorStop(0, "#11082470");
      tint.addColorStop(.46, scale + "2c");
      tint.addColorStop(1, "#19091ddd");
      rect(0, 0, width, height, tint);
      historicalSkyline(scale);
      return;
    }
    const sky = ctx.createLinearGradient(0, 0, 0, road);
    sky.addColorStop(0, "#09091e");
    sky.addColorStop(.55, ["#211235", "#251039", "#151d44", "#0c1c34", "#28113d"][artEra]);
    sky.addColorStop(1, ["#622353", "#751856", "#254176", "#26646a", "#6a285b"][artEra]);
    rect(0, 0, width, height, sky);
    const lightX = width * .67 - camera * .029;
    glow(lightX, road * .68, width * .62, scale + "31");
    for (const [x, y] of stars) {
      const sx = ((x * width / 997 - camera * .08) % width + width) % width;
      const sy = 118 + y / 491 * (road * .63);
      rect(sx, sy, y % 7 === 0 ? 2 : 1, y % 7 === 0 ? 2 : 1, y % 3 ? "#dcd8ff89" : scale);
    }
    if (artEra === 0) {
      historicalSkyline(scale);
      return;
    } else if (artEra === 1) {
      medievalKingdom(lightX, scale);
    } else if (artEra === 2) {
      const sunY = road * .58;
      oval(lightX, sunY, 52 + artEra * 14, 52 + artEra * 14, scale + "39");
      for (let i = 0; i < 9; i++) line(lightX - 48, sunY + i * 5, lightX + 48, sunY + i * 5, "#250d392c", 2);
      buildings(.065, road - 104, 37, "#2b264c", scale, false);
      buildings(.13, road - 58, 52, "#252449", scale, false);
      buildings(.32, road - 19, 84, "#21152f", scale, true);
      rail();
      storm(scale);
    } else if (artEra === 3) {
      glow(lightX, road * .58, 132, "#90fff96c");
      oval(lightX, road * .58, 61, 61, "#317dab", "#a8fffc", 2);
      for (let i = 0; i < 5; i++) {
        oval(lightX + (i % 3 - 1) * 20, road * .58 - 32 + i * 14, 25 - i * 2, 5 + i, "#62c6a580");
      }
      for (let i = 0; i < 3; i++) {
        const x = ((i * (width / 2) - camera * (.12 + i * .05)) % width + width) % width;
        oval(x, road + 36, width * .55, 75 + i * 20, ["#172440", "#202d4f", "#323e57"][i]);
      }
    } else {
      ctx.save();
      ctx.translate(lightX, road * .64);
      ctx.rotate(-.36);
      for (let i = 0; i < 9; i++) {
        oval(0, 0, width * (.16 + .04 * i), 16 + i * 12, null, i % 2 ? "#bd48ee25" : "#66abff25", 2 + i);
      }
      ctx.restore();
      for (let i = 0; i < 5; i++) {
        const x = ((i * 171 - camera * (.11 + i * .02)) % (width + 160) + width + 160) % (width + 160) - 80;
        const y = road * (.47 + i * .065) + Math.sin(now / 2800 + i) * 14;
        glow(x, y, 112, (i % 2 ? "#ed4fc5" : "#646cff") + "55");
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-.28);
        oval(0, 0, 34 + i * 4, 34 + i * 4, palette[i] + "60", palette[i], 1);
        oval(0, 0, 51 + i * 5, 13, null, palette[i] + "b1", 2);
        ctx.restore();
      }
    }
    historicalSkyline(scale);
  }

  function historicalSkyline(color) {
    const horizon = road - 4;
    const offset = (camera * .19 + streetTravel * .24) % 240;
    if (tier === 0) {
      stoneValley(width * .77 - offset * .2, color);
    } else if (tier === 1) {
      oval(width * .72 - offset * .2, road * .50, 44, 44, "#ffbb526b", color, 2);
      for (let x = -offset - 195; x < width + 100; x += 240) {
        poly([[x + 62, horizon], [x + 145, horizon - 96], [x + 212, horizon]], "#80522cce", "#e0a54f85");
        for (let step = 0; step < 5; step++) {
          rect(x + step * 13, horizon - (step + 1) * 13, 132 - step * 26, 15, step % 2 ? "#8c5942" : "#a66c42");
          line(x + step * 13, horizon - (step + 1) * 13, x + 132 - step * 13, horizon - (step + 1) * 13, color + "a0", 2);
        }
      }
    } else if (tier === 2) {
      for (let x = -offset - 240; x < width; x += 240) {
        rect(x, horizon - 88, 214, 88, "#806878ed");
        for (let bay = 0; bay < 5; bay++) {
          const column = x + 8 + bay * 42;
          oval(column + 16, horizon - 64, 16, 20, "#342143");
          rect(column, horizon - 64, 32, 64, "#342143");
          rect(column - 5, horizon - 83, 7, 83, "#e1c9b5");
          line(column - 6, horizon - 88, column + 37, horizon - 88, "#ffebc8", 4);
        }
      }
    } else if (tier === 3) {
      for (let x = -offset - 130; x < width; x += 240) {
        battlements(x, horizon - 76, 47, 76, "#352145", color);
        battlements(x + 91, horizon - 48, 112, 48, "#30213d", color);
      }
    } else if (tier === 4) {
      for (let x = -offset - 240; x < width; x += 240) {
        rect(x + 7, horizon - 39, 196, 39, "#503243");
        for (let i = 0; i < 3; i++) {
          const top = horizon - 107 + i * 17;
          const stack = x + 14 + i * 36;
          rect(stack, top, 14, horizon - top, "#785040");
          line(stack - 2, top, stack + 16, top, color, 4);
          oval(stack + 4 + Math.sin(now / 800 + i) * 10, top - 17, 24, 10, "#cba6a85c");
        }
        ctx.save();
        ctx.translate(x + 164, horizon - 33);
        ctx.rotate(now / 1250);
        oval(0, 0, 28, 28, "#5c3940", color, 5);
        for (let tooth = 0; tooth < 10; tooth++) {
          ctx.rotate(Math.PI / 5);
          rect(-3, -35, 6, 10, color);
        }
        oval(0, 0, 10, 10, "#201521", color, 3);
        ctx.restore();
      }
    } else if (tier === 5) {
      rail();
      for (let x = -offset - 80; x < width; x += 120) {
        rect(x, horizon - 79, 33, 79, "#292047bc");
        for (let i = 0; i < 5; i++) line(x + 6, horizon - 67 + i * 10, x + 27, horizon - 67 + i * 10, color + "9b", 2);
      }
    } else if (tier === 6) {
      for (let x = -offset - 110; x < width; x += 160) {
        oval(x, horizon + 13, 66, 52, "#18475fbb", color, 2);
        oval(x, horizon + 13, 26, 52, null, color + "75", 1);
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const x = (width * .25 + i * (width + 200) / 5 - offset + width + 200) % (width + 200) - 100;
        const y = road * (.58 + .044 * i);
        line(x - 27, y + 14, x + 22, y, palette[i] + "98", 3);
        poly([[x, y], [x + 39, y - 6], [x + 21, y + 9]], palette[i], "#f6e7ff", 1);
      }
    }
  }

  function stoneValley(moonX, accent) {
    const moonY = road * .43;
    oval(moonX, moonY, 68, 68, "#f7c691", "#ffe9ba", 2);
    for (const [x, y, r] of [[-26, -30, 11], [11, 8, 18], [38, -24, 9], [-25, 30, 13]]) {
      oval(moonX + x, moonY + y, r, r * .7, "#a9666f67");
    }
    const x = width * .32 - camera * .072;
    const y = road * .46;
    poly([[-80, road], [x - 64, y + 38], [x - 18, y], [x + 17, y + 5],
      [x + 59, y + 68], [x + 170, road]], "#412437");
    line(x - 18, y, x + 17, y + 5, "#ff9153", 5);
    line(x + 5, y + 6, x + 44, y + 63, "#fa7453", 4);
    for (let i = 0; i < 6; i++) {
      const drift = (now / 1400 + i / 6) % 1;
      oval(x - drift * 38, y - 12 - drift * 70, 8 + drift * 22, 7 + drift * 10, "#ae777230");
    }
    const offset = (camera + streetTravel) * .23;
    for (let i = Math.floor(offset / 164); i < (offset + width + 164) / 164; i++) {
      const base = i * 164 - offset;
      poly([[base - 80, road], [base - 45, road - 21], [base + 22, road - 42], [base + 100, road]], "#331d37");
      const top = road - 77 - i % 3 * 12;
      line(base + 10, road, base - 10, top, "#21142c", 7);
      for (let j = 0; j < 5; j++) {
        const leafX = base - 10 + (j - 2) * 16;
        poly([[base - 11, top], [leafX, top - 14 - j % 3 * 4], [leafX + 14, top + 4], [leafX, top - 3]], "#241831");
      }
      line(base + 44, road - 18, base + 54, road - 27, accent + "70", 2);
      line(base + 54, road - 27, base + 64, road - 17, accent + "70", 2);
    }
  }

  function battlements(x, y, w, h, brick, accent) {
    rect(x, y, w, h, brick);
    for (let c = 0; c < w; c += 15) rect(x + c, y - 8, Math.min(8, w - c), 8, brick);
    for (let c = 10; c < w - 6; c += 24) rect(x + c, y + 13, 4, 11, accent);
  }

  function medievalKingdom(moonX, accent) {
    oval(moonX, road * .47, 58, 58, "#d6a4f269");
    for (const [speed, interval, brick] of [[.08, 127, "#392849"], [.24, 156, "#2e203d"]]) {
      const offset = (camera + streetTravel) * speed;
      for (let i = Math.floor(offset / interval); i < (offset + width + interval) / interval; i++) {
        const x = i * interval - offset;
        const h = 44 + i * 83 % 45;
        battlements(x, road - h, interval, h, brick, accent + "38");
        battlements(x + 19, road - h - 32, 37, h + 32, brick, "#ffb06098");
        line(x + 39, road - h - 66, x + 39, road - h - 35, "#e9b3da");
        poly([[x + 39, road - h - 66], [x + 74, road - h - 59], [x + 39, road - h - 50]], "#a0466d");
        if (speed > .1) {
          glow(x + 103, road - h + 23, 21 + Math.sin(now / 90 + i) * 4, "#ff8f4a90");
          rect(x + 101, road - h + 20, 4, 8, "#ffd19a");
        }
      }
    }
  }

  function buildings(speed, base, step, color, accent, near) {
    const offset = (camera + streetTravel) * speed;
    for (let i = Math.floor(offset / step); i < (offset + width + step) / step; i++) {
      const x = i * step - offset;
      const w = step * (.55 + ((i * 7) % 4) * .1);
      const h = (28 + (i * 83) % 145) * (artEra === 2 ? 1.55 : 1) * (near ? 1.2 : .73);
      const y = base - h;
      rect(x, y, w, h, color);
      poly([[x, y], [x + 8, y - 10], [x + w + 8, y - 10], [x + w, y]], near ? "#45405f" : "#343452");
      rect(x + w - 3, y, 3, h, "#111128");
      for (let r = 0; r < h - 12; r += near ? 19 : 13) {
        for (let c = 7; c < w - 4; c += 12) {
          if ((r + c + i) % 5 < 3) rect(x + c, y + r + 8, near ? 5 : 3, near ? 4 : 2, accent + (near ? "6e" : "38"));
        }
      }
      if (near) rect(x + w * .61, y - 23, 2, 25, accent + "82");
    }
  }

  function rail() {
    const y = road - 78;
    rect(0, y, width, 7, "#736097");
    rect(0, y + 7, width, 7, "#171129");
    for (let i = -1; i < width / 126 + 2; i++) rect(i * 126 - camera * .28 % 126, y + 8, 7, 62, "#423052");
    const x = (now * .19 - camera * .33) % (width + 240) - 200;
    poly([[x, y - 17], [x + 150, y - 17], [x + 178, y - 7], [x + 172, y], [x, y]], "#db82e9", ink);
    rect(x + 9, y - 12, 140, 4, cyan);
  }

  function storm(accent) {
    for (let i = 0; i < 56; i++) {
      const x = ((i * 89 - now * .22 - camera * .12) % width + width) % width;
      const y = 116 + (i * 173 + now * .45) % Math.max(1, road);
      line(x, y, x - 7, y + 18, accent + "45");
    }
    const x = width * .65 - camera * .04;
    const sweep = Math.sin(now / 1350) * 160;
    poly([[x, road], [x - 62 + sweep, 103], [x + 46 + sweep, 103]], "#a5a9ff19");
  }

  function avenue() {
    const left = camera - 100;
    const right = camera + viewWidth + 100;
    rect(left, -12, right - left, 420, artEra === 0 ? "#291825" : "#16132c");
    rect(left, 0, right - left, 25, artEra === 0 ? "#583535" : "#332741");
    rect(left, 25, right - left, 126, artEra === 0 ? "#36212b" : "#21192f");
    rect(left, 154, right - left, 240, "#110f23");
    rect(left, 0, border - left > 0 ? Math.min(right - left, border - left) : 0, 395, "#fb298218");
    line(left, 23, right, 23, "#675074", 3);
    line(left, 148, right, 148, "#8b5489", 2);
    const laneOffset = streetTravel % 184;
    for (let mark = Math.floor((left + laneOffset) / 92); mark * 92 - laneOffset < right; mark++) {
      const x = mark * 92 - laneOffset;
      rect(x, 86, 41, 2, x < border ? "#d4458b" : "#56768d");
      poly([[x, 156], [x + 1, 156], [x - 30, 300], [x - 31, 300]], "#5d365f52");
      if (mark % 2 === 0) rect(x + 16, 136, 16, 3, x < border ? pink : cyan);
    }
    if (border > left && border < right) {
      glow(border, 64, 111, "#ff248971");
      ctx.shadowColor = pink;
      ctx.shadowBlur = 16;
      line(border + 29, 2, border - 27, 190, pink, 7);
      line(border + 29, 2, border - 27, 190, "#ffe3fa", 1.7);
      ctx.shadowBlur = 0;
      rect(border - 46, 155, 63, 18, "#440f36");
      label("FRONT LINE", border - 14, 164, 8, "#ffb6e3");
    }
  }

  function building(x, w, h, name, accent, progress, edge, ready = false) {
    const left = x - w / 2;
    const top = -h;
    const d = 22 + artEra * 4;
    glow(x, -18, w * .8, accent + "35");
    if (artEra === 0) {
      poly([[left - 10, 1], [left + 3, top + 34], [x - 29, top], [x + 31, top + 6],
        [left + w - 11, top + 25], [left + w + 15, 0]], "#58333e", "#231424");
      poly([[left + 13, 0], [left + 39, top + 24], [x - 11, top + 13], [x + 29, top + 23],
        [left + w - 19, 0]], "#342231");
      oval(x, -24, 34, 40, "#1a1120", accent + "ad", 3);
      for (const side of [-1, 1]) {
        line(x + side * 54, -49, x + side * 68, -66, accent + "8a", 3);
        line(x + side * 68, -66, x + side * 52, -73, accent + "8a", 3);
        oval(x + side * 60, -28, 8, 4, "#f8a656");
      }
    } else if (artEra === 1) {
      battlements(left + 12, top + 16, w - 24, h - 16, "#49354e", "#deb1ad");
      battlements(left, top + 4, 43, h - 4, "#685272", "#ffbf78");
      battlements(left + w - 43, top + 4, 43, h - 4, "#685272", "#ffbf78");
      poly([[x - 14, top + 7], [x + 14, top + 7], [x + 14, top + 49], [x, top + 59],
        [x - 14, top + 49]], accent + "9e", ink);
      label("♜", x, top + 31, 18, "#fff2ca");
      for (let row = 40; row < h - 12; row += 17) line(left, top + row, left + w, top + row, "#2e243a", 2);
    } else if (artEra === 4 && !edge) {
      const r = w * .32;
      const y = top + 35;
      oval(x, y, r, r, "#312045", accent, 3);
      glow(x - 10, y - 12, r, accent + "8e");
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-.23);
      oval(0, 0, w * .62, 18, null, accent, 4);
      oval(0, 0, w * .74, 22, null, accent + "64", 1);
      ctx.restore();
      rect(x - 29, -64, 58, 64, "#28203d");
    } else if (artEra === 3) {
      oval(x + 8, -43, w * .54, h * .58, "#163645", accent + "70", 2);
      oval(x, -43, w * .36, h * .58, null, accent + "61", 2);
      oval(x, -43, w * .17, h * .58, null, accent + "61", 2);
      rect(left - 10, -40, w + 20, 40, "#2c2b4d");
      line(left - 10, -40, left + w + 10, -40, accent, 2);
    } else {
      poly([[left + w, top], [left + w + d, top - d * .65], [left + w + d, -d * .65], [left + w, 0]], "#302442", ink);
      poly([[left, top], [left + d, top - d * .65], [left + w + d, top - d * .65], [left + w, top]], "#6b537d", ink);
      const face = ctx.createLinearGradient(left, top, left + w, 0);
      face.addColorStop(0, progress >= 1 ? "#5a2b58" : "#353653");
      face.addColorStop(1, "#211b35");
      rect(left, top, w, h, face);
      rect(left, top, 3, h, "#785e8d");
      for (let row = 30; row < h - 36; row += 17) {
        for (let col = 10; col < w - 12; col += 17) {
          rect(left + col, top + row, 10, 5, (row + col) % 6 ? accent + "69" : "#1d1831");
        }
      }
      for (let row = 24; row < h - 16; row += 24) {
        line(left + w + 3, top + row, left + w + d - 3, top + row - d * .55, accent + "7c", 2);
      }
      if (artEra === 2) {
        rect(x - 7, top - 39, 14, 32, "#57476e");
        line(x, top - 65, x, top - 35, accent, 2);
      }
      if (artEra === 4 && edge) {
        oval(x, top + 57, w * .75, 28, "#292345", accent, 3);
        oval(x, top + 55, w * .55, 11, "#60518a", accent, 1);
      }
    }
    const sign = top - 28;
    rect(left - 1, sign, w + 2, 24, "#160d27");
    rect(left - 1, sign, w + 2, 2, accent);
    label(name, x, sign + 12, edge ? 12 : 14, "#fff0fc", w - 8);
    rect(left + 7, sign + 24, w - 14, 5, "#110a21");
    rect(left + 7, sign + 24, (w - 14) * progress, 4, accent);
    if (artEra >= 2) {
      poly([[x - 44, -37], [x + 44, -37], [x + 51, -27], [x - 51, -27]], accent + "a5", ink);
      for (let i = -3; i <= 3; i++) rect(x + i * 12 - 3, -34, 6, 4, "#fff3fa8f");
      rect(x - 28, -25, 56, 25, "#18132d");
      rect(x - 25, -22, 50, 22, accent + "60");
      line(x, -23, x, 0, "#19142d", 3);
    }
    if (ready) {
      glow(x, sign - 31, 94, "#ffac3288");
      rect(x - 77, sign - 51, 154, 31, Math.floor(now / 270) % 2 ? "#6e264d" : "#402045");
      label("⚔ FIGHT BOSS!", x, sign - 34, 17, gold);
    }
  }

  function emblem(x, y, id, accent, size) {
    oval(x, y, size + 3, size + 3, ink, accent, 2);
    const art = portraits.get(id) || (id === "overlord_medieval" ? portraits.get("player_overlord") : null);
    if (!art) {
      const symbol = { overlord_stone: "🪨", boss_stone: "🦴", overlord_medieval: "♜", boss_medieval: "♞" };
      label(symbol[id] || (id === "player_overlord" ? "♛" : "⚔"), x, y, size, accent);
      return;
    }
    const crop = Math.min(art.naturalWidth, art.naturalHeight) * .78;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, size, 0, 2 * Math.PI);
    ctx.clip();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(art, (art.naturalWidth - crop) / 2, (art.naturalHeight - crop) * .31, crop, crop,
      x - size, y - size, size * 2, size * 2);
    ctx.restore();
  }

  function face(skin, rival, hit, swing, cheer, phase) {
    oval(0, -28, 15, 13, skin, ink, 2.7);
    if (hit || cheer || swing) {
      [-5, 6].forEach(x => {
        if (cheer) {
          starburst(x, -30, 5, 5, gold);
        } else if (hit) {
          oval(x, -29, 4.5, 5, "#fffdf5", ink, 1.2);
          oval(x + 1, -29, 1.6, 2.6, ink);
        } else {
          line(x - 4, -33, x + 3, -30, ink, 2.6);
          oval(x + 1, -29, 2.7, 2, "#fffdf5", ink, 1.2);
        }
      });
      if (cheer || hit) oval(3, -21, cheer ? 6 : 3, 3.5, ink);
      else {
        poly([[-4,-24],[10,-25],[9,-20],[-3,-19]], "#fffdf5", ink);
        line(0, -24, 0, -20, ink);
        line(5, -24, 5, -21, ink);
      }
      if (hit) {
        poly([[16,-33],[23,-42],[24,-34],[21,-31]], cyan, ink);
        poly([[-19,-27],[-23,-36],[-15,-31],[-15,-27]], cyan, ink);
      }
    } else {
      poly([[-13,-33],[14,-32],[12,-26],[5,-25],[1,-29],[-2,-26],[-10,-27]], ink);
      const glint = (phase + 1) * 6;
      line(-10 + glint, -31, -12 + glint, -28, rival ? "#ff7aaa" : cyan, 1.5);
      line(9, -31, 6, -27, "#fff9df", 1.5);
      poly([[0,-22],[10,-25],[8,-20],[3,-20]], "#fffdf5", ink);
    }
  }

  function starburst(x, y, size, points, color) {
    const vertices = Array.from({ length: points * 2 }, (_, i) => {
      const angle = i * Math.PI / points - Math.PI / 2;
      const radius = i % 2 ? size * .37 : size;
      return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
    });
    poly(vertices, color, ink);
  }

  function weapon(x, y, angle, swing, color, bat) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (swing > .25 && swing < .78) {
      poly([[1,1],[-12,-21],[-4,-32],[13,-36],[29,-23],[15,-26],[5,-24]], "#fff4b9ce", ink);
    }
    line(0, 2, 0, -22, ink, 7);
    line(0, 1, 0, -19, artEra < 2 ? "#915947" : color, 3.5);
    if (artEra === 0) {
      oval(0, -23, 5, 10, "#e5c59b", ink, 2);
      oval(-4, -28, 4, 4, "#fff1cf", ink, 1.5);
      oval(4, -28, 4, 4, "#fff1cf", ink, 1.5);
    } else if (artEra === 1) {
      poly([[-4,-7],[-4,-27],[0,-36],[5,-27],[5,-7]], "#e9f7ff", ink);
      line(0, -26, 0, -10, "#71a4bc", 2);
      line(-7, -7, 8, -7, gold, 3);
    } else if (artEra === 2 && !bat) {
      poly([[-10,-9],[-10,-25],[12,-25],[12,-9]], "#b7bacb", ink);
      oval(-4, -17, 4, 4, "#242132", ink);
      oval(6, -17, 4, 4, "#242132", ink);
      oval(-4, -17, 1.7, 1.7, cyan);
      oval(6, -17, 1.7, 1.7, pink);
      rect(-5, -28, 10, 2, gold);
    } else if (artEra === 2) {
      oval(0, -20, 4, 13, "#e8a468", ink, 2);
      line(-3, -10, 3, -13, "#fcefce", 2);
    } else if (artEra === 3) {
      poly([[-4,-13],[-8,-20],[-8,-28],[-3,-29],[-3,-23],[3,-23],[3,-29],[8,-30],[8,-20],[4,-14]], "#8cf8ff", ink);
    } else {
      glow(0, -26, 16, "#ffe588bb");
      poly([[0,-35],[7,-26],[0,-17],[-7,-26]], "#ffd772", ink);
      line(0, -32, 0, -23, "#fff5fa", 2);
    }
    ctx.restore();
  }

  function crewTrail(color, step) {
    if (artEra === 3) {
      const flame = 8 + Math.abs(step) * 8;
      poly([[-15,-17],[-9,-14],[-18,2 + flame],[-21,4]], "#63f7ffb0", "#a9faff");
      poly([[-15,-13],[-12,-12],[-18,2 + flame * .6]], "#ffffe8");
      rect(-19, -23, 8, 14, ink);
      rect(-18, -21, 4, 9, cyan);
    }
    if (artEra === 4) {
      for (let j = 1; j <= 4; j++) {
        const x = -12 - j * 6;
        const y = -13 + j * 5 + step * 3;
        oval(x, y, 4 - j * .5, 2.5 - j * .32, j % 2 ? color : "#fff4b599");
      }
      oval(-27, -28 + step * 4, 6, 3.5, "#c9fffa", ink, 2);
      line(-36, -28 + step * 4, -18, -28 + step * 4, color, 2.5);
      oval(-26, -28 + step * 4, 1.8, 1.4, pink);
    }
  }

  function crewOutfit(unit, color, step) {
    if (tier === 1) {
      poly([[-17,-37],[-12,-45],[8,-47],[16,-38],[7,-33],[-9,-33]], "#c68047", ink);
      oval(0, -41, 5, 5, gold, ink, 1);
      line(12, -13, 24, -39, "#b17a54", 3);
      poly([[21,-35],[24,-50],[29,-40]], "#ffbe73", ink, 1.5);
      return;
    }
    if (tier === 2) {
      poly([[-12,-40],[-6,-52],[5,-54],[13,-47],[6,-40]], "#eb4158", ink, 1.5);
      oval(-12, -13, 10, 12, "#55677b", "#deb49b", 2);
      oval(-12, -13, 3, 3, gold);
      line(-4, -18, 5, -7, "#f4dfc9", 3);
      return;
    }
    if (tier === 4) {
      rect(-12, -55, 25, 14, "#50323d");
      line(-18, -41, 17, -41, "#df9b52", 4);
      oval(-7, -31, 6, 4, "#ffb956", ink);
      oval(7, -31, 6, 4, "#ffb956", ink);
      rect(10, -21, 21, 9, "#b8783a");
      line(13, -18, 33, -18, "#ffcd77", 3);
      return;
    }
    if (artEra === 0) {
      poly([[-15,-39], [14,-40], [14,-35], [-15,-34], [-21,-26], [-18,-40]], color, ink, 1.5);
      line(-10, -37, -4, -38, "#ffe7ba", 2);
      if (unit.type === -1 || unit.type === 0) {
        line(-15, -11, -23, -23, "#956048", 4);
        poly([[-24,-21],[-31,-27],[-27,-39],[-23,-32],[-19,-42],[-16,-28]], "#ff922d", ink);
        poly([[-25,-24],[-26,-31],[-22,-28],[-19,-34],[-18,-27]], "#fff196");
        rect(-33, -39 - step * 5, 2.5, 2.5, gold);
        rect(-17, -47 + step * 3, 2, 2, "#ff8671");
      }
    } else if (artEra === 1) {
      poly([[-12,-27], [-16,-37], [-11,-45], [4,-48], [15,-39], [16,-29], [7,-25], [2,-30]], "#b7d6ef", ink);
      line(-11, -40, -4, -44, "#f5faff", 3);
      line(-5, -30, 12, -34, ink, 3);
      line(-3, -29, 10, -32, cyan, 1);
      poly([[-5,-47], [1,-53], [-6,-57], [-15,-54], [-10,-61], [7,-56], [9,-47]], pink, ink, 1.5);
    } else if (artEra === 2) {
      poly([[-15,-37], [-16,-44], [-7,-50], [9,-49], [22,-42], [11,-37], [-2,-43], [-7,-40]], "#21132e", ink);
      line(-9, -45, 7, -46, color, 2.4);
      poly([[-15,-33], [16,-34], [13,-26], [5,-25], [1,-29], [-4,-25], [-12,-26]], "#797bba", ink, 2.5);
      line(-12, -30, -6, -32, "#d6fbff", 1.8);
      line(5, -29, 12, -32, "#ffe0f9", 1.8);
      line(-8, -16, -8, -8, "#f6dcff", 2);
      line(-4, -16, -4, -8, gold, 2);
    } else if (artEra === 3) {
      poly([[-14,-34],[-7,-38],[10,-38],[16,-33],[12,-25],[-9,-25]], "#146182", "#a6faff", 2);
      line(-11, -30, 11, -31, cyan, 3);
      line(-6, -34, 6, -35, "#ebffff", 1.4);
      oval(0, -13, 3, 3, "#ebffff", color, 1.5);
    } else {
      oval(0, -46, 19, 5, null, color, 2.5);
      poly([[-12,-36], [-16,-48], [-7,-44], [0,-54], [8,-44], [15,-49], [12,-37]], "#ffda66", ink, 1.8);
      line(-8, -39, 10, -39, "#fff8d1", 2);
      oval(0, -44, 2.3, 2.3, pink);
    }
  }

  function fusionWheel(x, y, accent, bounce) {
    line(x + 3, y - 15 - bounce, x, y - 3, gold, 4.5);
    oval(x, y, 8.6, 8.6, "#2e2047", ink, 2.7);
    oval(x, y, 4.4, 4.4, accent, "#fff4dc", 1.1);
  }

  function fusionSpeaker(x, y, color, size) {
    poly([[x-size,y-size], [x+size,y-size], [x+size,y+size], [x-size,y+size]], "#40264d", ink, 2.5);
    oval(x, y, size * .68, size * .68, color, "#fff0cf", 1.5);
    oval(x, y, size * .26, size * .26, ink);
  }

  function fusionCat(body, light, step, kaiju) {
    poly([[-16,-16],[-29,-6],[-37,-12],[-36,-25],[-31,-27],[-30,-15],[-18,-18]], light, ink);
    poly([[-20,-34],[14,-36],[23,-23],[21,3],[7,3],[4,-9],[-6,-9],[-10,4],[-24,4],[-24,-20]], body, ink, 3);
    poly([[-17,-25],[15,-26],[13,-13],[-11,-12]], "#3f285a", ink, 2);
    oval(2, -20, 7, 5, light, ink, 2);
    poly([[-19,-39],[-23,-60],[-9,-52],[7,-53],[21,-63],[19,-43],[23,-36],
      [12,-27],[-10,-28],[-22,-34]], "#292449", ink, 3);
    poly([[-15,-44],[-5,-41],[12,-45],[12,-39],[2,-35],[-11,-36]], light, "#fbf7ff", 1.5);
    line(-9, -32, 10, -32, body, 2.2);
    if (kaiju) {
      fusionSpeaker(-26, -34 + step, light, 10);
      fusionSpeaker(23, -39 - step, body, 12);
      poly([[14,-11],[27,-22],[38,-21],[38,-13],[24,-8]], "#5c3674", ink, 2);
      line(31, -18, 43, -18, light, 3.5);
    }
  }

  function fusionGear(gear, x, y, color) {
    if (gear === "torch") {
      poly([[x-10,y+5],[x-16,y-1],[x-12,y-13],[x-8,y-5],[x-3,y-16],[x+1,y-3],[x-4,y+5]], color, ink);
      line(x - 8, y + 3, x + 2, y + 16, "#ffefba", 3);
    } else if (gear === "hydraulics") {
      fusionWheel(x, y + 8, color, 0);
    } else if (gear === "pager") {
      poly([[x-8,y-9],[x+8,y-9],[x+8,y+7],[x-8,y+7]], "#3f325f", ink);
      rect(x - 5, y - 5, 10, 5, color);
      line(x + 5, y - 10, x + 9, y - 17, color, 2.5);
    } else if (gear === "claws") {
      for (let i = -1; i <= 1; i++) {
        poly([[x+i*5-3,y+5],[x+i*5-2,y-3],[x+i*5+4,y-11],[x+i*5+2,y+5]], color, ink);
      }
    } else if (gear === "shield") {
      poly([[x-10,y-9],[x+10,y-9],[x+9,y+5],[x,y+11],[x-9,y+5]], color, ink);
      line(x - 6, y - 4, x + 6, y - 4, "#fff4e6", 3);
    } else if (gear === "speaker") {
      fusionSpeaker(x, y, color, 9);
    } else {
      oval(x, y - 5, 13, 4, null, color, 2);
      poly([[x-11,y-2],[x,y-12],[x+13,y-2],[x,y+5]], color, ink);
      oval(x + 2, y - 3, 4, 2, "#fff6d4");
    }
  }

  function fusedArt(unit, i) {
    const { recipe } = unit;
    const [body, light] = recipe.parts.map(part => part.color);
    const scale = fusionStyles[recipe.kind].scale * 1.25;
    const phase = motion.matches ? .5 : (1 + Math.sin(now / 150 + i * 1.9)) * .5;
    const hover = ["fleet", "nyan", "slushie"].includes(recipe.kind);
    const bounce = phase * (hover ? 12 : 4);
    glow(unit.x, unit.y, 43 * scale, body + "62");
    oval(unit.x, unit.y + 4, 34 * scale, 7, "#150b26bc", light, 2);
    oval(unit.x, unit.y + 3, (20 + phase * 9) * scale, 4.5, null, body, 2);
    ctx.save();
    ctx.translate(unit.x, unit.y - bounce - (unit.swing || 0) * 5);
    ctx.scale(scale, scale);
    ctx.rotate((phase - .5) * (recipe.kind === "slushie" ? .16 : .055));
    if (recipe.kind === "slushie" || recipe.kind === "bus") {
      const bus = recipe.kind === "bus";
      fusionWheel(-23, 0, light, bounce);
      fusionWheel(22, 0, light, bounce);
      const roof = bus ? -45 : -22;
      poly([[-35,-11],[-36,roof+6],[-27,roof],[20,roof],[31,roof+11],[36,-15],
        [32,-7],[-31,-7]], body, ink, 3);
      poly([[-27,roof+5],[19,roof+5],[27,roof+13],[-28,roof+13]], "#292348", ink, 1.7);
      line(-24, roof + 7, 15, roof + 7, light, 2);
      line(-31, -11, 31, -11, "#fff3b2", 2.4);
      if (bus) {
        for (const x of [-22, -10, 2, 14]) line(x, -38, x + 5, -35, light, 2);
        oval(0, -51, 8, 7, "#fff3c9", ink, 2);
        line(-5, -53, 4, -49, light, 2);
        fusionSpeaker(-24, -50, light, 7);
        fusionSpeaker(22, -49, body, 7);
      } else {
        poly([[-14,-25],[-19,-53],[7,-53],[4,-24]], "#f3e9df", ink, 2.6);
        poly([[-15,-48],[3,-47],[1,-28],[-12,-28]], light, ink);
        oval(-6, -52, 16, 4, body, ink, 2);
        line(-4, -55, 1, -64, light, 3);
        line(1, -64, 12, -64, light, 3);
        rect(14, -40, 18, 7, "#503263");
        line(24, -37, 38, -37, body, 3.5);
      }
    } else if (recipe.kind === "nyan" || recipe.kind === "kaiju") {
      const kaiju = recipe.kind === "kaiju";
      fusionCat(body, light, phase * 3, kaiju);
      if (!kaiju) {
        for (let j = 0; j < 4; j++) line(-41 - j * 2, -10 + j * 4, -20, -10 + j * 4, [pink, gold, "#8bff9f", cyan][j], 3);
        fusionGear("pager", 27, -23, light);
        fusionGear("pager", -25, -38, body);
      }
    } else if (recipe.kind === "fleet") {
      oval(0, -22, 43, 12, null, "#ae90fb", 2);
      poly([[-39,-15],[-22,-39],[10,-41],[40,-15],[25,-8],[-25,-8]], "#512b77", ink, 3);
      poly([[-30,-17],[-16,-32],[6,-32],[31,-17],[4,-20],[-10,-16]], light, "#fff4c4", 1.8);
      poly([[-14,-34],[-13,-46],[0,-41],[8,-55],[15,-39],[27,-42],[20,-28]], body, ink, 2.4);
      oval(13, -39, 3, 3, pink);
      line(-28, -13, 29, -13, body, 2.5);
      for (const x of [-37, 36]) fusionGear("orbiter", x, -35 + phase * 7, x < 0 ? body : light);
      for (let j = -2; j <= 2; j++) line(j * 8, -7, j * 10, 3 + phase * 5, [pink, "#ffb878", gold, cyan, "#9afb97"][j + 2], 2);
    } else {
      const cat = recipe.parts.some(part => part.gear === "claws");
      if (cat) fusionCat(body, light, phase, false);
      else {
        poly([[-27,-10],[-20,-34],[-12,-44],[11,-44],[25,-28],[27,-12],[11,3],[-17,3]], body, ink, 3);
        poly([[-16,-36],[12,-38],[19,-25],[-16,-24]], "#322352", ink, 2);
        line(-11, -30, 13, -31, light, 3);
        poly([[-20,-5],[-11,-14],[14,-15],[25,-7],[13,6],[-14,6]], light, ink, 2);
      }
      fusionGear(recipe.parts[0].gear, -24, -20, body);
      fusionGear(recipe.parts[1].gear, 25, -25, light);
    }
    if (unit.swing > .25) {
      starburst(34, -27, 11, 6, light);
      starburst(39, -25, 7, 5, "#fff9e8");
    }
    ctx.restore();
  }

  function unitArt(unit, rival, i) {
    if (unit.recipe) {
      fusedArt(unit, i);
      return;
    }
    const archetype = RIVAL_ARCHETYPES[unit.role];
    const color = archetype ? archetype.color : unit.type < 0 ? "#39dbc4" : palette[(i + 1) % palette.length];
    const vehicle = unit.type === 1 || unit.type >= 5;
    const cat = unit.type === 3;
    const step = motion.matches || !unit.running ? 0 : Math.sin(now * streetPace / 91 + i * 1.7);
    const hit = unit.hit || 0;
    const swing = unit.swing || 0;
    const cheer = (unit.cheer || 0) > 0;
    const leap = cheer && !motion.matches ? 18 * Math.abs(Math.sin(now / 145 + i)) : 0;
    const bounce = Math.abs(step) * (vehicle && artEra >= 3 ? 10 : 9);
    const air = unit.spin || motion.matches ? 0 : unit.lift || 0;
    const tumble = air && unit.stagger > 0 ? Math.min(2.2, air * .047) : 0;
    const direction = rival ? -1 : 1;
    const scale = (vehicle ? 1.25 : 1.52) * (archetype?.scale ?? 1) * (unit.boss ? 1.12 + unit.boss.rank * .12 : 1);
    if (!unit.spin) oval(unit.x, unit.y + 3, vehicle ? 30 : 19, 5, "#080715a8");
    ctx.save();
    ctx.translate(unit.x + direction * (swing * 8 - hit * 14), unit.y - bounce - leap - air);
    ctx.scale(direction * scale, scale);
    ctx.rotate(unit.spin || (swing - hit) * .33 + step * .04 + tumble);
    const skin = cat ? "#e0b4f7" : ["#ffce9f", "#de956d", "#af654a"][Math.abs(unit.type + (rival ? 1 : 2)) % 3];
    if (!rival) crewTrail(color, step);
    if (artEra === 4) {
      glow(0, -22, 34, color + "ac");
      oval(0, -51, 13, 3, null, gold, 2);
    }
    poly([[-10,-20],[7,-19],[12,-7],[6,0],[-9,0],[-13,-8]], color, ink);
    if (artEra === 1) {
      const hem = rival ? -18 : -25 - step * 7;
      poly([[-7,-20],[-16,-15],[hem,0],[-5,-1]], rival ? color : pink, gold);
    }
    line(-6, -2, -9 + step * 4, 4 + step * 2, ink, 6);
    line(5, -2, 7 - step * 4, 4 - step * 2, ink, 6);
    line(-8, 4 + step * 2, -4 + step * 4, 4 + step * 2, "#eee3f2", 3);
    line(5, 4 - step * 2, 10 - step * 4, 4 - step * 2, "#eee3f2", 3);
    const handY = cheer ? -31 : -11 + step * 3;
    line(-8, -16, -15 - step * 3, handY, ink, 6);
    oval(-15 - step * 3, handY, 3.5, 3.5, skin, ink);
    if (vehicle) {
      poly([[-25,-3],[-16,-10],[6,-12],[17,-8],[25,-4],[25,4],[-25,4]], color, ink);
      line(-19, -2, 18, -2, artEra > 1 ? cyan : gold, 2);
      if (artEra < 2) {
        oval(-16, 5, 6, 6, "#574257", ink, 2);
        oval(15, 5, 6, 6, "#574257", ink, 2);
        if (!rival && artEra === 1) line(-15, 5, 15, 5, gold, 2);
      } else if (!rival && artEra === 2) {
        fusionWheel(-16, 4 - step * 3, cyan, 0);
        fusionWheel(15, 4 + step * 3, pink, 0);
        line(-22, 4, 21, 4, gold, 2);
      } else if (!rival) {
        oval(0, 6, 26, 3, null, artEra === 3 ? cyan : gold, 2);
      }
    }
    face(skin, rival, hit || unit.spin, swing || (!rival && unit.running ? .5 : 0), cheer && !hit, step);
    if (cat) poly([[-13,-33],[-13,-45],[-5,-39],[6,-39],[13,-45],[13,-34]], color, ink);
    else if (artEra === 1) poly([[-15,-32],[-14,-41],[-6,-46],[7,-46],[15,-40],[14,-33],[7,-37],[-5,-37]], "#c2d4eb", ink);
    else if (artEra === 2) poly([[-15,-33],[-15,-41],[-7,-46],[8,-44],[16,-39],[20,-37],[7,-37],[-5,-40]], color, ink);
    else poly([[-15,-32],[-14,-40],[-7,-46],[4,-45],[14,-40],[10,-36],[1,-40],[-7,-34]], "#44243e", ink);
    if (artEra === 0) line(-12, -37, 12, -38, color, 3);
    if (artEra >= 3) oval(0, -30, 17, 16, "#75edff22", "#c5f9ff", 1.8);
    const armX = cheer ? 16 : 11 + swing * 6;
    const armY = cheer ? -27 : -12 + swing * 3 - step * 3;
    line(6, -17, armX, armY, ink, 6);
    if (unit.role === "tank") {
      poly([[8,-29],[28,-26],[30,-9],[20,1],[9,-6]], artEra === 0 ? "#e4c69f" : "#534e7c", ink, 2.5);
      line(13, -23, 24, -19, color, 4);
      line(13, -12, 25, -9, color, 2);
    } else if (unit.role === "bomber") {
      rect(armX - 4, armY - 7, 23, 12, ink);
      rect(armX - 2, armY - 5, 19, 8, color);
      if (artEra === 0) oval(armX + 6, armY - 1, 6, 6, "#b48c88", ink, 2);
      else if (artEra === 1) line(armX - 2, armY + 4, armX + 16, armY - 7, "#efdba3", 3);
      else line(armX, armY - 3, armX + 16, armY - 3, artEra === 2 ? "#ffe2c1" : "#b3fdff", 2);
      glow(armX + 19, armY - 1, 10, "#ff456c");
    } else {
      weapon(armX, armY, cheer ? .12 : .56 + step * .14 + (swing ? Math.cos(swing * Math.PI) * 1.7 : 0), swing, color, unit.role === "champion" || unit.type === 4);
    }

    if (unit.role === "champion") {
      poly([[-13,-40],[-15,-54],[-6,-49],[0,-59],[6,-49],[15,-54],[13,-40]], gold, ink);
      oval(0, -46, 3, 3, "#ff3e75", ink);
    }
    oval(armX, armY, 4, 3.4, skin, ink, 1.5);
    if (!rival) crewOutfit(unit, color, step);
    ctx.restore();
    if (unit.maxHp && !unit.spin) {
      const champion = unit.role === "champion";
      const bar = champion ? 80 : 31;
      const height = unit.boss ? 165 + unit.boss.rank * 15 : champion ? 151 : unit.role === "tank" ? 111 : 88;
      const y = unit.y - height - air;
      if (rivalPressure === 0 && unit.weaponClock <= tuning.rivalWindupSec && unit.stagger <= 0 &&
          unit.x <= field + tuning.meleeRange) {
        starburst(unit.x, y - 17, 17, 8, "#fff8b5");
        starburst(unit.x, y - 17, 8, 4, "#ffffff");
      }
      rect(unit.x - bar / 2 - 2, y - 2, bar + 4, 10, ink);
      rect(unit.x - bar / 2, y, bar, 6, "#591531");
      rect(unit.x - bar / 2, y, bar * unit.hp / unit.maxHp, 6, "#ff315b");
      if (champion) label(unit.boss?.name || "♛ CHAMPION", unit.x, y - 10, 13, gold, 168);
    }
    if (unit.type < 0) label(model?.heirName?.toUpperCase() || (artEra === 0 ? "CAVEMAN" : "OVERLORD"), unit.x, unit.y + 13, 10, gold, 130);
  }

  function drawBubbles() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = "900 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let previous;
    bubbles.forEach(bubble => {
      const anchor = (bubble.unit?.x ?? bubble.x) - camera;
      if (anchor < -30 || anchor > viewWidth + 30) return;
      const w = Math.ceil(ctx.measureText(bubble.text).width) + 24;
      const x = clamp(anchor * zoom, 9 + w / 2, width - 12 - w / 2);
      let y = road + ((bubble.unit?.y ?? bubble.y) - 107) * zoom;
      if (previous && Math.abs(previous.x - x) < (previous.w + w) / 2 + 10 && Math.abs(previous.y - y) < 44) y = previous.y - 43;
      previous = { x, y, w };
      const tail = clamp(anchor * zoom, x - w / 2 + 16, x + w / 2 - 16);
      ctx.globalAlpha = Math.min(1, bubble.life * 5);
      ctx.beginPath();
      ctx.roundRect(x - w / 2 + 3, y - 13 + 3, w, 26, 8);
      ctx.fillStyle = ink;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 13, w, 26, 8);
      ctx.fillStyle = bubble.rival ? "#ffe4ea" : "#fff7d8";
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      poly([[tail - 6, y + 12], [tail + 5, y + 12], [tail - 3, y + 24]], ctx.fillStyle, ink);
      line(tail - 4, y + 12, tail + 3, y + 12, bubble.rival ? "#ffe4ea" : "#fff7d8", 3);
      ctx.fillStyle = ink;
      ctx.fillText(bubble.text, x, y);
    });
    ctx.globalAlpha = 1;
  }

  function drawMarkers() {
    if (shockwave) {
      const life = shockwave.time / tuning.jabShockwaveSec;
      const radius = 15 + 64 * (1 - life);
      ctx.globalAlpha = life;
      oval(shockwave.x, shockwave.y, radius, radius * .47, null, gold, 4);
      oval(shockwave.x, shockwave.y, radius * .72, radius * .35, null, "#fff5dd", 2);
      ctx.globalAlpha = 1;
    }
    if (guard > 0) {
      oval(field - 32, 34, 86, 57, "#67f9ff23", "#86fbff", 3);
      oval(field - 32, 34, 77, 50, null, "#e2fffa98", 1.5);
    }
    if (sweep) {
      const travel = 1 - sweep.time / (sweep.hyper ? tuning.hyperSweepSec : tuning.assistSweepSec);
      const x = field - 135 + 385 * travel;
      ctx.save();
      ctx.globalAlpha = Math.min(1, sweep.time * 3);
      if (sweep.hyper) {
        const far = camera + viewWidth + 35;
        ["#fa64c9", "#82f9fb", "#ffd764"].forEach((color, i) => {
          line(camera - 35, 98 + i * 15, far, -72 - i * 8, color, 31 - i * 7);
          line(camera - 35, 98 + i * 15, far, -72 - i * 8, "#fff7d7", 3);
        });
      }
      line(x - 125, 55, x + 100, 5, sweep.color, sweep.hyper ? 35 : 20);
      line(x - 125, 55, x + 100, 5, "#fff5dc", 5);
      starburst(x + 48, 16, sweep.hyper ? 85 : 55, 9, sweep.color);
      starburst(x + 48, 16, 21, 6, "#fff8d8");
      const sticker = assistArt.get(assistStickers[artEra]);
      if (!sweep.hyper && sticker) {
        const h = 76 * Math.min(1, sticker.naturalHeight / sticker.naturalWidth);
        ctx.drawImage(sticker, x - 18, 15 - h / 2, 76, h);
      }
      ctx.restore();
    }
    drops.forEach(({ x, y, age }) => {
      const lift = motion.matches ? 0 : Math.sin(age * 6) * 4;
      glow(x, y, 28, "#daff7868");
      poly([[x-15,y-11+lift],[x-9,y-17+lift],[x+15,y-17+lift],[x+15,y+6+lift],[x-15,y+6+lift]], "#513453", gold);
      label("$", x, y - 5 + lift, 15, gold);
    });
  }

  function turfSticker(venue, index) {
    const marks = [["OWNED", "#caff63"], ["DRIP", "#ff87bf"], ["★", "#72f9ff"]];
    const [mark, color] = marks[index % marks.length];
    ctx.save();
    ctx.translate(venue.x + 13, -venue.h + 48);
    ctx.rotate(index % 2 ? .19 : -.19);
    const edge = [[-47,-11],[-32,-11],[-27,-21],[-10,-15],[5,-20],[14,-13],[40,-17],[38,-6],
      [49,0],[39,7],[43,14],[22,12],[10,19],[-1,13],[-22,16],[-29,10],[-45,13],[-40,2]];
    ctx.lineJoin = "round";
    ctx.save();
    ctx.translate(3, 4);
    poly(edge, ink, ink, 8);
    ctx.restore();
    poly(edge, color, "#fff9ef", 7);
    poly(edge, color, ink, 2);
    for (let i = 0; i < 9; i++) oval(-34 + i * 8, i % 2 ? 8 : 10, .85, .85, "#26153785");
    label(mark, 0, -1, mark === "★" ? 24 : 17, ink);
    ctx.restore();
  }

  function impactSticker(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-.11);
    starburst(-p.size * 1.4, 0, p.size * .93, 8, p.color);
    starburst(p.size * 1.85, -p.size * .42, p.size * .5, 6, "#ff91b8");
    ctx.font = "italic 1000 " + p.size + "px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 11;
    ctx.strokeText(p.message, 3, 4);
    ctx.lineWidth = 9;
    ctx.strokeStyle = "#fff9ec";
    ctx.strokeText(p.message, 0, 0);
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.strokeText(p.message, 0, 0);
    ctx.fillStyle = p.color;
    ctx.fillText(p.message, 0, 0);
    ctx.restore();
  }

  function render(progress, bossReady, time, bossRatio, hqHp, maxHp) {
    now = motion.matches ? 0 : Math.max(0, time - frozenAnimationMs);
    resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    skyline();
    ctx.translate(-camera * zoom, road);
    ctx.scale(zoom, zoom);
    avenue();
    const district = DISTRICTS[tier];
    const hqHeight = 107 + 23 * artEra;
    building(anchors[0], 194, hqHeight, district.hq, pink, 1, true);
    emblem(anchors[0], -hqHeight + 23, TIERS[tier].overlord || "player_overlord", pink, 23);
    const hq = anchors[0];
    const healthY = -hqHeight - 44;
    rect(hq - 59, healthY - 21, 118, 33, "#160c21f0");
    rect(hq - 55, healthY + 1, 110, 8, "#ab2555");
    rect(hq - 55, healthY + 1, 110 * hqHp / maxHp, 8, "#4bf3ac");
    label("HQ " + Math.ceil(hqHp) + "/" + maxHp, hq, healthY - 9, 14, hqHp > 28 ? "#e0ffef" : "#ff9fba");
    venues.forEach((venue, i) => {
      if (venue.x < camera - 150 || venue.x > camera + viewWidth + 150) return;
      const { boss } = venue;
      const ready = bossReady && encounter.index === i;
      const value = ready ? bossRatio : progress[i];
      building(venue.x, venue.w, venue.h, venue.name,
        boss ? gold : value >= 1 ? pink : palette[i % palette.length], value, !!boss, ready);
      if (boss?.art) emblem(venue.x, -venue.h + 29, boss.art, gold, 22);
      if (progress[i] >= 1) turfSticker(venue, i);
    });
    const gate = bossReady && venues[encounter.index]?.boss;
    if (gate) {
      const x = venues[encounter.index].x - 12;
      unitArt({ x, y: 67, type: 0, role: "champion", boss: gate, hp: bossRatio, maxHp: 1, stagger: 1 }, true, 0);
    }
    const defenders = rivals;
    [...squad.map(unit => [unit, false]), ...defenders.map(unit => [unit, true])]
      .sort(([a], [b]) => a.y - b.y).forEach(([unit, rival], i) => unitArt(unit, rival, i));
    drawMarkers();
    for (const p of particles) {
      ctx.globalAlpha = Math.min(1, p.life / p.full * 2);
      if (p.unit) unitArt({ ...p.unit, x: p.x, y: p.y, spin: (1 - p.life / p.full) * -5 }, true, 0);
      else if (p.impact) {
        const size = 11 + 13 * (1 - p.life / p.full);
        starburst(p.x, p.y, size, 8, gold);
        starburst(p.x, p.y, size * .58, 6, "#fffdf5");
      } else if (p.bill) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(motion.matches ? 0 : p.life * 7 + p.vx);
        poly([[-7,-4],[7,-4],[7,4],[-7,4]], "#aafa97", ink);
        oval(0, 0, 2.2, 2.7, "#28623d");
        ctx.restore();
      }
      else if (p.sticker) impactSticker(p);
      else if (p.message) label(p.message, p.x, p.y, p.size, p.color);
      else if (p.ring) {
        const extent = Math.max(.05, 1 - p.life / p.full);
        oval(p.x, p.y, p.ring * extent, p.ring * extent * .26, null, p.colors[0], 5);
        oval(p.x, p.y - 7, p.ring * extent * .83, p.ring * extent * .24, null, p.colors[1], 3);
      } else if (p.from) {
        if (p.colors) {
          const colors = p.spectrum ? [pink, gold, "#85ff9a", cyan, "#d690ff"] : p.colors;
          for (const [i, color] of colors.entries()) {
            const offset = (i - (colors.length - 1) / 2) * 5;
            line(p.from.x, p.from.y + offset * .5, p.x, p.y + offset, color, 5);
          }
          line(p.from.x, p.from.y, p.x, p.y, "#fff8f0", 2);
        } else {
          line(p.from.x, p.from.y, p.x, p.y, tier >= 3 ? "#f369e390" : "#5cf7ff90", 8);
          line(p.from.x, p.from.y, p.x, p.y, "#f9f6ff", 2);
        }
      } else rect(p.x, p.y, p.size, p.size, p.color);
    }
    ctx.globalAlpha = 1;
    drawBubbles();
  }

  window.NEON_WORLD = {
    init, reset, setSquad, update, render, aim, popup, claim, crate, venues, garrisonPower,
    hqImpact(amount) {
      pan = 0;
      burst(hqLine, 28, "#ff527d", 25);
      popup(hqLine, -46, "−" + amount + " HQ HP", "#ff8da7", 22);
    },
    command, hyper, preview: plan,
    get cooldown() { return cooldown; },
    get jabCooldown() { return jabCooldown; },
    get actionDensity() { return { ...densityReading(telemetry), lastWave: lastWave && { ...lastWave } }; },
    get combo() { return comboTime > 0 ? combo : 0; },
    encounter(stakes) {
      const current = phase();
      const end = current === "build" ? buildUpSec : current === "peak" ? peakEnd : encounter.reliefAt + reliefSec;
      const wave = encounter.index === STAGE_COUNT || model?.bossGate ? null : current === "build" ? plan(encounter.index, stakes) : encounter;
      return { phase: current, index: encounter.index, remaining: Math.max(0, end - encounter.elapsed),
        lineup: wave?.lineup || [], budget: wave?.budget || 0, stakes: wave?.stakes ?? stakes,
        arrived: encounter.launched, live: rivals.length, nextIn: Math.max(0, nextArrival() - encounter.elapsed) };
    },
    pan(amount) { pan = clamp(pan + amount, -length, length); },
    point(clientX, clientY) {
      const bounds = canvas.getBoundingClientRect();
      return { x: (clientX - bounds.left) / zoom + camera, y: (clientY - bounds.top - road) / zoom };
    },
    screen(x, y) {
      const bounds = canvas.getBoundingClientRect();
      return { x: bounds.left + (x - camera) * zoom, y: bounds.top + road + y * zoom };
    },
  };
})();
