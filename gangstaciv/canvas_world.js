(() => {
  "use strict";

  const { TIERS, DISTRICTS, CREW, STREET_LINES, LANDMARK_DURABILITY, RIVAL_ARCHETYPES, ENCOUNTER, TEAM } = window.NEON_DATA;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const pink = "#ff319e", cyan = "#62f3ff", gold = "#ffd772", ink = "#0c081b";
  const palette = ["#eb56a3", "#5ecdf8", "#ab90ff", "#ffd676", "#81ffc1"];
  const interval = 310;
  const streetPace = .6;
  const anchors = Array.from({ length: 7 }, (_, i) => 145 + i * interval);
  const length = anchors.at(-1) + 145;
  const venues = [];
  const portraits = new Map();
  const backdrops = new Map();
  const assistArt = new Map();
  const assistStickers = ["sticker_lowrider", "tag_chrome", "tag_bass", "tag_void", "sticker_crown_skull"];
  const garrisonPowers = [23, 36, 54, 76, 99];
  const eraPressure = [1, 2.8, 8, 23, 68];
  const captureScale = 1.0;
  const peakEnd = ENCOUNTER.build + ENCOUNTER.peak;
  const cycleEnd = peakEnd + ENCOUNTER.relief;
  const arrivalOffset = (slot, count) => {
    if (slot === 0 || count < 2) return 0;
    const offset = slot * 11.5 / (count - 1);
    return slot === 1 && count >= 4 ? Math.min(offset, 2.9) : offset;
  };
  const nextArrival = () => Math.max(ENCOUNTER.build + arrivalOffset(encounter.launched, encounter.lineup.length),
    encounter.lastArrival + ENCOUNTER.spacing);
  const phase = () => encounter.elapsed < ENCOUNTER.build ? "build" : encounter.elapsed < peakEnd ? "peak" : "relief";
  const hqLine = anchors[0] + 42;
  const stars = Array.from({ length: 105 }, (_, i) => [(i * 113 + 17) % 997, (i * 71 + 11) % 491]);
  let canvas, ctx, width, height, dpr, zoom, camera, pan, tier, now = 0, road, shift, border, viewWidth;
  let initialCamera;
  let bubbles, chatterClock, lineIndex;
  let field, encounter, recentPayouts, squad, rivals, drops, particles, model;
  let cooldown, guard, combo, comboTime, sweep, echo, clashClock, captureBoost;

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
    return first === -1 ? 5 : first;
  }

  function garrisonPower(index, pressure = 1) {
    return Math.round((garrisonPowers[index] || 0) * eraPressure[tier] * pressure);
  }

  function reset(index, progress = []) {
    tier = index;
    camera = pan = 0;
    shift = tier ? 1.4 : 0;
    startEncounter(firstRival(progress));
    field = border = anchors[encounter.index + 1] - 136;
    recentPayouts = [];
    cooldown = guard = combo = comboTime = captureBoost = 0;
    sweep = echo = null;
    squad = [];
    rivals = [];
    drops = [];
    particles = [];
    bubbles = [];
    chatterClock = 0;
    lineIndex = 0;
    venues.splice(0, venues.length, ...anchors.slice(1).map((x, i) => ({
      x, index: i, name: TIERS[tier].venues[i], w: i === 5 ? 186 : 176,
      h: (i === 5 ? 146 : 92 + (i * 31) % 68) + tier * 8,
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
    zoom = clamp(Math.min(width / 412, height / 450), .52, 1.5) * [1, .91, .82, .74, .66][tier];
    zoom *= 1 + (motion.matches ? 0 : shift * .15);
    const tutorialView = tier === 0 && encounter.index === 0;
    if (width < 540 && tutorialView) zoom *= .8;
    viewWidth = width / zoom;
    road = height * (width < 540 ? .65 : .67);
    if (initialCamera) {
      const point = venues[encounter.index].x;
      camera = clamp(point - viewWidth * (tutorialView ? .91 : .72), 0, Math.max(0, length - viewWidth));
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
    bubbles.push({ unit, x, y, rival, text: unit?.role ? RIVAL_ARCHETYPES[unit.role].lines[tier] : lines[lineIndex++ % lines.length], life: 3.5 });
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
    for (let i = 0; i < 9; i++) {
      particles.push({ x: (leader?.x ?? x) + i * 7 - 28, y: 6 + i * 3,
        vx: (i - 4) * 23, vy: -105 - i % 3 * 23, life: 1.4, full: 1.4, bill: true });
    }
  }

  function aim(x, y, events) {
    const found = drops.find(drop => Math.abs(drop.x - x) < 26 && Math.abs(drop.y - y) < 30);
    if (found) takeDrop(found, events);
    else if (encounter.index === 5 && Math.abs(venues[5].x - x) < 105 && y < 100) events.boss();
  }

  function startEncounter(index) {
    encounter = { index, elapsed: 0, lineup: [], launched: 0, lastArrival: -Infinity, echoUsed: false };
    rivals = [];
    clashClock = .36;
  }

  function plan(index, stakes) {
    const budget = ENCOUNTER.budgets[index] * (1 + stakes * .2);
    const lineup = ENCOUNTER.lineups[index].slice();
    let spare = Math.floor(budget + 1e-8) - ENCOUNTER.budgets[index];
    while (spare > 0) {
      const role = spare >= 2 ? (lineup.length % 2 ? "bomber" : "tank") : "brawler";
      lineup.push(role);
      spare -= ENCOUNTER.costs[role];
    }
    return { lineup, budget, stakes };
  }

  function spawnRival(role, slot) {
    const { x } = venues[encounter.index];
    const hp = RIVAL_ARCHETYPES[role].hp * (1 + encounter.index * .045) * encounter.budget / Math.floor(encounter.budget + 1e-8);
    const unit = { role, x, y: 53 + slot * 21 % 65, type: 0, hit: 0, hp, maxHp: hp, weaponClock: 2.4, stagger: 0 };
    rivals.push(unit);
    burst(x, 36, palette[encounter.index], 14);
    if (chatterClock <= 0) speak(unit, x, unit.y, true);
  }

  function knockOut(unit, events) {
    rivals.splice(rivals.indexOf(unit), 1);
    particles.push({ x: unit.x, y: unit.y, unit, vx: 106, vy: -96, life: .74, full: .74 });
    const offset = recentPayouts.length * 17;
    recentPayouts.push(.42);
    popup(unit.x + offset, unit.y - 46 - offset, "+$" + events.bounty(encounter.stakes), "#baff9b", 17);
  }

  function hit(unit, damage, events, launch = 0, sparks = gold, hits = 1) {
    unit.hp -= damage;
    unit.hit = 1;
    if (launch) {
      unit.x += launch;
      unit.lift = Math.min(75, launch * .75);
      unit.stagger = Math.max(unit.stagger, .55);
    }
    particles.push({ x: unit.x, y: unit.y - 32, vx: 0, vy: -12, life: .31, full: .31, impact: true });
    burst(unit.x, unit.y - 29, sparks, hits > 1 ? 12 : 5);
    combo = comboTime > 0 ? combo + hits : hits;
    comboTime = 3;
    if (unit.hp <= 0) knockOut(unit, events);
  }

  function assist(state, events, repeated = false) {
    sweep = { time: .65, hyper: false, color: ["#ff813b", "#ffdc75", "#62f3ff", "#de9aff", "#cfff52"][tier] };
    captureBoost += repeated ? .08 : .14 * state.rules.assist;
    const targets = [...rivals];
    for (const unit of targets) {
      const crowded = targets.some(other => other !== unit && Math.abs(other.x - unit.x) < 80);
      const damage = 3.35 * state.rules.assist * (tier === 1 && unit.role === "tank" ? 1.75 : 1) *
        (state.overdriveRemaining > 0 ? 2 : 1);
      hit(unit, damage, events, tier === 3 ? 96 : tier === 0 && crowded ? 68 : 48, sweep.color, 6);
    }
    if (tier === 3) {
      for (const unit of [...rivals]) {
        if (rivals.some(other => other !== unit && Math.abs(other.x - unit.x) < 85)) hit(unit, .85, events, 12, sweep.color, 3);
      }
    }
    if (tier === 4 && !repeated && !encounter.echoUsed && phase() === "peak") {
      encounter.echoUsed = true;
      echo = .46;
    }
    if (tier === 0) {
      for (const offset of [-35, 0, 35, 70]) burst(field + offset, 42 - offset * .2, sweep.color, 14);
    }
    popup(field + 21, 14, repeated ? "DOUBLE TAG!!" : tier === 0 ? "FIRE SCATTER!!" : "TAG TEAM!!", sweep.color, 23, true);
  }

  function command(action, state, events) {
    if (cooldown > 0 || encounter.index === 5) return false;
    cooldown = TEAM.recharge;
    if (action === "assist") assist(state, events);
    else {
      guard = TEAM.guardTime;
      popup(field, 12, tier === 2 ? "RADIO SHOCK!!" : "GUARD UP!!", cyan, 23, true);
      let previous = field;
      for (const unit of [...rivals].filter(unit => unit.x <= field + 210)) {
        if (tier === 2) {
          particles.push({ from: { x: previous, y: 24 }, x: unit.x, y: unit.y - 21, vx: 0, vy: 0, life: .36, full: .36 });
          previous = unit.x;
          hit(unit, 1.1, events, 44, cyan, 4);
          unit.stagger = Math.max(unit.stagger, 1.3);
        } else if (unit.role === "tank" || unit.role === "bomber") {
          unit.weaponClock = Math.max(unit.weaponClock, guard + .35);
          hit(unit, .75, events, 30, cyan, 2);
        }
      }
    }
    return true;
  }

  function hyper(events) {
    sweep = { time: .9, hyper: true, color: "#ff64e5" };
    if (encounter.index === 5) return;
    for (const unit of [...rivals]) hit(unit, 8, events, 76, sweep.color, 12);
    combo = Math.max(combo, 18);
    comboTime = 2.8;
  }

  function takeDrop(drop, events) {
    drops.splice(drops.indexOf(drop), 1);
    burst(drop.x, drop.y, gold);
    events.collect(drop);
  }

  function move(unit, target, speed, dt) {
    unit.x += clamp(target - unit.x, -speed * dt * streetPace, speed * dt * streetPace);
    unit.hit = Math.max(0, unit.hit - dt * 1.9);
    unit.swing = Math.max(0, (unit.swing || 0) - dt * 2.1);
    unit.cheer = Math.max(0, (unit.cheer || 0) - dt);
  }

  function squadTypes(counts) {
    const result = [ -1 ];
    CREW.forEach(({ id }, i) => {
      const count = counts[id];
      if (!count) return;
      for (let n = 0; n < Math.min(3, 1 + Math.floor(Math.log2(count))); n++) result.push(i);
    });
    return result;
  }

  function update(dt, state, events) {
    model = state;
    const { venueProgress: progress } = state;
    const activeIndex = firstRival(progress);
    if (activeIndex !== encounter.index && encounter.elapsed >= cycleEnd - 1e-6) {
      startEncounter(activeIndex);
      field = Math.max(hqLine, Math.min(field + 45, venues[activeIndex].x - 125));
      captureBoost = 0;
      echo = null;
    }
    const index = encounter.index;
    const point = venues[index].x;
    const front = point - 66 + 36 * (progress[index] || 0);
    const drive = state.overdriveRemaining > 0;
    const types = squadTypes(state.crewCounts);
    types.forEach((type, i) => {
      if (squad[i]?.type !== type) squad[i] = { type, x: field - i * 16, y: 39 + i * 19 % 78, hit: 0 };
    });
    squad.length = types.length;
    chatterClock -= dt;
    cooldown = Math.max(0, cooldown - dt);
    guard = Math.max(0, guard - dt);
    comboTime = Math.max(0, comboTime - dt);
    if (sweep && (sweep.time -= dt) <= 0) sweep = null;
    if (echo !== null && (echo -= dt) <= 0) {
      echo = null;
      if (phase() === "peak") assist(state, events, true);
    }

    if (index < 5) {
      const previous = phase();
      encounter.elapsed += dt;
      const current = phase();
      if (previous === "build" && current === "peak") Object.assign(encounter, plan(index, state.stakesLevel));
      field += clamp(front - field, -75 * dt, 100 * dt);
      if (current === "peak") {
        if (encounter.launched < encounter.lineup.length && rivals.length < ENCOUNTER.liveCap &&
            encounter.elapsed >= nextArrival()) {
          const slot = encounter.launched++;
          spawnRival(encounter.lineup[slot], slot);
          encounter.lastArrival = encounter.elapsed;
        }
        if (fight(dt, state, events, drive)) return;
      } else if (current === "relief") {
        if (previous === "peak") {
          if (rivals.length) {
            for (const unit of rivals) burst(unit.x, unit.y - 26, "#ffc75d", 12);
            popup(field + 32, 20, "RIVALS RETREAT!", gold, 21, true);
            rivals = [];
          } else if (encounter.launched === encounter.lineup.length) events.waveCleared(encounter.stakes);
          events.relief();
        }
        if (progress[index] < 1) {
          const rate = captureScale * (.252 + Math.min(.045, .009 * Math.log1p(state.crewPower)) +
            Math.min(.02, (state.rules.capture - 1) * .04)) / LANDMARK_DURABILITY[index];
          const surge = Math.min(captureBoost, dt * .16);
          captureBoost -= surge;
          const cap = encounter.elapsed < peakEnd + 3 ? .995 : 1;
          progress[index] = encounter.elapsed >= cycleEnd ? 1 : Math.min(cap, progress[index] + rate * dt * (drive ? 1.2 : 1) + surge);
          if (progress[index] === 1) events.claim(index, encounter.stakes);
        }
      }
    } else {
      field += clamp(front - field, -90 * dt, 90 * dt);
    }
    squad.forEach((unit, i) => move(unit, Math.max(anchors[0] - 23, field - i * 20), 165, dt));
    for (const drop of [...drops]) {
      drop.age += dt;
      if (drop.automatic && drop.age > 2.7) takeDrop(drop, events);
      else if (drop.age > 20) drops.splice(drops.indexOf(drop), 1);
    }
    updateParticles(dt);
    shift = Math.max(0, shift - dt);
    const target = Math.min(point - viewWidth * .68, field - viewWidth * .24);
    camera += (clamp(target + pan, 0, Math.max(0, length - viewWidth)) - camera) * Math.min(1, dt * 4);
    border += (field - border) * Math.min(1, dt * 7);
  }

  function fight(dt, state, events, drive) {
    const index = encounter.index;
    const pressure = garrisonPower(index, 1 + encounter.stakes * .2);
    const power = (14 + 32 * state.crewPower) * state.rules.capture * state.upgradePower;
    const ratio = Math.min(1, power / Math.max(1, pressure));
    rivals.sort((a, b) => a.x - b.x);
    for (const [i, unit] of [...rivals].entries()) {
      unit.stagger = Math.max(0, unit.stagger - dt);
      if (unit.stagger > 0) continue;
      const gap = unit.role === "bomber" ? 64 : 23 + i * 13;
      move(unit, field + gap, RIVAL_ARCHETYPES[unit.role].speed + tier * 6, dt);
      if (unit.x > field + 84) continue;
      unit.weaponClock -= dt;
      if (unit.weaponClock > 0) continue;
      unit.weaponClock = unit.role === "brawler" ? 3.8 : 4.4;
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
      if (events.hqHit(incoming * (guard > 0 ? TEAM.guardDamage : 1), "RIVAL HIT")) return true;
    }
    const target = rivals.find(unit => unit.x <= field + 90);
    if (!target) return false;
    clashClock -= dt;
    if (clashClock > 0) return false;
    clashClock = .39;
    squad[Math.floor(Math.random() * squad.length)].swing = 1;
    const armor = target.role === "tank" ? .75 : target.role === "champion" && !drive ? .5 : 1;
    const damage = 2.4 * (.35 + .65 * ratio) * armor * (drive ? 2 : 1);
    hit(target, damage, events);
    events.clash();
    return false;
  }

  function updateParticles(dt) {
    bubbles = bubbles.filter(bubble => (bubble.life -= dt) > 0);
    recentPayouts = recentPayouts.map(life => life - dt).filter(life => life > 0);
    particles = particles.filter(p => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!p.message && !p.from) p.vy += 140 * dt;
      return p.life > 0;
    });
  }

  function skyline() {
    const scale = DISTRICTS[tier].color;
    const art = backdrops.get("bg_era_" + (tier + 1));
    if (art) {
      const scaleToCover = Math.max(width * 1.14 / art.naturalWidth, height / art.naturalHeight);
      const w = art.naturalWidth * scaleToCover;
      const h = art.naturalHeight * scaleToCover;
      const travel = camera / Math.max(1, length - viewWidth);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(art, (width - w) / 2 + (width - w) * .38 * (travel * 2 - 1), (height - h) / 2, w, h);
      const tint = ctx.createLinearGradient(0, 0, 0, height);
      tint.addColorStop(0, "#11082470");
      tint.addColorStop(.46, scale + "2c");
      tint.addColorStop(1, "#19091ddd");
      rect(0, 0, width, height, tint);
      return;
    }
    const sky = ctx.createLinearGradient(0, 0, 0, road);
    sky.addColorStop(0, "#09091e");
    sky.addColorStop(.55, ["#211235", "#251039", "#151d44", "#0c1c34", "#28113d"][tier]);
    sky.addColorStop(1, ["#622353", "#751856", "#254176", "#26646a", "#6a285b"][tier]);
    rect(0, 0, width, height, sky);
    const lightX = width * .67 - camera * .029;
    glow(lightX, road * .68, width * .62, scale + "31");
    for (const [x, y] of stars) {
      const sx = ((x * width / 997 - camera * .08) % width + width) % width;
      const sy = 118 + y / 491 * (road * .63);
      rect(sx, sy, y % 7 === 0 ? 2 : 1, y % 7 === 0 ? 2 : 1, y % 3 ? "#dcd8ff89" : scale);
    }
    if (tier === 0) {
      stoneValley(lightX, scale);
    } else if (tier === 1) {
      medievalKingdom(lightX, scale);
    } else if (tier === 2) {
      const sunY = road * .58;
      oval(lightX, sunY, 52 + tier * 14, 52 + tier * 14, scale + "39");
      for (let i = 0; i < 9; i++) line(lightX - 48, sunY + i * 5, lightX + 48, sunY + i * 5, "#250d392c", 2);
      buildings(.065, road - 104, 37, "#2b264c", scale, false);
      buildings(.13, road - 58, 52, "#252449", scale, false);
      buildings(.32, road - 19, 84, "#21152f", scale, true);
      rail();
      storm(scale);
    } else if (tier === 3) {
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
    const offset = camera * .23;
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
      const offset = camera * speed;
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
    const offset = camera * speed;
    for (let i = Math.floor(offset / step); i < (offset + width + step) / step; i++) {
      const x = i * step - offset;
      const w = step * (.55 + ((i * 7) % 4) * .1);
      const h = (28 + (i * 83) % 145) * (tier === 2 ? 1.55 : 1) * (near ? 1.2 : .73);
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
    rect(left, -12, right - left, 420, tier === 0 ? "#291825" : "#16132c");
    rect(left, 0, right - left, 25, tier === 0 ? "#583535" : "#332741");
    rect(left, 25, right - left, 126, tier === 0 ? "#36212b" : "#21192f");
    rect(left, 154, right - left, 240, "#110f23");
    rect(left, 0, border - left > 0 ? Math.min(right - left, border - left) : 0, 395, "#fb298218");
    line(left, 23, right, 23, "#675074", 3);
    line(left, 148, right, 148, "#8b5489", 2);
    for (let x = Math.floor(left / 92) * 92; x < right; x += 92) {
      rect(x, 86, 41, 2, x < border ? "#d4458b" : "#56768d");
      poly([[x, 156], [x + 1, 156], [x - 30, 300], [x - 31, 300]], "#5d365f52");
      if (x % 184 === 0) rect(x + 16, 136, 16, 3, x < border ? pink : cyan);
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
    const d = 22 + tier * 4;
    glow(x, -18, w * .8, accent + "35");
    if (tier === 0) {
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
    } else if (tier === 1) {
      battlements(left + 12, top + 16, w - 24, h - 16, "#49354e", "#deb1ad");
      battlements(left, top + 4, 43, h - 4, "#685272", "#ffbf78");
      battlements(left + w - 43, top + 4, 43, h - 4, "#685272", "#ffbf78");
      poly([[x - 14, top + 7], [x + 14, top + 7], [x + 14, top + 49], [x, top + 59],
        [x - 14, top + 49]], accent + "9e", ink);
      label("♜", x, top + 31, 18, "#fff2ca");
      for (let row = 40; row < h - 12; row += 17) line(left, top + row, left + w, top + row, "#2e243a", 2);
    } else if (tier === 4 && !edge) {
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
    } else if (tier === 3) {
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
      if (tier === 2) {
        rect(x - 7, top - 39, 14, 32, "#57476e");
        line(x, top - 65, x, top - 35, accent, 2);
      }
      if (tier === 4 && edge) {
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
    if (tier >= 2) {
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
    line(0, 1, 0, -19, tier < 2 ? "#915947" : color, 3.5);
    if (tier === 0) {
      oval(0, -23, 5, 10, "#e5c59b", ink, 2);
      oval(-4, -28, 4, 4, "#fff1cf", ink, 1.5);
      oval(4, -28, 4, 4, "#fff1cf", ink, 1.5);
    } else if (tier === 1) {
      poly([[-4,-7],[-4,-27],[0,-36],[5,-27],[5,-7]], "#e9f7ff", ink);
      line(0, -26, 0, -10, "#71a4bc", 2);
      line(-7, -7, 8, -7, gold, 3);
    } else if (tier === 2 && !bat) {
      poly([[-10,-9],[-10,-25],[12,-25],[12,-9]], "#b7bacb", ink);
      oval(-4, -17, 4, 4, "#242132", ink);
      oval(6, -17, 4, 4, "#242132", ink);
      rect(-5, -28, 10, 2, gold);
    } else if (tier === 2) {
      oval(0, -20, 4, 13, "#e8a468", ink, 2);
      line(-3, -10, 3, -13, "#fcefce", 2);
    } else if (tier === 3) {
      poly([[-4,-13],[-8,-20],[-8,-28],[-3,-29],[-3,-23],[3,-23],[3,-29],[8,-30],[8,-20],[4,-14]], "#8cf8ff", ink);
    } else {
      glow(0, -26, 16, "#ffe588bb");
      poly([[0,-35],[7,-26],[0,-17],[-7,-26]], "#ffd772", ink);
      line(0, -32, 0, -23, "#fff5fa", 2);
    }
    ctx.restore();
  }

  function unitArt(unit, rival, i) {
    const archetype = RIVAL_ARCHETYPES[unit.role];
    const color = archetype ? archetype.color : unit.type < 0 ? "#39dbc4" : palette[(i + 1) % palette.length];
    const vehicle = unit.type === 1 || unit.type >= 5;
    const cat = unit.type === 3;
    const step = motion.matches ? 0 : Math.sin(now / 133 + i * 1.7);
    const hit = unit.hit || 0;
    const swing = unit.swing || 0;
    const cheer = (unit.cheer || 0) > 0;
    const leap = cheer && !motion.matches ? 18 * Math.abs(Math.sin(now / 145 + i)) : 0;
    const bounce = motion.matches ? 0 : Math.abs(step) * (vehicle && tier >= 3 ? 7 : 4);
    const direction = rival ? -1 : 1;
    const scale = (vehicle ? 1.25 : 1.52) * (archetype?.scale ?? 1);
    if (!unit.spin) oval(unit.x, unit.y + 3, vehicle ? 30 : 19, 5, "#080715a8");
    ctx.save();
    ctx.translate(unit.x + direction * (swing * 8 - hit * 14), unit.y - bounce - leap - Math.sin(hit * Math.PI) * (unit.lift || 15));
    ctx.scale(direction * scale, scale);
    ctx.rotate(unit.spin || (swing - hit) * .33 + step * .04);
    const skin = cat ? "#e0b4f7" : ["#ffce9f", "#de956d", "#af654a"][Math.abs(unit.type + (rival ? 1 : 2)) % 3];
    if (tier === 4) {
      glow(0, -22, 34, color + "ac");
      oval(0, -51, 13, 3, null, gold, 2);
    }
    poly([[-10,-20],[7,-19],[12,-7],[6,0],[-9,0],[-13,-8]], color, ink);
    if (tier === 1) poly([[-7,-20],[-16,-15],[-18,0],[-5,-1]], color, gold);
    line(-6, -2, -9 + step * 4, 4 + step * 2, ink, 6);
    line(5, -2, 7 - step * 4, 4 - step * 2, ink, 6);
    line(-8, 4 + step * 2, -4 + step * 4, 4 + step * 2, "#eee3f2", 3);
    line(5, 4 - step * 2, 10 - step * 4, 4 - step * 2, "#eee3f2", 3);
    const handY = cheer ? -31 : -11 + step * 3;
    line(-8, -16, -15 - step * 3, handY, ink, 6);
    oval(-15 - step * 3, handY, 3.5, 3.5, skin, ink);
    if (vehicle) {
      poly([[-25,-3],[-16,-10],[6,-12],[17,-8],[25,-4],[25,4],[-25,4]], color, ink);
      line(-19, -2, 18, -2, tier > 1 ? cyan : gold, 2);
      if (tier < 2) {
        oval(-16, 5, 6, 6, "#574257", ink, 2);
        oval(15, 5, 6, 6, "#574257", ink, 2);
      }
    }
    face(skin, rival, hit || unit.spin, swing, cheer && !hit, step);
    if (cat) poly([[-13,-33],[-13,-45],[-5,-39],[6,-39],[13,-45],[13,-34]], color, ink);
    else if (tier === 1) poly([[-15,-32],[-14,-41],[-6,-46],[7,-46],[15,-40],[14,-33],[7,-37],[-5,-37]], "#c2d4eb", ink);
    else if (tier === 2) poly([[-15,-33],[-15,-41],[-7,-46],[8,-44],[16,-39],[20,-37],[7,-37],[-5,-40]], color, ink);
    else poly([[-15,-32],[-14,-40],[-7,-46],[4,-45],[14,-40],[10,-36],[1,-40],[-7,-34]], "#44243e", ink);
    if (tier === 0) line(-12, -37, 12, -38, color, 3);
    if (tier >= 3) oval(0, -30, 17, 16, "#75edff22", "#c5f9ff", 1.8);
    const armX = cheer ? 16 : 11 + swing * 6;
    const armY = cheer ? -27 : -12 + swing * 3 - step * 3;
    line(6, -17, armX, armY, ink, 6);
    if (unit.role === "tank") {
      poly([[8,-29],[28,-26],[30,-9],[20,1],[9,-6]], tier === 0 ? "#e4c69f" : "#534e7c", ink, 2.5);
      line(13, -23, 24, -19, color, 4);
      line(13, -12, 25, -9, color, 2);
    } else if (unit.role === "bomber") {
      rect(armX - 4, armY - 7, 23, 12, ink);
      rect(armX - 2, armY - 5, 19, 8, color);
      if (tier === 0) oval(armX + 6, armY - 1, 6, 6, "#b48c88", ink, 2);
      else if (tier === 1) line(armX - 2, armY + 4, armX + 16, armY - 7, "#efdba3", 3);
      else line(armX, armY - 3, armX + 16, armY - 3, tier === 2 ? "#ffe2c1" : "#b3fdff", 2);
      glow(armX + 19, armY - 1, 10, "#ff456c");
    } else {
      weapon(armX, armY, cheer ? .12 : .56 + step * .14 + (swing ? Math.cos(swing * Math.PI) * 1.7 : 0), swing, color, unit.role === "champion" || unit.type === 4);
    }

    if (unit.role === "champion") {
      poly([[-13,-40],[-15,-54],[-6,-49],[0,-59],[6,-49],[15,-54],[13,-40]], gold, ink);
      oval(0, -46, 3, 3, "#ff3e75", ink);
    }
    oval(armX, armY, 4, 3.4, skin, ink, 1.5);
    ctx.restore();
    if (unit.maxHp && !unit.spin) {
      const champion = unit.role === "champion";
      const bar = champion ? 80 : 31;
      const height = champion ? 151 : unit.role === "tank" ? 111 : 88;
      const y = unit.y - height;
      if (unit.weaponClock <= 1.05 && unit.stagger <= 0 && unit.x <= field + 84) {
        starburst(unit.x, y - 18, 16, 8, "#ff5d7f");
        label("!", unit.x, y - 17, 17, "#fff5be");
      }
      rect(unit.x - bar / 2 - 2, y - 2, bar + 4, 10, ink);
      rect(unit.x - bar / 2, y, bar, 6, "#591531");
      rect(unit.x - bar / 2, y, bar * unit.hp / unit.maxHp, 6, "#ff315b");
      if (champion) label("♛ CHAMPION", unit.x, y - 10, 13, gold);
    }
    if (unit.type < 0) label(model?.heirName?.toUpperCase() || (tier === 0 ? "CAVEMAN" : "OVERLORD"), unit.x, unit.y + 13, 10, gold, 130);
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
    if (guard > 0) {
      oval(field - 32, 34, 86, 57, "#67f9ff23", "#86fbff", 3);
      oval(field - 32, 34, 77, 50, null, "#e2fffa98", 1.5);
    }
    if (sweep) {
      const travel = 1 - sweep.time / (sweep.hyper ? .9 : .65);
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
      const sticker = assistArt.get(assistStickers[tier]);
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
    now = motion.matches ? 0 : time;
    resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    skyline();
    ctx.translate(-camera * zoom, road);
    ctx.scale(zoom, zoom);
    avenue();
    const district = DISTRICTS[tier];
    const hqHeight = 107 + 23 * tier;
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
      const boss = i === 5;
      const value = boss ? bossRatio : progress[i];
      building(venue.x, venue.w, venue.h, venue.name,
        boss ? gold : value >= 1 ? pink : palette[i], value, boss, boss && bossReady);
      if (boss) emblem(venue.x, -venue.h + 29, TIERS[tier].boss.id, gold, 22);
      if (!boss && value >= 1) turfSticker(venue, i);
    });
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
      else if (p.from) {
        line(p.from.x, p.from.y, p.x, p.y, tier >= 3 ? "#f369e390" : "#5cf7ff90", 8);
        line(p.from.x, p.from.y, p.x, p.y, "#f9f6ff", 2);
      } else rect(p.x, p.y, p.size, p.size, p.color);
    }
    ctx.globalAlpha = 1;
    drawBubbles();
  }

  window.NEON_WORLD = {
    init, reset, update, render, aim, popup, claim, crate, venues, garrisonPower,
    hqImpact(amount) {
      pan = 0;
      burst(hqLine, 28, "#ff527d", 25);
      popup(hqLine, -46, "−" + amount + " HQ HP", "#ff8da7", 22);
    },
    command, hyper, preview: plan,
    get cooldown() { return cooldown; },
    get combo() { return comboTime > 0 ? combo : 0; },
    encounter(stakes) {
      const current = phase();
      const end = current === "build" ? ENCOUNTER.build : current === "peak" ? peakEnd : cycleEnd;
      const wave = encounter.index === 5 ? null : current === "build" ? plan(encounter.index, stakes) : encounter;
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
