(() => {
  "use strict";

  let context;
  let master;
  let impactNoise;
  let muted = false;
  const assets = window.NEON_ASSETS;
  const samplesByName = new Map();
  const slots = {
    sfx_cash: ["cashChime", "marketBuy", "marketSellProfit"],
    sfx_alarm: ["pagerAlert"],
    sfx_punch: ["bossHit", "tapHustle"],
    sfx_powerup: ["overdriveStart", "tierUp"],
    sfx_door: ["venueClaim"],
    sfx_crowd: ["bossDefeat"],
  };

  async function loadSamples() {
    const manifest = await assets.audio;
    for (const slot of Array.isArray(manifest.sfx) ? manifest.sfx : []) {
      const targets = slots[slot.id];
      const candidates = assets.localPaths ? assets.localPaths(slot) : [assets.localPath(slot)].filter(Boolean);
      if (!candidates.length || !targets) continue;
      (async () => {
        for (const url of candidates) {
          const buffer = await assets.decode(context, url);
          if (buffer) {
            for (const name of targets) samplesByName.set(name, buffer);
            break;
          }
        }
      })();
    }
  }

  function unlock(event) {
    if (muted || (event && !event.isTrusted)) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = .32;
        master.connect(context.destination);
        impactNoise = context.createBuffer(1, Math.ceil(context.sampleRate * .09), context.sampleRate);
        loadSamples();
        const samples = impactNoise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (context.state !== "running") context.resume().catch(() => {});
    } catch {
      // Gameplay works on browsers without usable audio output.
    }
  }

  function setMuted(value) {
    muted = value;
    if (master) master.gain.setValueAtTime(value ? 0 : .32, context.currentTime);
  }

  function envelope(start, duration, peak) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(.001, start);
    gain.gain.linearRampToValueAtTime(peak, start + .005);
    gain.gain.exponentialRampToValueAtTime(.001, start + duration);
    gain.connect(master);
    return gain;
  }

  function tone(from, to, duration, type = "square", delay = 0, peak = .15) {
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    const gain = envelope(start, duration, peak);
    osc.connect(gain);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(start);
    osc.stop(start + duration);
  }

  function melody(notes, step, type = "square") {
    notes.forEach((note, index) => tone(note, note, step * 1.45, type, index * step, .12));
  }

  function comicPunch() {
    const now = context.currentTime;
    const noise = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = envelope(now, .07, .24);
    filter.type = "bandpass";
    filter.frequency.value = 1750;
    noise.buffer = impactNoise;
    noise.connect(filter).connect(gain);
    noise.onended = () => { noise.disconnect(); filter.disconnect(); gain.disconnect(); };
    noise.start(now);
    tone(160, 48, .09, "triangle", 0, .25);
    tone(680, 204, .043, "square", .013, .09);
  }

  function registerChime() {
    tone(410, 170, .035, "square", 0, .11);
    tone(280, 140, .045, "triangle", .033, .14);
    tone(1320, 1320, .17, "sine", .06, .24);
    tone(1760, 1760, .23, "triangle", .115, .14);
  }

  const horns = [
    ["triangle", 146, 196, 294], ["sawtooth", 196, 294, 392], ["square", 220, 330, 440],
    ["sine", 294, 440, 587], ["sawtooth", 294, 440, 587],
  ];
  const sounds = {
    comicPunch,
    rallyHorn(era = 0) {
      const [wave, low, mid, high] = horns[era];
      tone(low * .9, low, .16, wave, 0, .18);
      tone(mid, era === 3 ? mid * 1.4 : mid, .15, wave, .1, .14);
      tone(high, high, .27, wave, .22, .12);
      if (era === 4) tone(low, low, .31, "triangle", .21, .17);
    },
    tapHustle() {
      tone(185, 92, .09);
      tone(480, 360, .045, "triangle", 0, .17);
    },
    venueClaim: () => melody([392, 523, 698, 1046, 1397], .068, "triangle"),
    cashChime: registerChime,
    marketBuy: () => melody([290, 440, 587], .043, "triangle"),
    marketSellProfit: () => melody([392, 494, 587, 784, 988, 1175, 1568], .061),
    pagerAlert: () => {
      tone(1560, 1560, .095);
      tone(1560, 1560, .12, "square", .15);
    },
    overdriveStart: () => {
      tone(105, 1470, .33, "sawtooth", 0, .16);
      tone(74, 37, .31, "triangle", .19, .36);
      melody([392, 587, 784, 1046], .075, "triangle");
    },
    bossHit: comicPunch,
    bossDefeat: () => {
      melody([262, 392, 523, 659, 784, 1046], .087);
      tone(131, 131, .52, "triangle", .09, .24);
    },
    tierUp: () => melody([523, 659, 784, 1046], .087, "triangle"),
  };

  window.NEON_SFX = { unlock, setMuted };
  for (const [name, play] of Object.entries(sounds)) {
    window.NEON_SFX[name] = era => {
      if (muted || context?.state !== "running") return;
      const buffer = samplesByName.get(name);
      const layered = name === "cashChime" || name === "bossHit";
      if (layered) play(era);
      if (!buffer) {
        if (!layered) play(era);
        return;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(master);
      source.onended = () => source.disconnect();
      source.start();
    };
  }
  for (const type of ["pointerup", "touchend", "keydown", "click"]) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
})();
