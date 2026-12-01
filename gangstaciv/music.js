(() => {
  "use strict";

  const assets = window.NEON_ASSETS;
  const BPM = 96;
  const STEP = 60 / BPM / 4;
  // Sixteenth-note offset, MIDI pitch, and note length. Every arrangement plays this score.
  const hook = [
    [[0,74,3],[3,77,2],[6,79,3],[10,81,4],[15,77,1]],
    [[0,74,3],[4,72,3],[7,69,4],[12,72,2],[14,74,2]],
    [[0,74,3],[3,77,2],[6,79,3],[10,81,4],[15,84,1]],
    [[0,81,3],[4,79,3],[8,77,5],[14,72,2]],
    [[0,74,3],[3,77,2],[6,79,3],[10,81,4],[15,77,1]],
    [[0,74,3],[4,72,3],[7,69,4],[12,72,2],[14,74,2]],
    [[0,84,3],[4,81,3],[7,79,3],[11,77,3],[15,72,1]],
    [[0,74,5],[6,69,3],[10,72,2],[13,74,2]],
  ];
  const call = [[0,38,3],[5,38,2],[8,45,3],[12,41,2],[15,36,1]];
  const responses = [
    [[1,38,3],[6,48,2],[9,45,2],[12,36,2],[14,38,2]],
    [[1,41,3],[6,48,2],[9,45,2],[12,43,3]],
    [[1,38,3],[6,48,2],[9,45,2],[12,36,2],[14,38,2]],
    [[1,38,4],[8,33,3],[12,36,2],[14,38,2]],
  ];
  const instruments = [
    { wave: "sine", octave: 0, cutoff: 2800, bass: "triangle", kick: 110, snare: 490, hat: 4300 },
    { wave: "sawtooth", octave: 0, cutoff: 2100, bass: "triangle", kick: 132, snare: 850, hat: 5300 },
    { wave: "sine", octave: 12, cutoff: 3900, bass: "sawtooth", kick: 160, snare: 1200, hat: 6200 },
    { wave: "square", octave: 0, cutoff: 2250, bass: "sine", kick: 129, snare: 1850, hat: 7800 },
    { wave: "sawtooth", octave: 0, cutoff: 2800, bass: "triangle", kick: 152, snare: 960, hat: 6100 },
  ];
  const chords = [[50,53,57], [48,52,55], [53,57,60], [48,52,55]];
  const eraMusicDefaults = ["bgm_stone", "bgm_medieval", "bgm_streets", "bgm_lunar", "bgm_galactic"];
  const studioTracks = window.NEON_DATA.TIERS.map((tier, idx) => tier.music || eraMusicDefaults[idx] || "bgm_streets");
  const tracks = new Map();
  let context;
  let output;
  let bossDrive;
  let noise;
  let timer;
  let source;
  let activeBuffer;
  let next = 0;
  let beat = 0;
  let enabled = true;
  let mode = "streets";
  let turbo = false;
  const turboRate = 1.055;
  let era = 0;
  let studio = true;
  let studioLoading = false;
  let previousLead;
  let soundingFlip;

  const frequency = note => 440 * 2 ** ((note - 69) / 12);

  function shape(input, time, duration, volume, cutoff, type = "lowpass", attack = .008, destination = output) {
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    input.connect(filter).connect(gain).connect(destination);
    input.onended = () => { input.disconnect(); filter.disconnect(); gain.disconnect(); };
    input.start(time);
    input.stop(time + duration + .008);
  }

  function tone(time, duration, volume, from, to, wave, filter, attack, glide = duration, destination = output) {
    const osc = context.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + glide);
    shape(osc, time, duration, volume, filter, "lowpass", attack, destination);
  }

  function percussion(time, duration, volume, cutoff) {
    const hit = context.createBufferSource();
    hit.buffer = noise;
    shape(hit, time, duration, volume, cutoff, "highpass");
  }

  function note(time, pitch, duration, volume, wave, cutoff, attack) {
    const hz = frequency(pitch);
    tone(time, duration, volume, hz, hz, wave, cutoff, attack);
  }

  function lead(time, event, beatLength, voice, boss) {
    const [, pitch, length] = event;
    const hz = frequency(pitch + (boss ? 0 : voice.octave));
    const duration = length * beatLength * .92;
    if (boss) {
      tone(time, duration, .11, hz, hz, "sawtooth", 4100, .008, duration, bossDrive);
      note(time, pitch - 12, duration, .11, "square", 1800);
    } else if (era === 0) {
      tone(time, duration, .21, hz, hz, voice.wave, voice.cutoff, .027);
      note(time, pitch + 12, .085, .12, "triangle", 3600);
    } else if (era === 1) {
      note(time, pitch, duration * .8, .18, voice.wave, voice.cutoff);
      note(time, pitch + 12, .09, .09, "triangle", 3300);
    } else if (era === 2) {
      tone(time, duration, .24, previousLead ?? hz, hz, voice.wave, voice.cutoff, .017, .055);
      tone(time, duration * .83, .075, hz, hz * 1.006, "triangle", 3700);
      previousLead = hz;
    } else if (era === 3) {
      note(time, pitch, duration, .13, voice.wave, voice.cutoff);
      note(time + beatLength * 1.5, pitch + 12, duration * .65, .043, "sine", 3800);
    } else {
      note(time, pitch, duration, .17, voice.wave, voice.cutoff, .036);
      note(time, pitch - 12, duration, .10, "triangle", 1700, .023);
    }
  }

  function step(time, number, beatLength) {
    const tick = number % 16;
    const bar = Math.floor(number / 16) % hook.length;
    const boss = mode === "boss";
    const voice = instruments[era];
    const chord = chords[bar % chords.length];
    if (tick === 0 || tick === 7 || tick === 10 || tick === 14 && (boss || era === 4)) {
      tone(time, boss ? .12 : era === 0 ? .29 : .20, .59, voice.kick, era === 0 ? 35 : 42, "sine", 1300);
    }
    if (tick % 8 === 4) {
      percussion(time, boss ? .08 : .13, .24, voice.snare);
      tone(time, .12, .21, era < 2 ? 133 : 205, 76, "triangle", 1600);
    }
    if (tick % 2 === 0 || tick === 13 || boss || turbo) {
      percussion(time, tick === 6 ? .11 : .045, tick % 4 === 2 ? .125 : .063, voice.hat);
    }

    const bass = (bar % 2 ? responses[bar >> 1] : call).find(event => event[0] === tick);
    if (bass) {
      const [, pitch, length] = bass;
      note(time, pitch, length * beatLength * .84, .27, boss ? "sawtooth" : voice.bass, boss ? 1450 : era === 2 ? 950 : 480);
      if (era === 2 && !boss) note(time, pitch + 12, .05, .1, "square", 1500);
      if (era === 1 && !boss) note(time, pitch + 12, .14, .09, "triangle", 2500);
    }
    const melody = hook[bar].find(event => event[0] === tick);
    if (melody) lead(time, melody, beatLength, voice, boss);
    if (!boss && era === 3 && tick % 2 === 1) {
      note(time, chord[(tick >> 1) % 3] + 24, .19, .047, "triangle", 3300);
    }
    if (!boss && era === 4 && tick % 8 === 0) {
      for (const pitch of chord) note(time, pitch + 12, 8 * beatLength, .065, "triangle", 1480, .19);
    }
  }

  function schedule() {
    if (!enabled || source || context.state !== "running") return;
    const beatLength = STEP / (mode === "boss" ? 2 : 1) / (turbo ? turboRate : 1);
    if (next < context.currentTime) next = context.currentTime + .025;
    while (next < context.currentTime + .12) {
      const swing = beat % 2 ? beatLength * .14 : 0;
      step(next + swing, beat++, beatLength);
      next += beatLength;
    }
  }

  function refresh() {
    if (!context || context.state !== "running") return;
    const flip = mode === "boss" ? "boss" : era;
    if (flip !== soundingFlip) {
      beat = 0;
      previousLead = undefined;
      soundingFlip = flip;
    }
    if (studio && enabled && !studioLoading) {
      studioLoading = true;
      loadTracks();
    }
    const buffer = enabled && studio ? tracks.get(mode === "boss" ? "bgm_boss" : studioTracks[era]) : undefined;
    if (buffer !== activeBuffer) {
      if (source) {
        source.stop();
        source.disconnect();
        source = null;
      }
      activeBuffer = buffer;
      if (buffer) {
        source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(output);
        source.start();
      }
    }
    if (source) source.playbackRate.setTargetAtTime(turbo ? turboRate : 1, context.currentTime, .1);
    output.gain.setTargetAtTime(enabled ? (studio && source ? .32 : mode === "streets" && !turbo ? .27 : .30) : 0, context.currentTime, .025);
    if (enabled && !source && !timer) {
      next = context.currentTime + .03;
      timer = setInterval(schedule, 34);
      schedule();
    } else if ((!enabled || source) && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  async function loadTracks() {
    const manifest = await assets.audio;
    for (const slot of Array.isArray(manifest.music) ? manifest.music : []) {
      const candidates = assets.localPaths ? assets.localPaths(slot) : [assets.localPath(slot)].filter(Boolean);
      if (!candidates.length) continue;
      (async () => {
        for (const url of candidates) {
          const buffer = await assets.decode(context, url);
          if (buffer) {
            tracks.set(slot.id, buffer);
            refresh();
            break;
          }
        }
      })();
    }
  }

  function unlock(event) {
    if (!enabled || (event && !event.isTrusted)) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        output = context.createGain();
        output.gain.value = 0;
        output.connect(context.destination);
        bossDrive = context.createWaveShaper();
        bossDrive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 6));
        bossDrive.oversample = "2x";
        bossDrive.connect(output);
        noise = context.createBuffer(1, Math.ceil(context.sampleRate * .17), context.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (context.state === "running") refresh();
      else context.resume().then(refresh).catch(() => {});
    } catch {
      // Audio output is optional.
    }
  }

  function setEnabled(value) {
    if (value === enabled) return;
    enabled = value;
    refresh();
  }

  function setMode(value, eraIndex, overdrive = value === "overdrive") {
    if (value === mode && eraIndex === era && turbo === overdrive) return;
    mode = value;
    turbo = overdrive;
    era = eraIndex;
    refresh();
  }

  function setStudio(value) {
    if (studio === value) return;
    studio = value;
    refresh();
  }

  window.NEON_MUSIC = { unlock, setEnabled, setMode, setStudio };
  for (const type of ["pointerup", "touchend", "keydown", "click"]) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
})();
