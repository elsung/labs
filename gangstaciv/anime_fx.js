(() => {
  "use strict";

  const overlay = document.getElementById("anime-cutin-overlay");
  const cabinet = document.getElementById("cabinet");
  const modal = document.getElementById("boss-modal");
  const stage = document.getElementById("stage");
  const siegeFlash = stage.querySelector(".hq-hit-flash");
  const art = document.getElementById("cutin-art");
  const lettering = document.getElementById("cutin-lettering");
  const ctx = art.getContext("2d");
  const movement = window.matchMedia("(prefers-reduced-motion: reduce)");
  const portraits = new Map();
  const eventCards = new Map();
  const { TIERS } = window.NEON_DATA;
  const accents = ["#ff447a", "#ffb643", "#f36f77", "#9b6dff", "#e2a064", "#29dcf5", "#ff9d35", "#b6ff00"];
  const impactWord = document.getElementById("boss-impact-word");
  let impactTimer;
  const canvasSize = [art.width, art.height];
  let hideTimer;
  let shake;
  let hqShake;
  let hqFlash;
  let duelFlash;

  function paintImage(context, image, vertical = .5) {
    const { width, height } = context.canvas;
    const zoom = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const w = image.naturalWidth * zoom;
    const h = image.naturalHeight * zoom;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, (width - w) / 2, (height - h) * vertical, w, h);
  }

  const artwork = window.NEON_ASSETS.art.then(async manifest => {
    await Promise.all([[manifest.cutins, eventCards], [manifest.portraits, portraits]].flatMap(([group, cache]) =>
      (group || []).map(async slot => {
        const image = await window.NEON_ASSETS.loadImage(slot);
        if (image) cache.set(slot.id, image);
      })));
  });

  function drawFace(ctx, accent, menace, tierIndex = 0, heir = false) {
    const [width, height] = canvasSize;
    function polygon(color, points) {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "#160c2d";
    ctx.fillRect(0, 0, width, height);
    polygon(accent, [[0, 32], [69, 3], [160, 7], [160, 54], [70, 71], [0, 55]]);
    polygon("#100c22", [[4, 31], [26, 6], [60, 0], [127, 0], [160, 19], [160, 72], [27, 72], [19, 62]]);
    polygon("#e49086", [[21, 32], [44, 12], [117, 9], [153, 25], [160, 47], [143, 72], [31, 72], [28, 55]]);
    polygon("#ffcfa5", [[26, 35], [53, 16], [126, 14], [152, 27], [148, 41], [116, 51], [91, 52], [77, 68], [38, 66]]);
    polygon("#994966", [[90, 37], [104, 50], [101, 60], [116, 63], [92, 65], [86, 59]]);
    polygon("#fff1ca", [[88, 49], [91, 54], [86, 59], [78, 59]]);
    polygon("#211637", [[0, 32], [19, 10], [41, 2], [144, 0], [160, 15], [160, 33], [142, 24], [106, 16], [87, 29], [92, 17], [57, 31], [64, 20], [40, 29], [23, 46], [25, 25]]);
    polygon(accent, [[18, 19], [38, 6], [83, 2], [60, 9], [40, 13], [28, 25], [32, 15]]);
    polygon("#544170", [[104, 7], [141, 7], [160, 18], [160, 23], [140, 13]]);

    if (menace || heir) {
      const accessory = accents[tierIndex];
      const shapes = [
        [[0, 21], [22, 11], [35, 15], [25, 31], [5, 38]],
        [[11, 21], [24, 9], [41, 5], [34, 10], [22, 21], [22, 48], [10, 47]],
        [[20, 26], [140, 26], [150, 32], [140, 37], [23, 35]],
        [[15, 19], [31, 3], [77, 0], [119, 4], [100, 12], [45, 11]],
        [[21, 12], [28, 17], [35, 5], [43, 13], [53, 3], [62, 16], [69, 9], [66, 25], [24, 25]],
      ];
      const extra = {
        1: [[8, 29], [17, 12], [39, 9], [50, 21], [37, 36], [15, 41]],
        2: [[16, 27], [19, 12], [35, 4], [63, 8], [32, 17], [28, 40], [16, 39]],
        4: [[21, 23], [25, 3], [48, 3], [49, 19], [59, 20], [60, 27], [15, 29]],
      };
      polygon(accessory, extra[tierIndex] || shapes[TIERS[tierIndex].artEra]);
    }
    const slant = menace ? 3 : 0;
    polygon("#160e25", [[31, 32 - slant], [56, 33], [76, 44], [73, 51], [54, 52], [39, 45]]);
    polygon("#fff8e9", [[39, 36 - slant], [57, 38], [71, 45], [69, 49], [55, 49], [44, 44]]);
    polygon("#160e25", [[96, 43], [114, 34], [143, 30 - slant], [140, 43], [129, 51], [102, 52]]);
    polygon("#fff8e9", [[102, 44], [116, 38], [137, 34 - slant], [135, 43], [127, 48], [105, 49]]);
    for (const [x, y] of [[55, 40], [116, 38]]) {
      ctx.fillStyle = accent;
      ctx.fillRect(x, y, 9, 9);
      ctx.fillStyle = "#10091a";
      ctx.fillRect(x + 2, y, 5, 7);
      ctx.fillStyle = "#fff5d7";
      ctx.fillRect(x + 1, y, 3, 2);
    }
    polygon("#9a4769", [[39, 52], [56, 57], [47, 57]]);
    polygon("#9a4769", [[126, 57], [142, 49], [137, 55]]);
    polygon("#34234a", [[18, 51], [34, 69], [64, 72], [20, 72]]);
  }

  function impact(element, name, duration) {
    if (!movement.matches) element.animate(
      [{ filter: "invert(1) contrast(2.8)" }, { filter: "invert(1) contrast(2.8)" }],
      { duration, id: name }
    );
  }

  function portrait(canvas, boss, tierIndex) {
    const context = canvas.getContext("2d");
    canvas.dataset.boss = boss.id;
    const image = portraits.get(boss.art);
    if (image) {
      paintImage(context, image, .3);
      return;
    }
    context.save();
    const zoom = Math.max(canvas.width / 160, canvas.height / 72);
    context.translate((canvas.width - 160 * zoom) / 2, (canvas.height - 72 * zoom) / 2);
    context.scale(zoom, zoom);
    drawFace(context, accents[tierIndex], true, tierIndex);
    context.restore();
    if (!boss.art) {
      context.fillStyle = "#1c142c";
      context.fillRect(0, canvas.height - 74, canvas.width, 74);
      context.fillStyle = accents[tierIndex];
      context.textAlign = "center";
      context.font = "900 38px system-ui";
      context.fillText("◆".repeat(boss.shield) + "   " + boss.name, canvas.width / 2, canvas.height - 24, canvas.width - 32);
      return;
    }
    artwork.then(() => {
      const loaded = portraits.get(boss.art);
      if (loaded && canvas.dataset.boss === boss.id) paintImage(context, loaded, .3);
    });
  }

  function heirPortrait(canvas, profile) {
    const context = canvas.getContext("2d");
    const colors = { grog: "#ec865a", vex: "#dc70b9", catnip: "#9cd47a", turbo: "#6fe1ec", chrome: "#aaa7ff", nova: "#ffe581" };
    const color = colors[profile.id];
    context.fillStyle = "#160c2d";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.translate(0, 20);
    if (profile.id === "catnip") {
      context.fillStyle = "#392a47";
      context.fillRect(0, -20, 160, 112);
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(38, -10, 84, 84);
      context.fillStyle = color;
      context.font = "64px system-ui";
      context.textAlign = "center";
      context.fillText("🐱", 80, 57);
      context.fillRect(58, 64, 44, 3);
    } else {
      drawFace(context, color, false, profile.era, true);
      context.fillStyle = color;
      const crests = { grog: "◆", vex: "♜", turbo: "◈", chrome: "♫", nova: "✦" };
      context.font = "900 20px system-ui";
      context.textAlign = "center";
      context.fillText(crests[profile.id], 80, -3);
      context.fillRect(31, 81, 98, 2);
    }
    context.restore();
    const slot = window.NEON_DATA.TIERS[profile.era].overlord;
    if (slot && profile.id !== "catnip") {
      artwork.then(() => {
        const image = portraits.get(slot);
        if (image) paintImage(context, image);
      });
    }
  }

  function dismiss() {
    clearTimeout(hideTimer);
    if (overlay.hidePopover && overlay.matches(":popover-open")) overlay.hidePopover();
    overlay.hidden = true;
    overlay.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  }

  function show({ id, boss, tierIndex, words: customWords, recipe }) {
    const isChallenge = id === "cutin_boss_challenge";
    const isVictory = id === "cutin_boss_victory";
    const words = {
      cutin_overdrive: "HYPER COMBO!!",
      cutin_first_claim: "TURF CLAIMED!!",
      cutin_crew_rising: "CREW RISING!!",
      cutin_district_ready: "BLOCK LOCKED!!",
      cutin_super_move: customWords,
      cutin_combo: customWords,
      cutin_fusion: "🧬 FUSED!!",
      cutin_boss_challenge: boss?.quote,
      cutin_boss_victory: boss?.rank === 2 ? "SYNDICATE CRUSHED!!" : "BOSS KNOCKOUT!!",
      cutin_timeline_takeover: "TIMELINE TAKEOVER!!",
    };
    if (!words[id]) return;
    dismiss();
    const accent = boss ? accents[tierIndex] || accents[0] : id === "cutin_overdrive" ? "#00f5ff" : "#b6ff00";
    overlay.style.setProperty("--cutin-accent", recipe ? "#ffd86c" : accent);
    overlay.querySelector(".fusion-badge")?.remove();
    if (recipe) {
      const badge = window.NEON_FUSION.badge(recipe);
      badge.classList.add("fusion-cutin-badge");
      lettering.before(badge);
    }
    overlay.classList.toggle("cutin-hyper", id === "cutin_overdrive");
    overlay.classList.toggle("cutin-quote", isChallenge);
    overlay.classList.toggle("cutin-victory", isVictory);
    lettering.textContent = words[id];
    const image = eventCards.get(id) || (isChallenge ? portraits.get(boss?.art) :
      portraits.get(window.NEON_DATA.TIERS[tierIndex].overlord) || portraits.get("player_overlord"));
    if (image) paintImage(ctx, image);
    else drawFace(ctx, accent, isChallenge, tierIndex);
    (typeof overlay.showPopover !== "function" && modal.open ? modal : cabinet).append(overlay);
    overlay.hidden = false;
    overlay.showPopover?.();
    impact(overlay, "cutin-impact", 70);
    hideTimer = setTimeout(dismiss, id === "cutin_super_move" ? 680 : isChallenge ? 850 : 1040);
  }

  function bossHit(finisher) {
    if (movement.matches) return;
    shake?.cancel();
    const force = finisher ? 9 : 4;
    shake = modal.animate([
      { transform: "translate(0)" }, { transform: "translate(" + force + "px, -2px)" },
      { transform: "translate(-" + force + "px, 2px)" }, { transform: "translate(0)" },
    ], { duration: finisher ? 80 : 115 });
    if (finisher) impact(modal, "boss-impact", 70);
  }

  function bossImpact(words, kind) {
    clearTimeout(impactTimer);
    impactWord.hidden = false;
    impactWord.textContent = words;
    impactWord.dataset.kind = kind;
    impactWord.getAnimations().forEach(animation => animation.cancel());
    if (!movement.matches) {
      impactWord.animate([
        { transform: "translate(-50%, -50%) scale(.72) rotate(-9deg)" },
        { transform: "translate(-50%, -50%) scale(1.07) rotate(-5deg)", offset: .23 },
        { transform: "translate(-50%, -57%) scale(1) rotate(-5deg)", opacity: 1, offset: .76 },
        { transform: "translate(-50%, -83%) rotate(-8deg)", opacity: 0 },
      ], { duration: 720 });
    }
    impactTimer = setTimeout(() => { impactWord.hidden = true; }, 715);
  }

  function duelImpact(parry, phaseTwo = false) {
    duelFlash?.cancel();
    const glow = parry ? "#53faff" : phaseTwo ? "#ff8f1f" : "#ff234f";
    duelFlash = modal.animate([
      { boxShadow: "inset 0 0 65px 8px " + glow + ", 0 0 32px " + glow },
      { boxShadow: "inset 0 0 0 transparent, 0 0 0 transparent" },
    ], { duration: 360, easing: "ease-out" });
    if (parry) impact(modal, "parry-flash", 90);
    bossHit(phaseTwo && !parry);
  }

  function hqHit() {
    hqFlash?.cancel();
    hqFlash = siegeFlash.animate([{ opacity: .74 }, { opacity: 0 }], {
      duration: 290, easing: "ease-out",
    });
    if (movement.matches) return;
    hqShake?.cancel();
    hqShake = stage.animate([
      { transform: "translateX(0)" },
      { transform: "translate(-5px, 2px)" },
      { transform: "translate(4px, -1px)" },
      { transform: "translateX(0)" },
    ], { duration: 170 });
  }

  window.addEventListener("neon:cutin", event => show(event.detail));
  window.NEON_ANIME_FX = { bossHit, bossImpact, hqHit, duelImpact, dismiss, portrait, heirPortrait };
})();
