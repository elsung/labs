(() => {
  "use strict";

  async function manifest(path) {
    if (!/^https?:$/.test(location.protocol)) return {};
    try {
      const response = await fetch(path);
      const data = response.ok ? await response.json() : null;
      return data && typeof data === "object" ? data : {};
    } catch {
      return {};
    }
  }

  function localPaths(slot) {
    if (slot?.present !== true) return [];
    const raw = [];
    if (slot.path) raw.push(slot.path);
    if (Array.isArray(slot.paths)) {
      for (const p of slot.paths) {
        if (p && !raw.includes(p)) raw.push(p);
      }
    }
    const out = [];
    for (const p of raw) {
      try {
        const url = new URL(p, location.href);
        if (url.origin === location.origin) out.push(url.href);
      } catch {}
    }
    return out;
  }

  function localPath(slot) {
    return localPaths(slot)[0] || null;
  }

  const images = new Map();
  async function loadImage(slot) {
    for (const url of localPaths(slot)) {
      if (!images.has(url)) {
        images.set(url, new Promise(resolve => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => resolve(null);
          image.src = url;
        }));
      }
      const image = await images.get(url);
      if (image) return image;
    }
    return null;
  }

  async function decode(context, url) {
    try {
      const response = await fetch(url);
      return response.ok ? await context.decodeAudioData(await response.arrayBuffer()) : null;
    } catch {
      return null;
    }
  }

  const chibi = '<path fill="#40244f" d="M39 79 31 51 43 29 90 25 105 45 94 82 105 109H28z"/><path fill="#ffd5a6" d="M43 57h47v22Q66 109 43 79z"/><path fill="#ff6398" d="M32 57 39 36 62 26 91 34 101 50 76 47 60 57z"/>';
  const faces = {
    smirk: '<path fill="none" d="m49 68 9 2m15 0 9-4M60 82q11 5 17-2"/>',
    hyped: '<path fill="#faff79" stroke-width="2" d="m54 60 3 5 6 2-6 3-3 6-3-6-6-3 6-2zm24 0 3 5 6 2-6 3-3 6-3-6-6-3 6-2z"/><path fill="#ff6398" d="M60 79h16q-7 17-16 0z"/>',
    worried: '<path fill="none" d="m49 69 9-4m15 0 9 4M61 84q7-9 14 0"/><path fill="#5af3ff" d="M99 60q14 21 0 21-11 0 0-21z"/>',
    panic: '<path fill="none" d="m49 63 10 10m0-10-10 10m24-10 10 10m0-10-10 10M61 85h13"/>',
  };
  const stickerArt = {
    tag_bass: ["#ff79ba", "BASS", '<path fill="#382150" d="m46 24 48 7-9 62-49-7z"/><circle fill="#ff79ba" cx="65" cy="62" r="15"/><circle fill="#fff5dc" cx="65" cy="62" r="6"/><path fill="none" d="m28 42-7 10 5 9-7 11m86-32 6 10-5 9 7 11"/>'],
    tag_chrome: ["#70efff", "CHROME", '<path fill="#b4c2e6" d="m44 37 22-13 22 13 10 20-11 23-21 13-23-13-9-23z"/><path fill="#74f4ff" d="m54 43 25 2 6 18-19 14-18-13z"/><path fill="white" stroke-width="2" d="m64 50 7 6 8 3-9 3-5 8-4-8-9-4 9-2z"/>'],
    tag_heat: ["#ff986a", "HEAT", '<path fill="#ff557f" d="M62 22q7 15 4 26 12-2 16-14 16 26 11 40-9 25-33 21-31-5-24-31 3-11 11-18 1 13 7 14 12-14 8-38z"/><path fill="#fff17c" d="M65 62q2 12 11 14 2 15-12 15-16-1-13-12 2-7 14-17z"/>'],
    tag_hustle: ["#dfff66", "HUSTLE", '<path fill="#56d29a" d="m28 50 60-19 17 36-60 20z"/><path fill="#a7efaa" d="m32 58 60-18 13 33-60 20z"/><circle fill="#fff9c7" cx="69" cy="66" r="13"/><path fill="none" stroke-width="2.5" d="M73 59q-12-5-11 3 0 4 8 4 9 3 2 7-4 3-10-1m6-17-2 22"/>'],
    tag_swarm: ["#ffe170", "SWARM", '<path fill="#ff9fdb" d="m32 43 19 12 18-14 13 22-12 24-27-2-13-17zm45-14 12 9 14-8 7 16-9 12-16-2-10-10z"/><path fill="#fff4d6" d="m43 67 11-4 13 4-7 9H49zm41-22 8-3 9 3-5 7h-7z"/>'],
    tag_void: ["#c6a5ff", "VOID", '<path fill="#432767" d="M31 60q11-23 35-24 23 0 37 24-13 25-37 25-24-1-35-25z"/><path fill="#fff5e9" d="M44 60q22-27 44 0-22 28-44 0z"/><path fill="#a16aff" d="m66 46 10 14-10 14-10-14z"/><path fill="none" d="M66 21v9m0 60v9M25 48l-9-5m90 0 9-5"/>'],
    sticker_mecha_cat: ["#70efff", "", '<path fill="#ac91ef" d="m29 58 2-29 23 13h22l23-13 4 28 5 19-17 23H42L24 78z"/><path fill="#242041" d="m36 58 60-1 1 18-11 11H46L35 75z"/><path fill="#7affef" stroke-width="2" d="m44 65 12 2-2 7-10-2zm43 0-12 2 2 7 10-2z"/><path fill="#ff80ab" d="m60 77 6 4 6-4z"/><path fill="none" d="M24 72 13 66m14 14-15 2m94-11 11-6m-13 15 16 2"/>'],
    sticker_lowrider: ["#ff79ba", "", '<path fill="#be63ed" d="m17 78 5-15 22-6 16-13 24 1 15 14 16 8 1 14-19 5H35z"/><path fill="#9cf7ff" d="m51 59 13-11 17 1 11 12z"/><circle fill="#332545" cx="39" cy="82" r="11"/><circle fill="#332545" cx="94" cy="82" r="11"/><circle fill="#fff5dc" cx="39" cy="82" r="4"/><circle fill="#fff5dc" cx="94" cy="82" r="4"/><path fill="none" d="m23 68 12 1m66-1 10 4M54 74l22-5"/>'],
    sticker_chibi_gang: ["#ffd76a", "", chibi + faces.smirk + '<path fill="#f8ff8e" stroke-width="2.5" d="m23 69 4 8 9 3-9 3-4 9-3-9-8-3 8-3zm86-26 3 6 8 3-8 3-3 7-3-7-7-3 7-3z"/>'],
    sticker_crown_skull: ["#c8a3ff", "", '<path fill="#fff2dc" d="M34 69q0-23 31-25 32 1 33 26 1 14-17 19l-2 12H51l-2-12q-16-5-15-20z"/><path fill="#ffda66" d="m41 52-5-24 18 10 11-17 11 16 18-9-6 24-22-3z"/><path fill="#231737" d="m46 65 13 3-3 10-10-3zm26 3 13-3v10l-11 3z"/><path fill="none" d="M61 91v9m10-9v9"/>'],
    crew_lookout: ["#dfff66", "", '<path fill="#4b335d" d="M25 92q7-28 41-27 32 0 42 26l-13 12H36z"/><path fill="#ffb791" d="M39 53q1-19 26-19 27 0 28 23l-5 17-17 12-17-6-11-15z"/><path fill="#ff528e" d="M32 47q12-28 48-20 14 5 19 23l-29-1-16 9-23-3z"/><path fill="#24203e" d="m33 52 28 4 7 8-7 12-22-5-6-8zm37 4 24-5 7 7-5 13-22 5-6-10z"/><path fill="none" stroke="#a4f9ff" d="m39 61 13 2m27 1 13-3"/><path fill="none" d="m66 77 14-2"/>'],
    crew_hacker: ["#78efff", "", '<path fill="#c795ff" d="M28 91 38 49l15-24h27l19 19 8 44-15 13H40z"/><path fill="#222040" d="m45 54 12-14 23 1 13 16-6 29H54z"/><path fill="#76ffe2" d="m50 56 39-2-3 15-32 1z"/><path fill="none" stroke-width="2" d="m57 61 5 3-5 3m13-2h9"/><path fill="#ffca69" d="m77 86 24-15 10 16-23 15z"/><path fill="none" d="m24 52 9-7m64-9 10-6"/>'],
    crew_bouncer: ["#ff8cbb", "", '<path fill="#343455" d="M26 86 35 68l20-10h25l23 12 6 20-12 12H38z"/><path fill="#e59678" d="m49 41 12-13 21 2 10 16-7 22-13 9-18-9z"/><path fill="#222040" d="m47 48 44 1-6 11H54z"/><path fill="none" d="m63 65 15 1M43 78l44 15m7-15L50 93"/><path fill="#fff0dc" d="m70 80 7 4-3 13h-9l-3-13z"/><path fill="#ffea87" stroke-width="2" d="m106 36 3 6 7 2-7 3-3 7-3-7-7-3 7-2z"/>'],
    crew_bass_cannon: ["#ffa37a", "", '<path fill="#9274e2" d="m25 65 42-24 24 23-42 24-23-9z"/><path fill="#423153" d="m63 46 20-20 26 14 7 28-28 16-25-18z"/><ellipse fill="#ff86bf" cx="90" cy="53" rx="15" ry="18" transform="rotate(-29 90 53)"/><ellipse fill="#261837" cx="90" cy="53" rx="7" ry="9" transform="rotate(-29 90 53)"/><path fill="#fff5b9" d="m36 72-21 16 16-1-5 13 24-22z"/><path fill="none" d="m109 27 9-9m-3 16 10-3"/>'],
    item_turbotape: ["#ff90c9", "", '<path fill="#514373" d="m24 45 68-15 14 49-69 17z"/><path fill="#8df8f4" d="m34 51 53-13 6 24-52 13z"/><circle fill="#fff6df" cx="52" cy="60" r="7"/><circle fill="#fff6df" cx="77" cy="54" r="7"/><path fill="#ffbf63" d="m53 76 34-8 7 10-44 11z"/><path fill="none" d="m98 30 11-10m-5 17 13-2M29 91l-7 9"/>'],
    item_ramen: ["#ffda72", "", '<path fill="none" stroke="#fff7db" stroke-width="6" d="M52 56c-18-14 10-12 0-25s9-12 5-18m14 43c-16-15 11-13 1-27s10-11 6-17"/><path fill="none" d="M79 59l25-35M85 62l26-34"/><path fill="#fb719c" d="M29 63q8 35 23 36h28q17-4 25-36z"/><ellipse fill="#fce691" cx="67" cy="63" rx="38" ry="12"/><path fill="none" stroke-width="2" d="M43 66q5-11 12-2t13-2 10 0 14-4M49 82l5 5m28-5-4 6"/>'],
    item_tamagomech: ["#98ffcc", "", '<path fill="#fde9d4" d="M38 70c0-23 14-43 29-47 17 1 32 23 32 47 0 16-12 29-31 29S38 86 38 70z"/><path fill="#383455" d="M49 56h38v22H49z"/><path fill="none" stroke="#8fffe9" d="m54 63 6 4m19-5-6 5m-12 5h11"/><path fill="#c491ff" d="m41 65-16 4v16l16-4zm56 0 14 4v16l-14-4z"/><path fill="#ff709c" d="M62 88h12v6H62z"/><path fill="none" d="m68 23 2-10 12-1"/>'],
    item_chains: ["#ffe17c", "", '<path fill="none" stroke-width="12" d="M28 33q10 41 38 50 31-9 43-49"/><path fill="none" stroke="#ffae46" stroke-width="7" stroke-dasharray="4 6" d="M28 33q10 41 38 50 31-9 43-49"/><path fill="#ffca5f" d="m64 61 17 12-4 21-17 8-12-16 4-19z"/><path fill="#fff4ac" d="m64 68 9 8-3 13-9 5-6-10 3-11z"/><path fill="white" stroke-width="2" d="m96 68 4 7 7 2-7 3-4 7-3-7-7-3 7-2z"/>'],
    stamp_boss_warning: ["#ffb967", "BOSS AHEAD", '<path fill="#ff608a" d="m65 24 41 55H27z"/><path fill="#fff0b3" d="m65 38 25 34H40z"/><path fill="#382040" d="m62 48 8 1-2 13h-5zm0 18h7v5h-7z"/><path fill="none" d="m28 45-11-6m89 4 11-6m-62-9-5-9m29 9 5-9"/>'],
    stamp_dynasty_fallen: ["#ff98af", "GAME OVER", '<path fill="#fff4df" d="m33 56 3-17 24-13 24 3 15 17-1 18-15 12-3 12H50l-3-14-12-8z"/><path fill="none" stroke-width="5" d="m45 48 13 13m-1-14-12 14m28-14 13 12m-1-12-12 14m-8 10 5-4 3 5"/><path fill="#b16aea" d="m28 31 7-5 11 5-8 5zm75 0-7-5-9 4 7 7z"/>'],
  };
  const stickerSlots = new Map();
  const stickerFallbacks = new Map();
  const art = manifest("assets/slots.json?v=16");
  const stickerPack = art.then(data => {
    for (const slot of data.stickers || []) stickerSlots.set(slot.id, slot);
  });

  function stickerFallback(id) {
    if (stickerFallbacks.has(id)) return stickerFallbacks.get(id);
    const expression = id.startsWith("mood_") && faces[id.slice(5)];
    const [color, label, drawing] = expression ? ["#ffdb73", "", chibi + expression] :
      stickerArt[id] || stickerArt.sticker_chibi_gang;
    const edge = "M10 72 17 55 12 40 31 35 36 17 56 22 70 10 84 24 106 20 108 38 124 49 115 65 124 84 104 91 97 109 77 106 60 118 46 107 27 109 23 93 9 87z";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 134 128">
      <defs><pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.15" fill="#20132b" opacity=".31"/></pattern></defs>
      <g stroke-linejoin="round"><path d="${edge}" fill="${color}" stroke="#fff9ef" stroke-width="11"/>
      <path d="${edge}" fill="url(#dots)" stroke="#20132b" stroke-width="2.7"/></g>
      <g stroke="#20132b" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${drawing}</g>
      ${label ? `<g transform="rotate(-7 66 94)"><path d="M22 83h91l-7 20H17z" fill="#20132b" stroke="#fff9ef" stroke-width="2"/><text x="65" y="98" fill="#fff9ef" font-family="system-ui,sans-serif" font-style="italic" font-weight="900" font-size="15" text-anchor="middle">${label}</text></g>` : ""}
      </svg>`;
    const url = "data:image/svg+xml," + encodeURIComponent(svg);
    stickerFallbacks.set(id, url);
    return url;
  }

  function stickerUrl(id) {
    return localPath(stickerSlots.get(id)) || stickerFallback(id);
  }

  function setSticker(image, id) {
    if (image.dataset.sticker === id) return;
    image.dataset.sticker = id;
    const fallback = stickerFallback(id);
    image.onerror = () => { if (image.src !== fallback) image.src = fallback; };
    image.src = fallback;
    stickerPack.then(async () => {
      const loaded = await loadImage(stickerSlots.get(id));
      if (loaded && image.dataset.sticker === id) image.src = loaded.src;
    });
  }

  function sticker(id, className = "") {
    const image = new Image();
    image.alt = "";
    image.className = "sticker " + className;
    setSticker(image, id);
    return image;
  }

  for (const image of document.querySelectorAll("[data-sticker-id]")) {
    setSticker(image, image.dataset.stickerId);
  }

  window.NEON_ASSETS = {
    localPath, localPaths, loadImage, decode, stickerUrl, setSticker, sticker,
    audio: manifest("assets/audio_manifest.json?v=16"),
    art,
  };
})();
