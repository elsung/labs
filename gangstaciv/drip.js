(() => {
  "use strict";

  const { TIERS, DISTRICTS, CREW, CREW_NAMES, UPGRADES, CONTRABAND, CONTRABAND_NAMES, CHAOS_DEALS, INVENTIONS } = window.NEON_DATA;
  const assets = window.NEON_ASSETS;
  const fusion = window.NEON_FUSION;
  const $ = id => document.getElementById(id);
  const paper = "#fff4dd";
  const ink = "#211332";
  const width = 540;
  const height = 675;
  const maxSlaps = 48;
  const starter = [
    { id: "gang", name: "Chibi Gang", art: "sticker_chibi_gang" },
    { id: "hustle", name: "Street Hustle", art: "tag_hustle" },
    { id: "chrome", name: "Chrome Club", art: "tag_chrome" },
  ];
  const cargoArt = ["item_turbotape", "item_ramen", "item_tamagomech", "sticker_chibi_gang",
    "crew_hacker", "tag_void", "item_chains", "tag_hustle"];
  const skills = window.NEON_SKILLS.branches.flatMap(branch => branch.nodes.map(([id, name]) => ({
    id, name, art: branch.crest,
  })));
  const backdrops = [
    ["era", "ERA VISTA", () => true, ""],
    ["neon", "HALFTONE NEON", (state, drip) => state.ownedUpgrades.length > 0 || drip.maxEra >= 1 || drip.earned.length > 0,
      "Own an upgrade, earn a sticker or reach Era 2"],
    ["gold", "GOLD FOIL", (state, drip) => state.ownedUpgrades.length >= 3 || drip.peakCash >= 5000, "Own 3 upgrades or peak at $5K"],
    ["void", "VOID GLITCH", (state, drip) => state.comboLog.length > 0 || drip.maxEra >= 6, "Discover a Broken Combo or reach Period 7"],
  ];
  const auras = [
    ["ink", "CLASSIC INK", () => true, ""],
    ["flame", "NEON FLAME", (state, drip) => state.ownedUpgrades.length > 0 || drip.maxEra >= 1, "Own an upgrade or reach Era 2"],
    ["bling", "GOLD BLING", backdrops[2][2], backdrops[2][3]],
    ["cosmic", "COSMIC VOID", backdrops[3][2], backdrops[3][3]],
  ];
  const titles = ["STONE AGE ROOKIE", "BRONZE SUN KINGPIN", "IRON ARENA LEGEND", "MEDIEVAL DRIP BARON",
    "BRASS WORKS BOSS", "199X BLOCK LEGEND", "CYBER-MOON MOGUL", "GALACTIC OVERLORD"];
  const bosses = TIERS.flatMap(tier => tier.bosses);
  const bossIds = bosses.map(boss => boss.id);
  const finisher = { id: "arcade_finisher", name: "Clash Finisher", art: "tag_bass", caption: true };
  const earnedIds = new Set([
    ...CHAOS_DEALS, ...INVENTIONS, ...CREW, ...CONTRABAND, ...skills, ...fusion.catalog, ...bosses, finisher,
  ].map(item => item.id));
  const fusionIds = new Set(fusion.catalog.map(recipe => recipe.id));
  const stickerIds = new Set([...starter.map(item => item.id), ...earnedIds]);
  const borderSpots = [[65, 156], [468, 164], [59, 409], [476, 382], [66, 278], [480, 273], [109, 474], [428, 465]];
  const finite = value => Number.isFinite(value) && value >= 0 ? value : 0;
  const validIds = (values, allowed) => Array.isArray(values) ? [...new Set(values.filter(id => allowed.has(id)))] : [];
  const hasOption = (options, id) => options.some(([key]) => key === id);

  function restore(saved) {
    const placements = Array.isArray(saved?.placements) ? saved.placements : [];
    const seen = typeof saved?.seen === "string" ? saved.seen : "0/0/0";
    return {
      backdrop: hasOption(backdrops, saved?.backdrop) ? saved.backdrop : "era",
      aura: hasOption(auras, saved?.aura) ? saved.aura : "ink",
      selected: stickerIds.has(saved?.selected) ? saved.selected : "gang",
      seed: Number.isInteger(saved?.seed) ? saved.seed >>> 0 : 1,
      placements: placements.filter(slap => stickerIds.has(slap?.id) &&
        Number.isFinite(slap.x) && slap.x >= 0 && slap.x <= 1 &&
        Number.isFinite(slap.y) && slap.y >= 0 && slap.y <= 1 &&
        Number.isFinite(slap.angle) && Math.abs(slap.angle) <= 1
      ).slice(-maxSlaps).map(({ id, x, y, angle, chip }) => ({ id, x, y, angle, chip: chip === true })),
      earned: validIds(saved?.earned, earnedIds),
      trophies: validIds(saved?.trophies, new Set(bossIds)),
      peakCash: finite(saved?.peakCash),
      maxStakes: Math.min(3, Math.floor(finite(saved?.maxStakes))),
      maxEra: Math.min(TIERS.length - 1, Math.floor(finite(saved?.maxEra))),
      seen: /^\d+\/\d+\/\d+$/.test(seen) ? seen + "/0" : seen,
    };
  }

  function restoreTrophies(state) {
    state.drip.trophies = TIERS.slice(0, state.prestigeCount ? TIERS.length : state.tierIndex).map(tier => tier.boss.id);
  }

  function capture(state) {
    const drip = state.drip;
    drip.peakCash = Math.max(drip.peakCash, state.cash);
    drip.maxStakes = Math.max(drip.maxStakes, state.stakesLevel);
    drip.maxEra = Math.max(drip.maxEra, state.prestigeCount ? TIERS.length - 1 : state.tierIndex);
    const bossId = TIERS[state.tierIndex].boss.id;
    if ((state.readyForAge || state.finalBossDefeated) && !drip.trophies.includes(bossId)) {
      drip.trophies.push(bossId);
    }
    const earned = new Set(drip.earned);
    for (const id of [...state.chaosDeals, ...state.skills, ...drip.trophies]) earned.add(id);
    for (const { id } of CREW) {
      if (state.crewCounts[id]) earned.add(id);
    }
    for (const id of Object.keys(state.fusions)) earned.add(id);
    for (const { id } of CONTRABAND) {
      if (state.inventory[id]) earned.add(id);
    }
    if (earned.size !== drip.earned.length) drip.earned = [...earned];
  }

  function catalogFor(era, crewArt) {
    return [
      ...starter,
      ...[...CHAOS_DEALS, ...INVENTIONS].map(deal => ({ ...deal, art: "tag_" + deal.tag.toLowerCase(), caption: true })),
      ...CREW.map((unit, i) => ({ id: unit.id, name: CREW_NAMES[era][i], art: crewArt[i], caption: true })),
      ...fusion.catalog,
      ...CONTRABAND.map((item, i) => ({ id: item.id, name: CONTRABAND_NAMES[era][i], art: cargoArt[i], caption: true })),
      ...skills.map(skill => ({ ...skill, caption: true })),
      finisher,
      ...TIERS.flatMap((tier, i) => tier.bosses.map(boss => ({
        ...boss, art: boss.art || "cutin_boss_victory", caption: true, trophy: i + 1,
      }))),
    ];
  }

  function paint(ctx, fill, stroke, size = 1) {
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

  function shape(ctx, points, fill, stroke, size) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    paint(ctx, fill, stroke, size);
  }

  function oval(ctx, x, y, rx, ry, fill, stroke, size, rotation = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
    paint(ctx, fill, stroke, size);
  }

  function burst(ctx, x, y, rx, ry, points, inner, fill, stroke, size) {
    const vertices = Array.from({ length: points * 2 }, (_, i) => {
      const angle = i * Math.PI / points - Math.PI / 2;
      const radius = i % 2 ? inner : 1;
      return [x + Math.cos(angle) * rx * radius, y + Math.sin(angle) * ry * radius];
    });
    shape(ctx, vertices, fill, stroke, size);
  }

  function text(ctx, words, x, y, size, color, { max = width, align = "center", italic = false, outline = 0, mono = false } = {}) {
    ctx.font = (italic ? "italic " : "") + "900 " + size + "px " + (mono ? "monospace" : "system-ui, sans-serif");
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    if (outline) {
      ctx.lineWidth = outline;
      ctx.strokeStyle = ink;
      ctx.strokeText(words, x, y, max);
    }
    ctx.fillStyle = color;
    ctx.fillText(words, x, y, max);
  }

  function imageCover(ctx, image, x, y, w, h) {
    if (!image) return;
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
    const sw = w / scale;
    const sh = h / scale;
    ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  }

  function gradient(ctx, x1, y1, x2, y2, colors) {
    const band = ctx.createLinearGradient(x1, y1, x2, y2);
    colors.forEach((color, i) => band.addColorStop(i / (colors.length - 1), color));
    return band;
  }

  function randomizer(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function drawBackdrop(ctx, model) {
    const colors = {
      era: [model.district.color, "#77458c", "#211332"],
      neon: ["#6c30e3", "#fd467f", "#ff9b5e"],
      gold: ["#8e492c", "#fabe5e", "#fff1b1", "#c98139", "#fff7c9", "#a4593d"],
      void: ["#431d81", "#14163c", "#07505c", "#1d132c"],
    };
    ctx.fillStyle = gradient(ctx, 0, 0, width, 500, colors[model.drip.backdrop]);
    ctx.fillRect(0, 0, width, height);
    if (model.drip.backdrop === "era") {
      ctx.globalAlpha = .69;
      imageCover(ctx, model.vista, 0, 0, width, 553);
      ctx.globalAlpha = 1;
    }
    if (model.drip.backdrop === "void") {
      for (let y = 29; y < 515; y += 31) {
        ctx.fillStyle = y % 2 ? "#fa68c36b" : "#64fff579";
        ctx.fillRect((y * 19) % 297, y, 170 + y % 61, y % 7 + 2);
      }
    }
    ctx.beginPath();
    for (let y = 4; y < 560; y += 8) {
      for (let x = 4; x < width; x += 8) {
        const dot = x + (y % 16 ? 0 : 4);
        const radius = 1.05 + Math.abs(x - 270) / 210;
        ctx.moveTo(dot + radius, y);
        ctx.arc(dot, y, radius, 0, Math.PI * 2);
      }
    }
    paint(ctx, "#170c3180");
    const random = randomizer(71);
    for (let i = 0; i < 80; i++) {
      const angle = i * Math.PI / 40 + random() * .04;
      const from = 145 + random() * 182;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      shape(ctx, [[270 + x * from, 299 + y * from], [270 + x * 440, 299 + y * 440],
        [274 + x * 440, 305 + y * 440]], i % 3 ? "#fff6de5d" : "#201330a8");
    }
  }

  function drawPortrait(ctx, model) {
    const aura = {
      ink: ["#ffe177", "#fa76a8"],
      flame: ["#fff260", "#fa398e", "#ff7535"],
      bling: ["#fff5bd", "#dd8225", "#ffe878", "#fff4ed"],
      cosmic: ["#a2ffe7", "#ac5bff", "#5a2dae", "#ff8cdb"],
    }[model.drip.aura];
    const foil = gradient(ctx, 80, 144, 450, 447, aura);
    burst(ctx, 270, 304, 220, 202, 22, .86, ink, paper, 9);
    burst(ctx, 270, 298, 208, 198, 22, .83, foil, ink, 5);
    if (model.drip.aura === "cosmic") {
      oval(ctx, 270, 301, 215, 91, null, "#b2fff1", 4, -.53);
      oval(ctx, 270, 301, 210, 104, null, "#dfabff", 2, .53);
    }
    if (model.drip.aura === "flame") {
      for (const x of [83, 457]) {
        shape(ctx, [[x, 386], [x - 22, 347], [x - 19, 303], [x - 6, 321],
          [x, 250], [x + 18, 312], [x + 10, 339], [x + 27, 320], [x + 21, 371]], "#ff984e", ink, 4);
      }
    }
    const frame = [[151, 139], [398, 144], [435, 204], [423, 404], [381, 443], [138, 437], [103, 382], [111, 190]];
    ctx.save();
    shape(ctx, frame, "#714c8d");
    ctx.clip();
    if (model.portrait) imageCover(ctx, model.portrait, 99, 128, 340, 325);
    else text(ctx, "♛", 270, 308, 145, paper, { outline: 12 });
    ctx.fillStyle = gradient(ctx, 110, 388, 110, 450, ["#27143500", "#20102bb3"]);
    ctx.fillRect(99, 388, 340, 65);
    ctx.restore();
    shape(ctx, frame, null, ink, 12);
    shape(ctx, frame, null, paper, 5);
    for (const [x, y, size] of [[110, 179, 13], [417, 176, 15], [118, 377, 12], [424, 372, 10]]) {
      burst(ctx, x, y, size, size * 1.4, 4, .31, paper, ink, 2.5);
    }
  }

  function drawBling(ctx, model) {
    const gold = gradient(ctx, 0, 366, 0, 439, ["#fff2b1", "#d6812c", "#ffe898", "#f3aa39", "#fff8cf"]);
    if (model.upgrades) {
      for (let i = 0; i < 17; i++) {
        const t = (i - 8) / 8;
        oval(ctx, 270 + t * 108, 420 - 48 * t * t, 10, 6, null, ink, 6, -.7 * t);
        oval(ctx, 270 + t * 108, 420 - 48 * t * t, 10, 6, null, gold, 3, -.7 * t);
      }
      shape(ctx, [[270, 419], [286, 432], [270, 451], [254, 432]], gold, ink, 4);
      shape(ctx, [[270, 424], [280, 432], [270, 444], [260, 432]], "#bcffed", paper, 2);
      const gems = [[159, 372], [380, 373], [182, 404], [356, 403], [205, 414], [335, 415]];
      gems.slice(0, Math.min(gems.length, model.upgrades + 1)).forEach(([x, y], i) => {
        burst(ctx, x, y, 11 + i % 2 * 5, 18, 4, .32, i % 2 ? "#a7fffa" : "#fff1a2", ink, 2);
      });
      const bills = [[68, 223, -.42], [472, 306, .38], [65, 344, .25], [467, 205, -.33]];
      bills.slice(0, Math.min(bills.length, model.upgrades + 1)).forEach(([x, y, angle]) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        shape(ctx, [[-28, -12], [29, -14], [26, 12], [-26, 15]], "#d8ff77", ink, 3);
        oval(ctx, 0, 0, 10, 10, "#83d77c", ink, 1.5);
        text(ctx, "$", 0, 0, 14, ink);
        ctx.restore();
      });
    }
    if (model.crowned) {
      ctx.save();
      ctx.translate(0, 32);
      const foil = gradient(ctx, 218, 103, 324, 165, ["#81fff5", "#fff8ae", "#ef9e32", "#fff3a6", "#ffb1e7"]);
      oval(ctx, 270, 142, 76, 18, null, "#abffed", 2, -.12);
      shape(ctx, [[226, 151], [210, 108], [245, 125], [270, 94], [294, 125], [330, 108], [313, 152]],
        foil, ink, 6);
      shape(ctx, [[226, 151], [313, 150], [307, 163], [232, 164]], foil, ink, 4);
      for (const [x, y] of [[212, 108], [270, 94], [330, 108]]) oval(ctx, x, y, 5, 5, paper, ink, 2);
      burst(ctx, 270, 135, 10, 15, 4, .47, "#adfff2", ink, 2);
      ctx.restore();
    }
  }

  function drawSticker(ctx, sticker, x, y, angle, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowColor = "#130d25a6";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 4;
    if (sticker.parts) {
      ctx.shadowColor = "transparent";
      sticker.images.forEach((image, i) =>
        drawSticker(ctx, { image }, (i - .5) * size * .48, -size * .08, i ? .19 : -.24, size * .74));
      burst(ctx, 0, size * .26, size * .48, size * .20, 10, .81, "#ffe373", ink, 3);
      text(ctx, "FUSED!!", 0, size * .26, size * .22, ink, { max: size * .8, italic: true });
    } else if (sticker.trophy) {
      burst(ctx, 0, -3, size * .61, size * .6, 10, .89, paper, ink, 2);
      ctx.shadowColor = "transparent";
      ctx.save();
      oval(ctx, 0, -3, size * .45, size * .45, "#a575d9");
      ctx.clip();
      imageCover(ctx, sticker.image, -size / 2, -size / 2, size, size);
      ctx.restore();
      oval(ctx, 0, -3, size * .45, size * .45, null, ink, 2);
    } else if (sticker.image) {
      const s = size / Math.max(sticker.image.naturalWidth, sticker.image.naturalHeight);
      const w = s * sticker.image.naturalWidth;
      const h = s * sticker.image.naturalHeight;
      const edge = [[-.52, -.32], [-.39, -.38], [-.33, -.49], [-.11, -.46], [.11, -.51], [.22, -.44],
        [.44, -.48], [.43, -.28], [.53, -.13], [.46, .01], [.48, .2], [.38, .29], [.39, .46],
        [.15, .45], [-.05, .51], [-.27, .45], [-.45, .47], [-.44, .28], [-.52, .13], [-.47, -.06]]
        .map(([u, v]) => [u * w, v * h]);
      shape(ctx, edge, paper, ink, 8);
      ctx.shadowColor = "transparent";
      ctx.save();
      shape(ctx, edge);
      ctx.clip();
      ctx.drawImage(sticker.image, -w / 2, -h / 2, w, h);
      ctx.restore();
      shape(ctx, edge, null, paper, 4);
    } else {
      burst(ctx, 0, 0, size / 2, size / 2, 12, .86, "#ff8db8", paper, 6);
      text(ctx, "✦", 0, 0, size / 2, ink);
    }
    ctx.shadowColor = "transparent";
    if (sticker.caption) {
      const labelWidth = size * 1.09;
      shape(ctx, [[-labelWidth / 2, size * .27], [labelWidth / 2, size * .27],
        [labelWidth / 2 - 3, size * .48], [-labelWidth / 2 - 3, size * .48]], ink, paper, 2);
      text(ctx, sticker.name.toUpperCase(), -1, size * .38, 10, paper, { max: labelWidth - 10, italic: true });
    }
    ctx.restore();
  }

  function drawCollage(ctx, model) {
    const random = randomizer(model.drip.seed);
    const pool = [...model.stickers];
    const hybrid = pool.find(sticker => sticker.parts);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    if (hybrid) {
      pool.splice(pool.indexOf(hybrid), 1);
      pool.unshift(hybrid);
    }
    const count = Math.min(borderSpots.length, Math.max(5, pool.length));
    for (let i = 0; i < count; i++) {
      const [x, y] = borderSpots[i];
      const angle = (random() - .5) * .87;
      const left = x + (random() - .5) * 18;
      const top = y + (random() - .5) * 40;
      const size = 68 + random() * 32;
      ctx.save();
      ctx.translate(left, top - size * .38);
      ctx.rotate(angle + .22);
      shape(ctx, [[-25, -7], [23, -6], [29, 7], [-29, 7]], i % 2 ? "#ff8abccc" : "#fff1a7db", "#34193991", 1);
      ctx.restore();
      drawSticker(ctx, pool[i % pool.length], left, top, angle, size);
    }
  }

  function drawType(ctx, model) {
    shape(ctx, [[24, 29], [512, 19], [499, 90], [35, 108]], paper, ink, 6);
    shape(ctx, [[26, 22], [510, 13], [498, 84], [34, 102]], "#f389bc", ink, 6);
    text(ctx, "GangstaCiv", 263, 60, 56, "#fff8e5", { max: 362, italic: true, outline: 10 });
    shape(ctx, [[89, 93], [449, 87], [435, 119], [103, 123]], ink, paper, 3);
    text(ctx, "OVERLORD DRIP PROFILE", 269, 105, 18, "#fff398", { mono: true, max: 300 });
    const foil = gradient(ctx, 126, 450, 441, 499, ["#ffa8d6", "#fff4a2", "#b7fff1", "#ead3ff", "#ff9abf"]);
    shape(ctx, [[43, 477], [485, 459], [470, 510], [56, 524]], ink, paper, 4);
    shape(ctx, [[55, 465], [487, 448], [470, 498], [64, 516]], foil, ink, 5);
    ctx.save();
    ctx.translate(268, 482);
    ctx.rotate(-.04);
    text(ctx, model.title, 0, 1, 35, ink, { max: 377, italic: true });
    ctx.restore();
    if (model.broken) {
      ctx.save();
      ctx.translate(440, 425);
      ctx.rotate(.17);
      burst(ctx, 0, 0, 70, 32, 16, .89, foil, ink, 4);
      text(ctx, "CERTIFIED", 0, -8, 11, ink, { mono: true });
      text(ctx, "BROKEN", 0, 8, 20, ink, { italic: true });
      ctx.restore();
    }
    shape(ctx, [[15, 529], [525, 512], [525, 659], [15, 659]], paper, ink, 5);
    text(ctx, model.era, 270, 542, 15, ink, { mono: true, max: 470 });
    const stats = [["PEAK CASH", model.peak], ["CREW SIZE", model.crew], ["MAX STAKES", model.stakes], ["INVENTIONS", model.combos]];
    stats.forEach(([label, value], i) => {
      const x = 24 + i * 124;
      ctx.fillStyle = i % 2 ? "#fbe3f3" : "#fff1b7";
      ctx.fillRect(x, 561, 120, 60);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 561, 120, 60);
      text(ctx, label, x + 60, 575, 11, ink, { mono: true });
      text(ctx, value, x + 60, 599, 20, ink, { max: 109, italic: true });
    });
    ctx.fillStyle = ink;
    ctx.fillRect(23, 631, 494, 22);
    text(ctx, "GangstaCiv", 37, 642, 13, paper, { align: "left", italic: true });
    text(ctx, "PLAY AT LABS.ERICLSUNG.COM", 504, 642, 15, "#fff298", { align: "right", mono: true });
    ctx.strokeStyle = ink;
    ctx.lineWidth = 12;
    ctx.strokeRect(0, 0, width, height);
    ctx.strokeStyle = paper;
    ctx.lineWidth = 2;
    ctx.strokeRect(7, 7, width - 14, height - 14);
  }

  function draw(canvas, model) {
    const ctx = canvas.getContext("2d");
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.lineJoin = "round";
    drawBackdrop(ctx, model);
    drawPortrait(ctx, model);
    drawBling(ctx, model);
    drawCollage(ctx, model);
    drawType(ctx, model);
    const stickers = new Map(model.stickers.map(sticker => [sticker.id, sticker]));
    for (const slap of model.drip.placements) {
      const sticker = stickers.get(slap.id);
      if (sticker) drawSticker(ctx, sticker, slap.x * width, slap.y * height, slap.angle, 94);
    }
  }

  const artSlots = assets.art.then(manifest => new Map(
    ["portraits", "backdrops", "cutins", "stickers"].flatMap(group => (manifest[group] || []).map(slot => [slot.id, slot]))
  ));
  const artCache = new Map();
  function loadArt(id, sticker = false) {
    if (!artCache.has(id)) {
      artCache.set(id, artSlots.then(async slots => {
        const image = await assets.loadImage(slots.get(id));
        if (image || !sticker) return image;
        return new Promise(resolve => {
          const fallback = new Image();
          fallback.onload = () => resolve(fallback);
          fallback.onerror = () => resolve(null);
          fallback.src = assets.stickerUrl(id);
        });
      }));
    }
    return artCache.get(id);
  }

  function fillSelect(select, options, state, key) {
    const drip = state.drip;
    const available = options.filter(([, , unlocked]) => unlocked(state, drip));
    if (!hasOption(available, drip[key])) drip[key] = available[0][0];
    select.replaceChildren(...options.map(([id, name, unlocked, hint]) => {
      const option = new Option(name, id, false, id === drip[key]);
      option.disabled = !unlocked(state, drip);
      if (option.disabled) option.textContent += " · " + hint;
      return option;
    }));
    return available.length;
  }

  function thumbnail(item) {
    if (item.parts) return fusion.badge(item);
    if (!item.trophy) return assets.sticker(item.art);
    const image = new Image();
    image.alt = "";
    image.className = "drip-trophy";
    loadArt(item.art).then(loaded => {
      if (loaded) image.src = loaded.src;
      else image.replaceWith(assets.sticker("sticker_crown_skull"));
    });
    return image;
  }

  function shelfGroup(title, items, empty) {
    const group = document.createElement("section");
    const heading = document.createElement("h3");
    heading.textContent = title;
    group.append(heading);
    if (items.length) {
      const list = document.createElement("ul");
      for (const item of items) {
        const row = document.createElement("li");
        const name = document.createElement("span");
        name.textContent = item.name;
        row.append(thumbnail(item), name);
        if (item.count !== undefined) {
          const count = document.createElement("strong");
          count.textContent = "×" + item.count;
          row.append(count);
        }
        list.append(row);
      }
      group.append(list);
    } else {
      const message = document.createElement("p");
      message.textContent = empty;
      group.append(message);
    }
    return group;
  }

  function init(game) {
    const modal = $("drip-modal");
    const toggle = $("drip-toggle");
    const canvas = $("drip-poster");
    const backdrop = $("drip-backdrop");
    const aura = $("drip-aura");
    const tray = $("drip-stickers");
    const exportButton = $("drip-export");
    const scroll = modal.querySelector(".drip-scroll");
    const tabs = [...modal.querySelectorAll('[role="tab"]')];
    const toast = $("drip-toast");
    const output = document.createElement("canvas");
    output.width = width * 2;
    output.height = height * 2;
    let model;
    let unlocked;
    let opening = 0;
    let toastTimer;
    let exportTimer;
    let cachedPng;
    let exporting = false;

    function badgeKey() {
      const state = game.state;
      return [state.ownedUpgrades.length, state.comboLog.length,
        Math.max(state.tierIndex, state.drip.maxEra),
        state.drip.earned.filter(id => fusionIds.has(id)).length].join("/");
    }

    function updateBadge() {
      const fresh = badgeKey() !== game.state.drip.seen;
      if (fresh === toggle.classList.contains("drip-new")) return;
      toggle.classList.toggle("drip-new", fresh);
      toggle.setAttribute("aria-label", fresh ? "Overlord Drip Profile, new drip unlocked" : "Overlord Drip Profile");
    }

    function notify(message) {
      toast.textContent = message;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.textContent = ""; }, 2800);
    }

    function showTab(tab) {
      for (const button of tabs) {
        const active = button === tab;
        button.setAttribute("aria-selected", active);
        button.tabIndex = active ? 0 : -1;
        $(button.getAttribute("aria-controls")).hidden = !active;
      }
      $("drip-export-bar").hidden = tab !== tabs[0];
      scroll.scrollTop = 0;
    }

    function refreshTray() {
      const { selected, placements } = game.state.drip;
      const chips = new Set(placements.filter(slap => slap.chip).map(slap => slap.id));
      for (const button of tray.children) {
        button.setAttribute("aria-pressed", chips.has(button.dataset.sticker));
        button.classList.toggle("drip-selected", selected === button.dataset.sticker);
      }
    }

    function drawShelf(state, catalog, count) {
      const progress = $("drip-progress");
      progress.max = catalog.length + backdrops.length + auras.length;
      progress.value = count;
      $("drip-progress-label").textContent = count + " / " + progress.max + " DRIP UNLOCKED";
      const upgrades = UPGRADES.flatMap((item, i) => state.ownedUpgrades.includes(item.id) ?
        [{ name: item.name, art: game.upgradeStickers[i] }] : []);
      const trophies = catalog.filter(item => item.trophy && state.drip.trophies.includes(item.id));
      const cargo = catalog.flatMap(item => state.inventory[item.id] ?
        [{ ...item, count: state.inventory[item.id] }] : []);
      const combos = state.comboLog.map(name => ({ name, art: "tag_void" }));
      const hybrids = catalog.filter(item => item.parts && state.drip.earned.includes(item.id))
        .map(item => ({ ...item, count: state.fusions[item.id] }));
      $("drip-shelf").replaceChildren(
        shelfGroup("Bling Upgrades", upgrades, "Buy permanent upgrades to fill this shelf."),
        shelfGroup("Boss Trophies", trophies, "Defeat a boss to claim a trophy."),
        shelfGroup("Contraband Stash", cargo, "Your market inventory is empty."),
        shelfGroup("Broken Combos", combos, "Discover a Broken Combo through Chaos Deals."),
        shelfGroup("Fused Super-Units", hybrids, "Forge a hybrid in the Crew drawer.")
      );
    }

    function makePng() {
      return new Promise(resolve => {
        try {
          draw(output, model);
          output.toBlob(resolve, "image/png");
        } catch {
          resolve(null);
        }
      });
    }

    function redraw() {
      if (!model || !model.ready) return;
      draw(canvas, model);
      cachedPng = undefined;
      clearTimeout(exportTimer);
      exportTimer = setTimeout(() => {
        if (modal.open) cachedPng = makePng();
      }, 120);
    }

    async function open() {
      const state = game.state;
      capture(state);
      const drip = state.drip;
      drip.seen = badgeKey();
      game.save();
      updateBadge();
      const extras = fillSelect(backdrop, backdrops, state, "backdrop") +
        fillSelect(aura, auras, state, "aura");
      const catalog = catalogFor(state.tierIndex, game.crewStickers);
      const earned = new Set([...starter.map(item => item.id), ...drip.earned]);
      unlocked = catalog.filter(item => earned.has(item.id));
      if (!earned.has(drip.selected)) drip.selected = starter[0].id;
      tray.replaceChildren(...unlocked.map(item => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.sticker = item.id;
        button.append(thumbnail(item), item.name);
        return button;
      }));
      refreshTray();
      drawShelf(state, catalog, extras + unlocked.length);
      const tier = TIERS[state.tierIndex];
      const district = DISTRICTS[state.tierIndex];
      const upgrades = state.ownedUpgrades.length;
      const maxStakes = game.stakes[drip.maxStakes];
      const next = {
        drip, district, upgrades, crowned: state.tierIndex >= 2 || state.prestigeCount > 0 ||
          state.ownedUpgrades.includes("galactic_syndicate_crown"),
        broken: state.comboLog.length > 0,
        title: state.tierIndex === 0 && upgrades ? "CAVE KINGPIN" : titles[state.tierIndex],
        era: tier.name.split(" · ")[0] + " · " + district.scale,
        peak: "$" + game.formatNumber(drip.peakCash),
        crew: game.formatNumber(game.crewCount),
        stakes: "×" + maxStakes.payout + " " + maxStakes.label,
        combos: String(game.activeCombos),
        stickers: unlocked,
      };
      model = next;
      cachedPng = undefined;
      exportButton.disabled = true;
      const context = canvas.getContext("2d");
      context.fillStyle = ink;
      context.fillRect(0, 0, width, height);
      text(context, "LOADING POSTER…", width / 2, height / 2, 23, paper, { mono: true });
      showTab(tabs[0]);
      modal.showModal();
      game.syncPause();
      const request = ++opening;
      const [portrait, vista, ...stickers] = await Promise.all([
        loadArt(tier.overlord || "player_overlord"),
        loadArt(tier.backdrop),
        ...unlocked.map(async item => item.parts
          ? { ...item, images: await Promise.all(item.art.map(id => loadArt(id, true))) }
          : { ...item, image: await loadArt(item.art, !item.trophy) }),
      ]);
      if (request !== opening || !modal.open) return;
      Object.assign(next, { portrait, vista, stickers, ready: true });
      redraw();
      exportButton.disabled = exporting;
    }

    function commit() {
      game.save();
      refreshTray();
      redraw();
    }

    function place(id, x, y, chip) {
      const drip = game.state.drip;
      const angle = (randomizer(drip.seed + drip.placements.length * 2831291)() - .5) * .74;
      drip.placements.push({ id, x, y, angle, chip });
      if (drip.placements.length > maxSlaps) drip.placements.shift();
    }

    function slapOnPoster(x, y) {
      place(game.state.drip.selected, x, y, false);
      commit();
    }

    async function exportPoster() {
      if (!model?.ready || exporting) return;
      exporting = true;
      exportButton.disabled = true;
      try {
        const png = await (cachedPng || makePng());
        if (!png) {
          notify("PNG COULD NOT BE SAVED. TRY AGAIN.");
          return;
        }
        const name = "gangstaciv-drip-poster.png";
        const files = [new File([png], name, { type: "image/png" })];
        const mobile = matchMedia("(pointer: coarse)").matches || navigator.userAgentData?.mobile ||
          /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
        if (mobile) {
          try {
            if (navigator.canShare?.({ files })) {
              await navigator.share({ title: "My GangstaCiv Overlord", text: "Check out my GangstaCiv Flex Poster!", files });
              notify("📸 FLEX POSTER SHARED!");
              return;
            }
          } catch {
            // A dismissed or unavailable share sheet still leaves a downloadable PNG.
          }
        }
        const url = URL.createObjectURL(png);
        const link = document.createElement("a");
        link.href = url;
        link.download = name;
        modal.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        notify("📸 FLEX POSTER SAVED!");
      } finally {
        exporting = false;
        exportButton.disabled = !model?.ready;
      }
    }

    toggle.addEventListener("click", open);
    modal.addEventListener("close", () => {
      if (modal.open) return;
      opening++;
      clearTimeout(exportTimer);
      clearTimeout(toastTimer);
      toast.textContent = "";
      game.syncPause();
    });
    for (const tab of tabs) {
      tab.addEventListener("click", () => showTab(tab));
      tab.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[1] : tabs.find(other => other !== tab);
        showTab(next);
        next.focus();
      });
    }
    for (const [select, key] of [[backdrop, "backdrop"], [aura, "aura"]]) {
      select.addEventListener("change", () => {
        if (select.selectedOptions[0]?.disabled || !select.value) return;
        game.state.drip[key] = select.value;
        commit();
      });
    }
    tray.addEventListener("click", event => {
      const button = event.target.closest("button[data-sticker]");
      if (!button) return;
      const drip = game.state.drip;
      const id = button.dataset.sticker;
      drip.selected = id;
      const existing = drip.placements.findIndex(slap => slap.chip && slap.id === id);
      if (existing !== -1) drip.placements.splice(existing, 1);
      else {
        const spot = unlocked.findIndex(item => item.id === id);
        const x = spot % 2 ? .87 : .13;
        const y = .28 + (Math.floor(spot / 2) % 7) * .065;
        place(id, x, y, true);
      }
      commit();
    });
    canvas.addEventListener("click", event => {
      if (!event.detail) return;
      const rect = canvas.getBoundingClientRect();
      slapOnPoster((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    });
    canvas.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      slapOnPoster(.5, .5);
    });
    $("drip-rebomb").addEventListener("click", () => {
      const drip = game.state.drip;
      drip.seed = (drip.seed + 2654435761) >>> 0;
      commit();
    });
    $("drip-clear").addEventListener("click", () => {
      game.state.drip.placements = [];
      commit();
    });
    exportButton.addEventListener("click", exportPoster);
    return { updateBadge };
  }

  window.NEON_DRIP = { restore, restoreTrophies, capture, init };
})();
