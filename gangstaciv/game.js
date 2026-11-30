
(() => {
  "use strict";

  const { TIERS, DISTRICTS, CREW, UPGRADES, CONTRABAND, PAGER_HEADLINES, PASSIVE_HYPE_PER_SECOND, CREW_NAMES, HEIRS, DYNASTY_TECH, MARKET_DEMAND } = window.NEON_DATA;
  const world = window.NEON_WORLD;
  const audio = window.NEON_SFX;
  const music = window.NEON_MUSIC;
  const anime = window.NEON_ANIME_FX;
  const chaosRules = window.NEON_CHAOS;
  const skillRules = window.NEON_SKILLS;
  const { has, maxHp } = skillRules;
  const dilemmaRules = window.NEON_DILEMMAS;
  const dripRules = window.NEON_DRIP;
  const SAVE_KEY = "neon_turf_199x_v8";
  const V7_SAVE = "neon_turf_199x_v6";
  const V5_SAVE = "neon_turf_199x_v5";
  const V4_SAVE = "neon_turf_199x_v4";
  const FEATURES = ["crew", "chaos", "overdrive", "market", "heat"];
  const dynastyScreen = document.getElementById("dynasty-screen");
  const V3_SAVE = "neon_turf_199x_v3";
  const PREVIOUS_SAVE = "neon_turf_199x_v2";
  const LEGACY_SAVE = "neon_turf_199x_v1";
  const COST_GROWTH = 1.16;
  const MOVE_COOLDOWN_MS = 2400;
  const STAKES = [
    { label: "NORMAL", payout: 1, pressure: 1 },
    { label: "SPICY", payout: 2, pressure: 1.35 },
    { label: "WILD", payout: 4, pressure: 1.8 },
    { label: "OVERKILL", payout: 8, pressure: 2.4 },
  ];
  const COOL_OFF_SECONDS = 15;
  const crewStickers = ["crew_lookout", "sticker_lowrider", "crew_hacker", "sticker_mecha_cat",
    "crew_bouncer", "crew_bass_cannon", "sticker_crown_skull"];
  const upgradeStickers = ["item_chains", "sticker_lowrider", "item_turbotape", "tag_chrome",
    "tag_heat", "crew_hacker", "tag_bass", "sticker_crown_skull"];
  const moves = ["ORBITAL BASS DROP", "CREW SWARM", "CASH CANNON"];
  const $ = id => document.getElementById(id);
  const canvas = $("world");
  const bossModal = $("boss-modal");
  const rideModal = $("ride-modal");
  const fallenModal = $("fallen-modal");
  const moveButtons = [...document.querySelectorAll("[data-move]")];
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
  const modes = [...document.querySelectorAll("[data-mode]")];
  const stars = [...$("heat-stars").children];
  const mobile = matchMedia("(max-width: 899px)");
  const keys = new Set();
  const directions = new Set(["arrowleft", "arrowright", "a", "d"]);
  let state = load();
  let multipliers;
  let crewRates;
  let buyMode = "1";
  let round;
  let toastTimer;
  let rules;
  let revealAt = 0;
  let lastHeatBand = 0;
  let selectedTab = tabs[0];
  let ageTimer;
  let crewHighlightTimer;
  let heir;
  let avatarRequest = 0;

  const cabinet = $("cabinet");
  const pauseToggle = $("pause-toggle");
  let manualPause = false;
  let paused = false;
  let pausedAt;

  function syncPause() {
    paused = manualPause || cabinet.classList.contains("drawer-open") || Boolean(cabinet.querySelector("dialog[open]"));
    if (paused) pausedAt ??= Date.now();
    else if (pausedAt !== undefined) {
      if (state.loanDeadline) state.loanDeadline += Date.now() - pausedAt;
      pausedAt = undefined;
    }
    $("planning-badge").hidden = !paused;
    cabinet.classList.toggle("planning", paused);
    if (paused) keys.clear();
  }

  function togglePause() {
    manualPause = !manualPause;
    pauseToggle.textContent = manualPause ? "▶ PLAY" : "⏸ PAUSE";
    pauseToggle.setAttribute("aria-label", manualPause ? "Resume street" : "Pause street");
    syncPause();
  }

  new MutationObserver(syncPause).observe(cabinet, { subtree: true, attributes: true, attributeFilter: ["open"] });

  function initialState() {
    return {
      hqHp: 100, runClaims: 0, runLegacyRep: 0,
      cloutPoints: 0, skills: [], firstClaims: Array(5).fill(false), contested: Array(5).fill(false),
      pushDilemmas: Array(5).fill(false), dilemmaHistory: [], pendingDilemma: null,
      stakesLevel: 0, stakesCooldown: 0,
      feastTime: 0, jailbreakCooldown: 0, counterRaidCooldown: 0,
      cash: 0, totalCash: 0, clout: 0, tierIndex: 0,
      venueProgress: Array(5).fill(0), heat: 0, hype: 0, overdriveRemaining: 0,
      prestigeCount: 0, prestigeMult: 1,
      unlocks: Object.fromEntries(FEATURES.map(feature => [feature, false])),
      dynastyPhase: "first", expeditionStarted: false,
      legacyRep: 0, tech: [], heir: null, heirChoices: [], freeRerolls: 0,
      crewCounts: Object.fromEntries(CREW.map(unit => [unit.id, 0])),
      jailedCrew: Object.fromEntries(CREW.map(unit => [unit.id, 0])),
      ownedUpgrades: [],
      marketSpot: 0, marketDemand: Array(5).fill(MARKET_DEMAND),
      marketPrices: Object.fromEntries(CONTRABAND.map(item => [item.id, item.basePrice])),
      inventory: Object.fromEntries(CONTRABAND.map(item => [item.id, 0])),
      marketAvgPrices: Object.fromEntries(CONTRABAND.map(item => [item.id, 0])),
      stats: { taps: 0, recruits: 0, bossesDefeated: 0, overdrives: 0, claims: 0, bribes: 0, pickups: 0 },
      settings: { crt: true, muted: false, music: true, studio: true, ostDefaultV11b: true },
      bossHp: null, finalBossDefeated: false,
      chaosCredits: 0, staticCredits: 0, chaosDeals: [], chaosLevels: {}, chaosDraft: [], rerolls: 0, comboLog: [],
      districtTime: 0, purchaseTime: 0, catClock: 0, overdriveHold: false, fullHypeTime: 0,
      encoreCrash: 0, layCooldown: 0, layRemaining: 0,
      loanUsed: false, loanDue: 0, loanDeadline: 0, ride: null, bossDraft: false,
      drip: dripRules.restore(),
    };
  }

  function migrate(saved) {
    const oldGoals = [100, 350, 1100, 3500, 12000];
    const claimed = (Number(saved.turf) || 0) / oldGoals[saved.tierIndex] * 5 || 0;
    saved.venueProgress = Array.from({ length: 5 }, (_, i) => Math.min(1, Math.max(0, claimed - i)));
    // Keep purchases from the original save when their catalog entries were renamed.
    const aliases = {
      club_bouncer: "bureaucrat_enforcer",
      galactic_raid_drone: "galactic_tax_drone",
      laser_gold_chains: "unpermitted_lawn_gnome",
      vip_club_passes: "sunset_scream_paint",
    };
    for (const group of ["crewCounts", "marketPrices", "inventory", "marketAvgPrices"]) {
      if (!saved[group] || typeof saved[group] !== "object") continue;
      for (const [id, oldId] of Object.entries(aliases)) saved[group][id] = saved[group][oldId];
    }
    if (Array.isArray(saved.ownedUpgrades) && saved.ownedUpgrades.includes("cosmic_hoa_charter")) saved.ownedUpgrades.push("galactic_syndicate_crown");
    return saved;
  }

  function load() {
    const result = initialState();
    try {
      const latest = localStorage.getItem(SAVE_KEY);
      const current = latest ?? localStorage.getItem(V7_SAVE) ?? localStorage.getItem(V5_SAVE);
      const v4 = localStorage.getItem(V4_SAVE);
      const previous = current ?? v4 ?? localStorage.getItem(V3_SAVE) ?? localStorage.getItem(PREVIOUS_SAVE);
      const saved = JSON.parse(previous ?? localStorage.getItem(LEGACY_SAVE));
      if (!saved || typeof saved !== "object") return result;
      if (previous === null) migrate(saved);
      for (const [key, value] of Object.entries(result)) {
        if (typeof value === "number" && Number.isFinite(saved[key]) && saved[key] >= 0) result[key] = saved[key];
      }
      for (const key of ["crewCounts", "jailedCrew", "marketPrices", "inventory", "stats"]) {
        for (const item of Object.keys(result[key])) {
          const number = saved[key]?.[item];
          if (!Number.isFinite(number) || number < 0) continue;
          const capped = Math.min(number, key === "jailedCrew" ? 4800 - result.crewCounts[item] : key === "crewCounts" ? 4800 : Number.MAX_SAFE_INTEGER);
          result[key][item] = key === "marketPrices" ? capped : Math.floor(capped);
        }
      }
      for (const key of Object.keys(result.settings)) {
        if (typeof saved.settings?.[key] === "boolean") result.settings[key] = saved.settings[key];
      }
      if (!saved.settings?.ostDefaultV11b) {
        result.settings.studio = true;
        result.settings.ostDefaultV11b = true;
      }
      if (Array.isArray(saved.ownedUpgrades)) {
        result.ownedUpgrades = UPGRADES.filter(item => saved.ownedUpgrades.includes(item.id)).map(item => item.id);
      }
      result.tierIndex = Math.min(TIERS.length - 1, Math.floor(result.tierIndex));
      const activeTier = TIERS[result.tierIndex];
      result.venueProgress = result.venueProgress.map((value, i) => {
        const progress = saved.venueProgress?.[i];
        return Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : value;
      });
      result.prestigeCount = Math.floor(result.prestigeCount);
      result.prestigeMult = Math.max(1, result.prestigeMult);
      for (const item of CONTRABAND) {
        const id = item.id;
        result.marketPrices[id] = Math.max(1, Math.min(item.basePrice * 4.5, result.marketPrices[id]));
        if (!result.inventory[id]) continue;
        const average = saved.marketAvgPrices?.[id];
        result.marketAvgPrices[id] = Number.isFinite(average) && average >= 0
          ? average : item.basePrice * activeTier.incomeMult * result.prestigeMult;
      }
      for (const key of ["overdriveHold", "loanUsed", "bossDraft"]) result[key] = saved[key] === true;
      result.skills = skillRules.restore(saved.skills);
      result.chaosDeals = chaosRules.dealIds(saved.chaosDeals);
      result.chaosDeals = result.chaosDeals.slice(0, chaosRules.slots(result.chaosDeals, result));
      result.chaosLevels = Object.fromEntries(result.chaosDeals.map(id => [id,
        Math.max(1, Math.min(3, Math.floor(saved.chaosLevels?.[id]) || 1))]));
      result.comboLog = Array.isArray(saved.comboLog) ? [...new Set(saved.comboLog.filter(name =>
        ["ENDLESS DROP", "FIVE-STAR DIVIDEND", "CAT SINGULARITY", "STATIC CROWN"].includes(name)))] : [];
      result.chaosCredits = Math.floor(result.chaosCredits);
      result.staticCredits = Math.min(result.chaosCredits, Math.floor(result.staticCredits));
      if (current === null && v4 === null) {
        const owned = result.venueProgress.filter(value => value === 1).length;
        result.chaosCredits = Math.max(result.chaosCredits, Math.floor(owned / 2));
        // Older maps could be captured out of order. Preserve total progress on the new front.
        const total = result.venueProgress.reduce((sum, value) => sum + value, 0);
        result.venueProgress = result.venueProgress.map((_, i) => Math.max(0, Math.min(1, total - i)));
      }
      result.chaosDraft = result.chaosCredits ? chaosRules.dealIds(saved.chaosDraft).slice(0, 3) : [];
      if (result.chaosDraft.length < 2) result.chaosDraft = [];
      result.bossDraft = result.bossDraft && result.chaosCredits > 0;
      if (saved.ride && Number.isFinite(saved.ride.pot) && saved.ride.pot >= 0 &&
        Number.isInteger(saved.ride.flips) && saved.ride.flips >= 0 && saved.ride.flips <= 3) {
        result.ride = { pot: saved.ride.pot, flips: saved.ride.flips, lost: saved.ride.lost === true };
        if (Number.isFinite(saved.ride.rep) && saved.ride.rep > 0) result.ride.rep = saved.ride.rep;
      }
      const owned = result.venueProgress.filter(value => value === 1).length;
      result.contested = result.venueProgress.map((value, i) => value < 1 && saved.contested?.[i] === true);
      result.firstClaims = result.venueProgress.map((value, i) => value === 1 || result.contested[i] || saved.firstClaims?.[i] === true);
      result.stakesLevel = stakesUnlocked(result) ? Math.min(STAKES.length - 1, Math.floor(result.stakesLevel)) : 0;
      result.stakesCooldown = stakesUnlocked(result) ? Math.min(COOL_OFF_SECONDS, result.stakesCooldown) : 0;
      result.pushDilemmas = result.firstClaims.map((claimed, i) => claimed || saved.pushDilemmas?.[i] === true);
      result.dilemmaHistory = Array.isArray(saved.dilemmaHistory) ? saved.dilemmaHistory.filter(id => dilemmaRules.restore({ kind: "street", id })) : [];
      result.pendingDilemma = dilemmaRules.restore(saved.pendingDilemma);
      result.marketDemand = result.marketDemand.map((value, i) => Number.isInteger(saved.marketDemand?.[i])
        ? Math.max(0, Math.min(MARKET_DEMAND, saved.marketDemand[i])) : value);
      result.cloutPoints = Math.floor(result.cloutPoints);
      if (latest === null && saved.cloutPoints === undefined) {
        const bosses = result.tierIndex + Number(Boolean(result.ride || result.bossDraft || saved.finalBossDefeated));
        result.cloutPoints = result.tierIndex * 5 + owned + 2 * bosses;
      }
      const veteran = current === null || result.tierIndex > 0 || result.prestigeCount > 0;
      const thresholds = [1, 2, 3, 3, Infinity];
      FEATURES.forEach((feature, index) => {
        result.unlocks[feature] = veteran || saved.unlocks?.[feature] === true || owned >= thresholds[index];
      });
      result.hqHp = Math.min(maxHp(result), Math.round(result.hqHp));
      result.dynastyPhase = ["first", "choose", "playing", "fallen"].includes(saved.dynastyPhase) ? saved.dynastyPhase : "playing";
      if (result.dynastyPhase === "playing" && result.hqHp === 0) result.dynastyPhase = "fallen";
      if (!Number.isFinite(saved.runClaims) && result.dynastyPhase === "playing") result.runClaims = result.tierIndex * 5 + owned;
      result.expeditionStarted = veteran || saved.expeditionStarted === true || owned > 0;
      result.tech = Array.isArray(saved.tech) ? DYNASTY_TECH.filter(tech => saved.tech.includes(tech.id)).map(tech => tech.id) : [];
      result.heir = readHeir(saved.heir);
      if (Array.isArray(saved.heirChoices)) {
        const choices = saved.heirChoices.map(readHeir).filter(Boolean);
        if (new Set(choices.map(choice => choice.id)).size === 3 && choices.length === 3) result.heirChoices = choices;
      }

      result.freeRerolls = Math.min(3, Math.floor(result.freeRerolls));
      if (veteran && current === null) {
        const completed = result.tierIndex + Number(Boolean(result.ride || result.bossDraft || saved.finalBossDefeated));
        result.legacyRep = 75 * result.prestigeCount + 5 * completed * (completed + 1) / 2;
      }
      if (!result.unlocks.heat) result.heat = 0;
      const loadedRules = runRules(result);
      if (!result.bossDraft) chaosRules.prepare(result);
      result.heat = Math.min(5, result.heat);
      result.hype = Math.min(loadedRules.driveCharge * 3, result.hype);
      result.overdriveRemaining = Math.min(loadedRules.driveSeconds, result.overdriveRemaining);
      result.finalBossDefeated = result.tierIndex === TIERS.length - 1 && saved.finalBossDefeated === true;
      if (Number.isFinite(saved.bossHp) && saved.bossHp > 0) result.bossHp = Math.min(activeTier.boss.hp * loadedRules.bossHp, saved.bossHp);
      if (result.finalBossDefeated) result.venueProgress.fill(1);
      result.drip = dripRules.restore(saved.drip);
      if (!saved.drip) dripRules.restoreTrophies(result);
      dripRules.capture(result);
    } catch {
      // Storage can be unavailable or contain a damaged save.
    }
    return result;
  }

  const streetNow = () => pausedAt ?? Date.now();

  function save() {
    dripRules.capture(state);
    try {
      const loanDeadline = state.loanDeadline && pausedAt !== undefined
        ? state.loanDeadline + Date.now() - pausedAt : state.loanDeadline;
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, loanDeadline }));
      return true;
    } catch {
      return false;
    }
  }

  function formatNumber(value) {
    if (!Number.isFinite(value)) return "∞";
    const suffixes = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
    const magnitude = Math.abs(value);
    if (magnitude < 999.5) return String(Number(value.toFixed(magnitude < 100 ? 1 : 0)));
    let group = Math.max(1, Math.floor(Math.log10(magnitude) / 3));
    let scaled = value / 1000 ** group;
    if (Math.abs(Number(scaled.toFixed(1))) >= 1000) {
      group++;
      scaled /= 1000;
    }
    return group < suffixes.length ? Number(scaled.toFixed(1)) + suffixes[group] : value.toExponential(1);
  }

  function tier() {
    return TIERS[state.tierIndex];
  }

  function claimedCount() {
    return state.venueProgress.filter(progress => progress >= 1).length;
  }

  function recalculate() {
    const before = rules;
    heir = HEIRS.find(candidate => candidate.id === state.heir?.id) || {};
    rules = runRules(state);
    if (before && state.bossHp != null && before.bossHp !== rules.bossHp) state.bossHp *= rules.bossHp / before.bossHp;
    multipliers = { street: 1, income: 1, hype: 1 };
    for (const upgrade of UPGRADES) {
      if (state.ownedUpgrades.includes(upgrade.id)) multipliers[upgrade.effect] *= upgrade.mult;
    }
    crewRates = { cash: 0, turf: 0, count: 0 };
    for (const unit of CREW) {
      const count = state.crewCounts[unit.id];
      crewRates.count += count;
      crewRates.cash += count * crewIncome(unit);
      crewRates.turf += count * crewPower(unit);
    }
  }

  function crewPower(unit) {
    const capture = unit.id === "mecha_bodega_cat" ? 1 + rules.catLobby :
      unit.id === "lookout_kid" && rules.catLobby ? 0 : 1;
    return unit.baseTurfRate * capture * (has(state, "iron_knuckles") ? 1.3 : 1);
  }

  function crewIncome(unit) {
    if (unit.id === "lookout_kid" && heir.noLookoutIncome) return 0;
    return unit.baseCps * (unit.id === "mecha_bodega_cat" ? rules.catIncome : 1);
  }

  function runRules(run) {
    const traits = HEIRS.find(candidate => candidate.id === run.heir?.id) || {};
    const effects = chaosRules.effects(run);
    effects.hype *= (traits.hype ?? 1) * (run.tech.includes("faster_hype") ? 1.25 : 1);
    effects.heatGain *= traits.heat ?? 1;
    effects.bossHp *= traits.bossHp ?? 1;
    effects.marketProfit = (traits.market ?? 1) * (has(run, "bail_bondsman") ? 1.3 : 1);
    if (has(run, "lucky_dice")) effects.rideOdds += .1;
    if (has(run, "hype_reactor")) effects.hype *= 1.35;
    return effects;
  }

  function districtScale() {
    return tier().incomeMult * state.prestigeMult;
  }

  function incomeMultiplier() {
    return chaosRules.computePayoutMult(state) * (has(state, "syndicate_overlord") ? 1.25 : 1) *
      (state.overdriveRemaining > 0 ? rules.driveCash : 1) *
      (state.encoreCrash > 0 ? .5 : 1) * (state.layRemaining > 0 ? .5 : 1);
  }

  function stakes() { return STAKES[state.stakesLevel]; }
  function stakesUnlocked(run) {
    return run.tierIndex > 0 || run.prestigeCount > 0 || run.firstClaims[1];
  }

  function changeStakes(coolOff) {
    if (paused || state.dynastyPhase !== "playing" || state.finalBossDefeated || state.pendingDilemma || !stakesUnlocked(state)) return;
    if (coolOff) {
      if (!state.stakesLevel) return;
      state.stakesLevel--;
      state.stakesCooldown = COOL_OFF_SECONDS;
    } else {
      if (state.stakesCooldown || state.stakesLevel === STAKES.length - 1) return;
      state.stakesLevel++;
    }
    const { label, payout, pressure } = stakes();
    toast((coolOff ? "COOLED OFF" : "🔥 STAKES RAISED") + " · ×" + payout + " " + label +
      " · ×" + pressure + " RIVAL PRESSURE", coolOff ? "profit" : "danger");
    sfx(coolOff ? "cashChime" : "pagerAlert");
    save();
    updateHud();
  }

  function streetValue(base) {
    return Math.round(base * districtScale() * multipliers.street * incomeMultiplier()) * stakes().payout;
  }

  function cashPerSecond() {
    const clubBonus = (state.venueProgress[0] >= 1 ? 2 : 0) + state.crewCounts.club_bouncer * crewIncome(CREW[4]);
    return (crewRates.cash + claimedCount() * 2 + clubBonus * ((heir.club ?? 1) - 1)) *
      districtScale() * multipliers.income * incomeMultiplier();
  }

  function repairCost() {
    return 65 * districtScale();
  }

  function healHQ(amount) {
    const before = state.hqHp;
    state.hqHp = Math.min(maxHp(state), before + amount);
    return state.hqHp - before;
  }

  function repairHQ() {
    const cost = repairCost();
    if (state.dynastyPhase !== "playing" || !state.hqHp || state.hqHp >= maxHp(state) || state.cash < cost) return;
    state.cash -= cost;
    healHQ(40);
    toast("HQ REPAIRED · " + state.hqHp + "/" + maxHp(state) + " HP", "profit");
    sfx("purchase");
    save();
    updateHud();
  }

  const jailedCount = () => Object.values(state.jailedCrew).reduce((total, count) => total + count, 0);

  function arrestCrew(count) {
    let jailed = 0;
    for (const unit of CREW) {
      const taken = Math.min(state.crewCounts[unit.id], count - jailed);
      state.crewCounts[unit.id] -= taken;
      state.jailedCrew[unit.id] += taken;
      jailed += taken;
      if (jailed === count) break;
    }
    if (jailed) recalculate();
    return jailed;
  }

  function rescueCrew(count = jailedCount()) {
    let freed = 0;
    for (const { id } of CREW) {
      const released = Math.min(state.jailedCrew[id], count - freed);
      state.jailedCrew[id] -= released;
      state.crewCounts[id] += released;
      freed += released;
      if (freed === count) break;
    }
    if (freed) recalculate();
    return freed;
  }

  function bailCost() {
    const total = CREW.reduce((cost, unit) => cost + state.jailedCrew[unit.id] * batchCost(unit, 0, 1), 0);
    const reduced = Math.ceil(total * .35);
    return has(state, "bail_bondsman") ? Math.ceil(reduced / 2) : reduced;
  }

  function setRescueOptions(open) {
    $("rescue-options").hidden = !open;
    $("crew-bail-toggle").setAttribute("aria-expanded", String(open));
  }

  function bailOut(jailbreak) {
    if (!jailedCount() || state.dynastyPhase !== "playing") return;
    if (jailbreak) {
      if (state.jailbreakCooldown > 0) return;
      if (Math.random() >= .6) {
        state.jailbreakCooldown = 18;
        toast("JAILBREAK BUSTED! · TRY AGAIN IN 18 STREET SECONDS", "danger", 4200);
        save();
        updateHud();
        return;
      }
    } else {
      const cost = bailCost();
      if (state.cash < cost) return;
      state.cash -= cost;
    }
    const freed = rescueCrew();
    state.jailbreakCooldown = 0;
    toast((jailbreak ? "JAILBREAK!" : "BAIL PAID!") + " · " + freed + " CREW BACK ON THE BLOCK", "profit");
    sfx("cashChime");
    save();
    updateHud();
  }

  const lastClaimed = () => state.venueProgress.lastIndexOf(1);

  function contestTurf() {
    const index = lastClaimed();
    if (index < 0 || state.finalBossDefeated || state.ride || state.bossDraft) return false;
    state.venueProgress[index] = .4;
    state.contested[index] = true;
    state.counterRaidCooldown = 30;
    world.popup(world.venues[index].x, -75, "CONTESTED!", "#ff719b", 23);
    return true;
  }

  function awardLegacy(rep) {
    state.legacyRep += rep;
    state.runLegacyRep += rep;
  }

  function showFallen() {
    anime.dismiss();
    setText($("fallen-age"), tier().name);
    setText($("fallen-landmarks"), String(state.runClaims));
    setText($("fallen-rep"), "+" + formatNumber(state.runLegacyRep));
    if (!fallenModal.open) {
      $("fallen-cause").hidden = true;
      fallenModal.showModal();
    }
  }

  function damageHQ(amount) {
    if (state.dynastyPhase !== "playing") return;
    state.hqHp = Math.max(0, state.hqHp - amount);
    world.hqImpact(amount);
    anime.hqHit();
    sfx("strike");
    if (state.hqHp === 0) {
      state.pendingDilemma = null;
      state.dynastyPhase = "fallen";
      awardLegacy(state.tierIndex + 1);
      keys.clear();
      setDrawer(false);
      clearTimeout(ageTimer);
      $("age-banner").hidden = true;
      showFallen();
    }
    save();
    updateHud();
  }

  function bossMaxHp() {
    return tier().boss.hp * rules.bossHp;
  }

  function earn(amount) {
    state.cash = Math.min(Number.MAX_VALUE, state.cash + amount);
    state.totalCash = Math.min(Number.MAX_VALUE, state.totalCash + amount);
    state.drip.peakCash = Math.max(state.drip.peakCash, state.cash);
  }

  function emit(hook, type, detail) {
    const handler = api[hook];
    const result = typeof handler === "function" ? handler.call(api, detail) : undefined;
    window.dispatchEvent(new CustomEvent("neon:" + type, { detail }));
    return result;
  }

  const sounds = {
    tap: "tapHustle", claim: "venueClaim", purchase: "cashChime", overdrive: "overdriveStart",
    strike: "bossHit", victory: "bossDefeat",
  };

  function sfx(name) {
    if (state.settings.muted || emit("onSfx", "sfx", { name }) === false) return;
    audio[sounds[name] || name](state.tierIndex);
  }

  function toast(message, tone = "", duration = 2400) {
    const notice = $("event-toast");
    notice.dataset.tone = tone;
    notice.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { notice.textContent = ""; }, duration);
  }

  function page(headline) {
    const track = $("pager-track");
    for (const copy of track.children) copy.firstElementChild.textContent = headline ? "   ◆   " + headline : "";
    track.getAnimations().forEach(animation => { animation.currentTime = 0; });
  }


  function cutin(id, extra = {}) {
    emit("onCutin", "cutin", { id, tierIndex: state.tierIndex, ...extra });
  }

  function raise(hype, heat, bankHype = false) {
    const driveCharge = state.overdriveRemaining > 0 ? rules.feedback : 1;
    if (state.unlocks.overdrive || bankHype) {
      const gain = hype > 0 ? hype * multipliers.hype * rules.hype * (bankHype ? 1 : driveCharge) : hype;
      state.hype = Math.max(0, Math.min(rules.driveCharge * 3, state.hype + gain));
    }
    if (state.unlocks.heat) state.heat = Math.min(5, state.heat + heat * rules.heatGain);
  }

  function rally(venue) {
    state.expeditionStarted = true;
    state.stats.taps++;
    raise(2, .24);
    sfx("rallyHorn");
    toast("⚡ FOCUS RALLY · " + venue.name, "profit", 1350);
    save();
  }

  function claim(index) {
    const revenge = state.contested[index];
    const first = !state.firstClaims[index];
    const amount = streetValue(46 + index * 8) * (revenge ? 2 : 1);
    if (first) {
      state.firstClaims[index] = true;
      state.cloutPoints++;
      state.stats.claims++;
      state.runClaims++;
      awardLegacy((state.tierIndex + 1) * (state.tech.includes("legacy_gain") ? 2.4 : 2));
    }
    state.contested[index] = false;
    earn(amount);

    world.claim(index, "+$" + formatNumber(amount), revenge ? (has(state, "revenge_fury") ? 2 : 1) : 0);
    if (revenge) {
      raise(40, 0, true);
      state.counterRaidCooldown = 30;
    }
    sfx("claim");
    const owned = claimedCount();
    const firstDraft = owned === 2 && !state.unlocks.chaos;
    if (owned === 1 && !state.unlocks.crew) {
      unlock("crew");
      const tab = $("crew-tab");
      tab.classList.add("just-unlocked");
      clearTimeout(crewHighlightTimer);
      crewHighlightTimer = setTimeout(() => tab.classList.remove("just-unlocked"), 10000);
      toast("🔓 CREW UNLOCKED! Recruit fighters to swarm the street!", "profit", 4600);
    }
    if (firstDraft) {
      unlock("chaos");
      toast("🔓 CHAOS, SKILLS & 🔥 STAKES UNLOCKED!", "profit", 4600);
    }
    if (owned === 3 && !state.unlocks.overdrive) {
      unlock("overdrive", "market");
      toast("🔓 OVERDRIVE & BLACK MARKET UNLOCKED!", "profit", 4600);
    }
    raise(15, .58);
    if (rules.fence) world.crate(world.venues[index].x - 14, cashPerSecond() * rules.fence);
    if (first && (owned === 2 || owned === 4)) chaosRules.award(state);
    if (firstDraft) {
      setDrawer(false);
      chaos.open();
    }
    if (revenge) toast("🔥 2× REVENGE BOUNTY · +$" + formatNumber(amount) + " · HYPE SURGE!", "profit", 4200);
    if (owned === 5) {
      if (!revenge) toast("FIGHT BOSS! · RIVAL CITADEL EXPOSED", "profit");
      cutin("cutin_district_ready");
    }
    save();
    updateHud();
  }

  function collect(drop) {
    const amount = drop.value == null ? streetValue(12) : drop.value * stakes().payout;
    earn(amount);
    state.stats.pickups++;
    raise(5, 0);
    world.popup(drop.x, drop.y - 12, "+$" + formatNumber(amount));
    save();
    sfx("cashChime");
  }

  function foilRaid(marker) {
    const amount = (10 * cashPerSecond() + (rules.dirty ? state.cash * .1 : 0)) * stakes().payout;
    earn(amount);
    state.stats.bribes++;
    world.popup(marker.x, marker.y - 40, "BRIBED!!", "#ffe888", 23, true);
    world.popup(marker.x, marker.y - 14, "+$" + formatNumber(amount), "#d4ff9c", 20);
    toast("RAID BLOCKED · LOOT +$" + formatNumber(amount), "profit");
    sfx("cashChime");
    save();
  }

  const counterRaidReady = () => state.tierIndex > 0 && state.heat >= 3 && !state.counterRaidCooldown && lastClaimed() >= 0;

  function raidHit(marker) {
    const amount = state.cash * rules.raidLoss;
    state.cash -= amount;
    world.popup(marker.x, marker.y - 12, "RAID −$" + formatNumber(amount), "#ffa0be");
    const jailed = arrestCrew(state.heat >= 4 ? 2 : 1);
    const flipped = counterRaidReady() && contestTurf();
    const damage = Math.round(20 * stakes().pressure);
    toast((flipped ? "RIVAL COUNTER-RAID · TURF FLIPPED" : "SHAKEDOWN") + " · −$" + formatNumber(amount) +
      " · −" + damage + " HQ HP" + (jailed ? " · " + jailed + " CREW JAILED" : ""), "danger", 4200);
    damageHQ(damage);
  }

  function detectCombos(celebrate = true) {
    for (const combo of rules.activeCombos) {
      if (state.comboLog.includes(combo.name)) continue;
      state.comboLog.push(combo.name);
      if (!celebrate) continue;
      toast(combo.name + " UNLOCKED!", "profit", 4200);
      cutin("cutin_combo", { words: combo.name + "!!" });
    }
  }

  function prepareDraft(reroll = false) {
    const tierIndex = state.bossDraft ? Math.min(TIERS.length - 1, state.tierIndex + 1) : state.tierIndex;
    const draftState = { ...state, tierIndex };
    chaosRules.prepare(draftState, reroll);
    state.chaosDraft = draftState.chaosDraft;
  }

  function finishDraft() {
    if (state.bossDraft) advanceDistrict();
    prepareDraft();
    save();
    updateHud();
  }

  function chooseDeal(id, removed) {
    const choice = chaosRules.pick(state, id, removed);
    if (!choice) return false;
    recalculate();
    toast(choice.deal.name.toUpperCase() + " · LV" + choice.level, "profit");
    detectCombos();
    sfx("overdrive");
    finishDraft();
    return true;
  }

  function draftCost() {
    if (state.freeRerolls > 0) return 0;
    return cashPerSecond() * 10 * 2 ** Math.min(1023, state.rerolls);
  }

  function rerollDraft() {
    const price = draftCost();
    if (!state.chaosCredits || state.cash < price || !Number.isFinite(price)) return false;
    if (state.freeRerolls > 0) state.freeRerolls--;
    else {
      state.cash -= price;
      state.purchaseTime = 0;
      state.rerolls++;
    }
    prepareDraft(true);
    save();
    updateHud();
    return true;
  }

  function skipDraft() {
    if (!state.chaosCredits) return false;
    const bonus = 45 * cashPerSecond();
    earn(bonus);
    chaosRules.finish(state);
    toast("DEAL SKIPPED · +$" + formatNumber(bonus), "profit");
    finishDraft();
    return true;
  }

  function activateOverdrive() {
    if (!state.unlocks.overdrive || state.hype < rules.driveCharge || state.overdriveRemaining > 0 || state.ride || state.bossDraft) return;
    state.hype -= rules.driveCharge;
    state.fullHypeTime = 0;
    state.encoreCrash = 0;
    state.overdriveRemaining = rules.driveSeconds;
    state.stats.overdrives++;
    if (has(state, "hype_reactor")) healHQ(15);
    if (rules.moon) {
      if (state.unlocks.heat) state.heat = Math.min(5, state.heat + 1);
      state.bossHp = Math.max(1e-6, (state.bossHp ?? bossMaxHp()) - bossMaxHp() * .08 * rules.moon);
      for (const [index, progress] of state.venueProgress.entries()) {
        if (progress >= 1) continue;
        const canClaim = index === 0 || state.pushDilemmas[index];
        state.venueProgress[index] = Math.min(canClaim ? 1 : .99, progress + .2 * rules.moon);
        if (state.venueProgress[index] === 1) claim(index);
      }
      if (round && state.bossHp <= 1e-6) {
        completeBoss();
        return;
      }
    }
    sfx("overdrive");
    cutin("cutin_overdrive", { duration: rules.driveSeconds });
    syncMusic();
    save();
    updateHud();
  }

  function layLow() {
    if (!state.unlocks.heat || rules.dirty || state.layCooldown > 0 || state.heat <= 0) return;
    state.heat = Math.max(0, state.heat - 2);
    state.layCooldown = 20 + (heir.layCooldown ?? 0);
    state.layRemaining = 10;
    toast("LAYING LOW · HALF PAY FOR 10s");
    save();
    updateHud();
  }

  function useLoanShark() {
    if (!state.unlocks.heat) return;
    if (state.loanDeadline) {
      if (streetNow() >= state.loanDeadline) {
        expireLoan();
        return;
      }
      if (state.cash < state.loanDue) return;
      state.cash -= state.loanDue;
      state.loanDue = state.loanDeadline = 0;
      toast("LOAN REPAID", "profit");
    } else {
      if (state.loanUsed) return;
      const income = cashPerSecond();
      state.loanUsed = true;
      state.loanDue = income * 200;
      state.loanDeadline = streetNow() + 90000;
      earn(income * 120);
      toast("LOAN FUNDED · REPAY IN 90s", "profit");
    }
    sfx("cashChime");
    save();
    updateHud();
  }

  function expireLoan() {
    if (!state.loanDeadline || streetNow() < state.loanDeadline) return;
    const seized = Math.min(state.cash, state.loanDue * .5);
    state.cash -= seized;
    state.loanDue = state.loanDeadline = 0;
    const index = Math.floor(Math.random() * state.chaosDeals.length);
    const [lost] = state.chaosDeals.splice(index, 1);
    if (lost) delete state.chaosLevels[lost];
    recalculate();
    toast("LOAN DEFAULT · −$" + formatNumber(seized) + (lost ? " · CHAOS DEAL SEIZED" : ""), "danger", 4200);
    save();
  }

  function batchCost(unit, owned, quantity) {
    if (!quantity) return 0;
    const growth = rules.copy ? 1.22 : COST_GROWTH;
    const catDiscount = unit.id === "mecha_bodega_cat" ? Math.max(.1, 1 - .5 * rules.catLobby) : 1;
    return Math.max(1, Math.ceil(unit.baseCost * (heir.cost ?? 1) * rules.cost * rules.crewDiscount * catDiscount * growth ** owned *
      Math.expm1(quantity * Math.log(growth)) / (growth - 1) - 1e-9));
  }

  function buyQuote(unit) {
    const owned = state.crewCounts[unit.id] + state.jailedCrew[unit.id];
    const cap = Math.floor((4800 - owned) / (1 + rules.copy));
    if (buyMode !== "max") {
      const quantity = Math.min(cap, Number(buyMode));
      return { quantity, cost: batchCost(unit, owned, quantity) };
    }
    let low = 0;
    let high = cap + 1;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (batchCost(unit, owned, middle) <= state.cash) low = middle;
      else high = middle;
    }
    return { quantity: low, cost: batchCost(unit, owned, low || 1) };
  }

  function purchase(unit) {
    if (!state.unlocks.crew || unit.era > state.tierIndex) return;
    const { quantity, cost } = buyQuote(unit);
    if (!quantity || cost > state.cash) return;
    const firstRecruit = crewRates.count === 0;
    const hired = quantity * (1 + rules.copy);
    state.cash -= cost;
    state.purchaseTime = 0;
    state.crewCounts[unit.id] += hired;
    state.stats.recruits += hired;
    recalculate();
    if (firstRecruit) cutin("cutin_crew_rising");
    sfx("purchase");
    save();
    updateHud();
  }

  function availableUpgrades() {
    const first = Math.min(state.tierIndex * 2, UPGRADES.length - 2);
    return [...UPGRADES.slice(first), ...UPGRADES.slice(0, first)]
      .filter(item => !state.ownedUpgrades.includes(item.id)).slice(0, 2);
  }

  function upgrade(item) {
    const cost = Math.ceil(item.cost * rules.cost);
    if (!state.unlocks.chaos || !availableUpgrades().includes(item) || state.cash < cost) return;
    state.cash -= cost;
    state.purchaseTime = 0;
    state.ownedUpgrades.push(item.id);
    recalculate();
    sfx("purchase");
    save();
    updateHud();
  }

  function completeBoss() {
    if (claimedCount() !== 5 || state.finalBossDefeated || state.ride || state.bossDraft) return false;
    state.ride = { pot: cashPerSecond() * 60 * stakes().payout, flips: 0, lost: false, rep: bossRep() };
    state.bossHp = 0;
    state.stats.bossesDefeated++;
    state.cloutPoints += 2;
    awardLegacy(state.ride.rep);
    state.clout += 100 * (state.tierIndex + 1);
    round = null;
    if (bossModal.open) bossModal.close();
    renderRide();
    rideModal.showModal();
    syncMusic();
    sfx("victory");
    cutin("cutin_boss_victory", { boss: tier().boss });
    save();
    updateHud();
    return true;
  }

  function bossRep() {
    return (state.tierIndex + 1) * (state.tech.includes("legacy_gain") ? 6 : 5) * stakes().payout;
  }

  function renderRide() {
    const { pot, flips, lost, rep = bossRep() } = state.ride;
    setText($("ride-rep"), "+" + rep + " LEGACY REP");
    const revealing = performance.now() < revealAt;
    const maximum = flips === 3;
    setText($("ride-pot"), revealing ? "· · ·" : "$" + formatNumber(pot));
    setText($("ride-status"), revealing ? "THE COIN IS IN THE AIR…" : lost ? "BUST · JACKPOT LOST" :
      flips ? "WIN · ×" + 3 ** flips + " JACKPOT" : "60 SECONDS OF STREET INCOME · ×" + stakes().payout + " STAKES");
    setText($("ride-attempts"), flips + " / 3 FLIPS");
    setText($("ride-bank"), lost ? "OPEN CHAOS DEAL" : "💰 BANK IT");
    setText($("ride-flip"), "🎲 LET IT RIDE (" + Math.round(rules.rideOdds * 100) + "% → ×3!)");
    $("ride-flip").disabled = revealing;
    $("ride-flip").hidden = maximum || lost;
    $("ride-bank").disabled = revealing;
    rideModal.dataset.phase = revealing ? "flipping" : lost ? "lost" : flips ? "won" : "ready";
  }

  function flipRide() {
    const ride = state.ride;
    if (!ride || ride.flips >= 3 || ride.lost || performance.now() < revealAt) return;
    ride.flips++;
    ride.lost = Math.random() >= rules.rideOdds;
    ride.pot = ride.lost ? 0 : Math.min(Number.MAX_VALUE, ride.pot * 3);
    revealAt = performance.now() + 700;
    save();
    renderRide();
    sfx("strike");
    setTimeout(() => {
      if (state.ride !== ride) return;
      revealAt = 0;
      renderRide();
      sfx(ride.lost ? "pagerAlert" : "victory");
    }, 720);
  }

  function bankRide() {
    if (!state.ride || performance.now() < revealAt) return;
    earn(state.ride.pot);
    state.ride = null;
    state.bossDraft = true;
    state.chaosCredits++;
    state.rerolls = 0;
    state.chaosDraft = [];
    prepareDraft();
    save();
    rideModal.close();
    updateHud();
    chaos.open();
  }

  function advanceDistrict() {
    anime.dismiss();
    state.bossDraft = false;
    state.bossHp = null;
    if (state.tierIndex === TIERS.length - 1) {
      state.finalBossDefeated = true;
      toast("GALACTIC SYNDICATE CONQUERED", "profit", 3600);
      return;
    }
    state.tierIndex++;
    state.venueProgress.fill(0);
    state.firstClaims.fill(false);
    state.contested.fill(false);
    state.pushDilemmas.fill(false);
    state.marketDemand.fill(MARKET_DEMAND);
    state.marketSpot = 0;
    state.counterRaidCooldown = 0;
    state.hqHp = maxHp(state);
    const heatUnlocked = !state.unlocks.heat;
    unlock(...FEATURES);
    updateAvatar();
    if (!rules.burn) state.heat = 0;
    state.districtTime = 0;
    state.loanUsed = false;
    world.reset(state.tierIndex, state.venueProgress);
    sfx("tierUp");
    const message = "🏛️ AGE UP: " + tier().name.replace(": ", " ") +
      (heatUnlocked ? "! HEAT, RAIDS & LOAN SHARK UNLOCKED!" : "!");
    const banner = $("age-banner");
    clearTimeout(ageTimer);
    banner.hidden = true;
    const showAge = () => {
      setText($("age-message"), message);
      banner.hidden = false;
      ageTimer = setTimeout(() => { banner.hidden = true; }, 4400);
    };
    if (chaos.modal.open) chaos.modal.addEventListener("close", showAge, { once: true });
    else showAge();
  }

  function readHeir(candidate) {
    const profile = HEIRS.find(entry => entry.id === candidate?.id);
    return profile?.names.includes(candidate?.name) ? { id: profile.id, name: candidate.name } : null;
  }

  function randomHeirs() {
    const available = [...HEIRS];
    return Array.from({ length: 3 }, () => {
      const [profile] = available.splice(Math.floor(Math.random() * available.length), 1);
      const name = profile.names[Math.floor(Math.random() * profile.names.length)];
      return { id: profile.id, name };
    });
  }

  function updateTechTree() {
    setText($("legacy-balance"), formatNumber(state.legacyRep) + " LEGACY REP");
    for (const button of $("tech-options").children) {
      const tech = DYNASTY_TECH.find(entry => entry.id === button.dataset.tech);
      const owned = state.tech.includes(tech.id);
      button.disabled = owned || state.legacyRep < tech.cost;
      button.dataset.owned = owned;
      setText(button.lastElementChild, owned ? "UNLOCKED" : tech.cost + " REP");
    }
  }

  function showDynasty() {
    const choosing = state.dynastyPhase === "choose";
    $("first-dynasty").hidden = choosing;
    $("dynasty-selection").hidden = !choosing;
    if (choosing) {
      if (!state.heirChoices.length) state.heirChoices = randomHeirs();
      $("heir-options").replaceChildren(...state.heirChoices.map(choice => {
        const profile = HEIRS.find(entry => entry.id === choice.id);
        const card = document.createElement("button");
        card.className = "heir-card";
        card.type = "button";
        card.dataset.heir = choice.id;
        card.innerHTML = '<canvas width="160" height="112" aria-hidden="true"></canvas><strong></strong><small><b>PERK</b><span></span></small><small><b>QUIRK</b><span></span></small>';
        card.querySelector("strong").textContent = choice.name;
        const [perk, quirk] = card.querySelectorAll("small span");
        perk.textContent = profile.perk;
        quirk.textContent = profile.quirk;
        anime.heirPortrait(card.firstElementChild, profile);
        card.addEventListener("click", event => startDynasty(choice, event.detail === 0));
        return card;
      }));
      updateTechTree();
    }
    keys.clear();
    if (!dynastyScreen.open) dynastyScreen.showModal();
    save();
  }

  function startDynasty(choice = null, keyboard = false) {
    const choosing = state.dynastyPhase === "choose";
    if (choosing !== Boolean(choice) || state.dynastyPhase === "playing") return;
    state.heir = choice;
    state.heirChoices = [];
    state.dynastyPhase = "playing";
    state.expeditionStarted = true;
    recalculate();
    if (choosing) {
      state.cash = heir.cash ?? 0;
      state.freeRerolls = (heir.rerolls ?? 0) + Number(state.tech.includes("reroll"));
      state.crewCounts.mecha_bodega_cat = heir.cats ?? 0;
      if (heir.deal) {
        state.chaosDeals.push(heir.deal);
        state.chaosLevels[heir.deal] = 1;
      }
      if (state.tech.includes("starting_crew")) {
        state.crewCounts.lookout_kid = 3;
        state.crewCounts.hover_lowrider = 1;
      }
      if (state.tech.includes("opening_hand")) chaosRules.award(state);
      recalculate();
    }
    dynastyScreen.close();
    if (state.unlocks.market) market.reset();
    updateHud();
    save();
    if (keyboard) canvas.focus({ preventScroll: true });
    if (choosing && state.tech.includes("opening_hand")) chaos.open();
  }

  async function updateAvatar() {
    const assets = window.NEON_ASSETS;
    const request = ++avatarRequest;
    const avatars = ["overlord-avatar", "dynasty-avatar", "age-avatar", "fallen-avatar"].map($);
    avatars.forEach(avatar => { avatar.hidden = true; });
    const manifest = await assets.art;
    const slots = manifest.portraits || [];
    for (const id of [tier().overlord, "player_overlord"]) {
      const slot = slots.find(item => item.id === id);
      if (!id || !slot) continue;
      const image = await assets.loadImage(slot);
      if (request !== avatarRequest) return;
      if (!image) continue;
      for (const avatar of avatars) {
        avatar.src = image.src;
        avatar.hidden = false;
      }
      return;
    }
  }

  function nextDynasty() {
    const takeover = state.finalBossDefeated;
    if (!takeover && state.dynastyPhase !== "fallen") return;
    dripRules.capture(state);
    const next = initialState();
    Object.assign(next, {
      totalCash: state.totalCash,
      clout: state.clout,
      prestigeCount: state.prestigeCount + Number(takeover),
      prestigeMult: state.prestigeMult + (takeover ? .5 : 0),
      stats: state.stats,
      settings: state.settings,
      ownedUpgrades: state.ownedUpgrades,
      unlocks: takeover ? { ...state.unlocks } : next.unlocks,
      chaosCredits: takeover ? state.chaosCredits : 0,
      legacyRep: state.legacyRep,
      tech: state.tech,
      dynastyPhase: "choose",
      comboLog: state.comboLog,
      overdriveHold: state.overdriveHold,
      drip: state.drip,
    });
    state = next;
    skills.reset();
    setRescueOptions(false);
    if (fallenModal.open) fallenModal.close();
    world.reset(0);
    recalculate();
    market.reset();
    clearTimeout(ageTimer);
    $("age-banner").hidden = true;
    syncMusic();
    sfx("tierUp");
    if (takeover) cutin("cutin_timeline_takeover", { prestigeCount: state.prestigeCount });
    updateAvatar();
    syncUnlocks();
    showDynasty();
    updateHud();
  }

  function challenge() {
    if (cabinet.querySelector("dialog[open]") || state.bossDraft || claimedCount() !== 5) return;
    if (state.finalBossDefeated) {
      nextDynasty();
      return;
    }
    const boss = tier().boss;
    const challengedState = state;
    const challengedTier = state.tierIndex;
    const resolve = () => state === challengedState && state.tierIndex === challengedTier && completeBoss();
    if (emit("onBossChallenge", "boss-challenge", { boss, tierIndex: challengedTier, resolve }) === false) return;
    if (state !== challengedState || state.tierIndex !== challengedTier || state.finalBossDefeated) return;
    state.bossHp ??= bossMaxHp();
    anime.portrait($("boss-art"), boss, challengedTier);
    setText($("boss-title"), rules.bossSeconds + "-SECOND SHOWDOWN · " + boss.title.toUpperCase());
    setText($("boss-name"), boss.name);
    setText($("boss-crew"), crewRates.count ? "CREW AUTO-FIRE · " + formatNumber(crewRates.count) : "SOLO SHOWDOWN");
    setText($("boss-quote"), "“" + boss.quote + "”");
    $("boss-health").max = bossMaxHp();
    $("boss-countdown").max = rules.bossSeconds;
    keys.clear();
    bossModal.showModal();
    startBossRound();
    cutin("cutin_boss_challenge", { boss });
  }

  function startBossRound() {
    const time = performance.now();
    round = { deadline: time + rules.bossSeconds * 1000, last: time, ready: time, autoAt: time + 2300, weak: state.tierIndex % moves.length, boost: 0 };
    $("boss-retry").hidden = true;
    setText($("boss-status"), "Crew runs the fight. Tap the highlighted move to strike early.");
    syncMusic();
    updateBoss(time);
  }

  function updateBoss(time) {
    if (!round) return;
    const until = Math.max(0, round.deadline - time);
    const elapsed = (Math.min(round.deadline, time) - round.last) / 1000;
    const active = until > 0;
    if (elapsed > 0) {
      const crewDamage = Math.min(.043, Math.log2(1 + crewRates.count) * .009 + crewRates.turf * .00025) *
        (has(state, "iron_knuckles") ? 1.3 : 1);
      state.bossHp = Math.max(0, state.bossHp - tier().boss.hp * crewDamage * elapsed * (round.last < round.boost ? 1.8 : 1));
      round.last = Math.min(round.deadline, time);
    }
    if (state.bossHp <= 0) {
      completeBoss();
      return;
    }
    const ready = active && time >= round.ready;
    $("boss-health").value = state.bossHp;
    setText($("boss-hp"), formatNumber(Math.ceil(state.bossHp)));
    setText($("boss-clock"), "TIME " + (until / 1000).toFixed(1) + "s");
    $("boss-countdown").value = until / 1000;
    setText($("boss-guard"), active ? (ready ? "GUARD OPEN" : "RECHARGE " + ((round.ready - time) / 1000).toFixed(1) + "s") : "ROUND OVER");
    moveButtons.forEach((button, i) => {
      button.disabled = !ready;
      button.classList.toggle("recommended", active && round.weak === i);
      button.setAttribute("aria-description", round.weak === i ? "Breaks the rival’s current guard" : "");
    });
    if (active || !$("boss-retry").hidden) return;
    $("boss-retry").hidden = false;
    setText($("boss-status"), "TIME’S UP · Damage saved for the rematch.");
    syncMusic();
    save();
  }

  function superMove(index, automatic = false) {
    const time = performance.now();
    if (!round || time >= round.deadline || time < round.ready) return;
    updateBoss(time);
    if (!round) return;
    const matched = round.weak === index;
    let damage = matched ? .365 - state.tierIndex * .008 : .245 - state.tierIndex * .015;
    if (index === 0) {
      round.boost = time + MOVE_COOLDOWN_MS;
      if (state.overdriveRemaining > 0) damage += .05;
    } else if (index === 1) {
      damage += Math.min(.1, Math.log2(1 + crewRates.count) * .022);
    } else {
      const loaded = Math.min(state.cash, Math.round(35 * districtScale()));
      state.cash -= loaded;
      damage += .08 * loaded / Math.round(35 * districtScale());
    }
    state.bossHp = Math.max(0, state.bossHp - tier().boss.hp * damage);
    round.ready = time + MOVE_COOLDOWN_MS;
    round.autoAt = round.ready + 800;
    round.weak = (round.weak + 1 + state.tierIndex % 2) % moves.length;
    setText($("boss-status"), matched ? "GUARD BREAK!!" : "DIRECT HIT!!");
    sfx("strike");
    anime.bossHit(state.bossHp <= 0);
    if (state.bossHp > 0 && !automatic) cutin("cutin_super_move", { words: moves[index] + "!!" });
    updateBoss(time);
    save();
  }

  function makeCard(item, action, list, sticker) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "card";
    button.dataset.badge = item.era ?? item.effect;
    button.innerHTML = '<span class="card-icon" aria-hidden="true"></span><span class="card-copy"><strong></strong><small></small></span><span class="card-values"><strong></strong><small></small></span>';
    button.firstElementChild.append(window.NEON_ASSETS.sticker(sticker, "card-sticker"));
    button.children[1].firstElementChild.textContent = item.name;
    button.children[1].lastElementChild.textContent = item.desc;
    button.addEventListener("click", () => action(item));
    list.append(button);
    return { button, price: button.children[2].firstElementChild, rate: button.children[2].lastElementChild };
  }

  function setDrawer(open, restoreFocus = false) {
    $("cabinet").classList.toggle("drawer-open", mobile.matches && open);
    $("command-drawer").inert = mobile.matches && !open;
    for (const button of tabs) {
      const selected = button === selectedTab;
      button.setAttribute("aria-selected", selected && (!mobile.matches || open));
      button.tabIndex = !button.hidden && (mobile.matches || selected) ? 0 : -1;
      $(button.getAttribute("aria-controls")).hidden = !selected || button.hidden;
    }
    syncPause();
    if (restoreFocus) selectedTab.focus();
  }

  function selectTab(tab, toggle = false) {
    if (tab.hidden) return;
    tab.classList.remove("just-unlocked");
    const open = $("cabinet").classList.contains("drawer-open");
    const close = toggle && open && tab === selectedTab;
    selectedTab = tab;
    setText($("drawer-title"), tab.dataset.title);
    setDrawer(!close);
    updateHud();
  }

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function notifyTab(tab, show, message) {
    const badge = tab.querySelector("i");
    badge.hidden = !show;
    if (show) tab.setAttribute("aria-description", message);
    else tab.removeAttribute("aria-description");
  }

  function syncUnlocks() {
    for (const element of document.querySelectorAll("[data-feature]")) {
      element.hidden = !state.unlocks[element.dataset.feature];
    }
    $("cabinet").dataset.unlocks = Number(state.unlocks.crew) + Number(state.unlocks.chaos) + Number(state.unlocks.overdrive);
    $("skip-tutorial").hidden = FEATURES.every(feature => state.unlocks[feature]);
    if (selectedTab.hidden) selectedTab = tabs[0];
    setText($("drawer-title"), selectedTab.dataset.title);
    setDrawer(false);
  }

  function unlock(...features) {
    features.forEach(feature => { state.unlocks[feature] = true; });
    if (features.includes("market")) market.reset();
    syncUnlocks();
  }

  const chibiMood = $("chibi-mood");
  const moodLabels = { smirk: "confident", hyped: "hyped", worried: "worried", panic: "panicked (X_X)" };

  function updateStakes() {
    const button = $("stakes-toggle");
    const cool = $("stakes-cool");
    const { label, payout, pressure } = stakes();
    const available = stakesUnlocked(state) && !state.finalBossDefeated;
    const cooldown = Math.ceil(state.stakesCooldown);
    button.hidden = !available;
    cool.hidden = !available || !state.stakesLevel;
    button.disabled = paused || cooldown > 0 || state.stakesLevel === STAKES.length - 1;
    cool.disabled = paused;
    cabinet.dataset.stakes = available ? state.stakesLevel : 0;
    const status = "×" + payout + " " + label;
    setText($("stakes-reading"), status + (cooldown ? " · " + cooldown + "s" : ""));
    const next = STAKES[state.stakesLevel + 1];
    const details = status + " · ×" + pressure + " rival pressure" +
      (cooldown ? " · cooling off for " + cooldown + " street seconds" : "");
    const action = next ? "Raise the Stakes to ×" + next.payout + " " + next.label : "Maximum Stakes";
    button.title = details + " · " + action;
    button.setAttribute("aria-label", button.title);
  }

  function updateHud() {
    updateStakes();
    drip.updateBadge();
    const claimed = claimedCount();
    const turfPercent = Math.floor(state.venueProgress.reduce((sum, value) => sum + value, 0) / 5 * 100);
    const heat = state.heat >= 1 ? Math.floor(state.heat) : 0;
    const active = state.overdriveRemaining > 0;
    const ready = !active && state.hype >= rules.driveCharge;
    const mood = world.raid ? "panic" : state.hqHp < 50 ? "worried" : active || ready ? "hyped" : "smirk";
    const moodSticker = "mood_" + mood;
    if (chibiMood.dataset.sticker !== moodSticker) {
      window.NEON_ASSETS.setSticker(chibiMood, moodSticker);
      chibiMood.alt = "Chibi mood: " + moodLabels[mood];
    }
    const hype = (active ? state.overdriveRemaining / rules.driveSeconds : state.hype / rules.driveCharge) * 100;
    setText($("cash"), "$" + formatNumber(state.cash));
    setText($("cps"), "$" + formatNumber(cashPerSecond()));
    setText($("hq-reading"), state.hqHp + "/" + maxHp(state));
    $("hq-health").max = maxHp(state);
    $("hq-health").value = state.hqHp;
    $("hq-health").classList.toggle("critical", state.hqHp <= 28);
    const clash = world.clash;
    const contested = state.contested.indexOf(true);
    $("contested-badge").hidden = contested < 0;
    $("clash-reading").hidden = !clash || claimed === 5 || contested >= 0;
    if (clash) {
      setText($("clash-reading"), clash.squadPower + " ⚔ " + clash.rivalPower);
      $("clash-reading").setAttribute("aria-label", "Squad push " + clash.squadPower + " versus rival garrison " + clash.rivalPower);
      $("clash-reading").dataset.retreat = !clash.advancing;
    }
    setText($("crew-count"), formatNumber(1 + crewRates.count));
    $("crew-count").setAttribute("aria-label", (1 + crewRates.count) + " active crew, " + jailedCount() + " jailed");
    setText($("tier-badge"), tier().name);
    cabinet.style.setProperty("--era-accent", DISTRICTS[state.tierIndex].color);
    setText($("district"), "ERA " + (state.tierIndex + 1) + " TURF");
    setText($("turf-value"), turfPercent + "%");
    $("turf-value").setAttribute("aria-label", turfPercent + "% turf");
    $("heat-stars").setAttribute("aria-label", "Heat " + heat + " of 5");
    stars.forEach((star, index) => star.classList.toggle("lit", index < heat));
    setText($("mission-text"), state.finalBossDefeated ? "ALL FIVE AGES CONQUERED" : claimed === 5 ? "TURF LOCKED · BOSS READY" :
      contested >= 0 ? tier().venues[contested] + " · 2× REVENGE BOUNTY" :
      clash && !clash.advancing ? (state.hqHp < maxHp(state) && world.border < 215 ? "HQ UNDER SIEGE" : "RIVALS PUSHING BACK") :
      world.focus ? "CREW ON THE PUSH · " + Math.ceil(world.focus.time) + "s" :
      state.feastTime > 0 ? "FEAST MODE · " + Math.ceil(state.feastTime) + "s" :
      !state.expeditionStarted ? "TAP " + tier().venues[0] + " · " + tier().mission :
        claimed + "/5 LANDMARKS · " + tier().mission);
    $("hype-fill").style.width = Math.min(100, hype) + "%";
    setText($("hype-reading"), active ? rules.driveCash + "× CASH · " + Math.ceil(state.overdriveRemaining) + "s" :
      ready ? "HYPE READY!" : "HYPE " + Math.floor(hype) + "%");
    $("overdrive").classList.toggle("active", active);
    $("overdrive").classList.toggle("ready", ready);
    $("overdrive").disabled = $("boss-overdrive").disabled = !ready;
    $("overdrive-hold").setAttribute("aria-pressed", state.overdriveHold);
    $("lay-low").disabled = rules.dirty || state.layCooldown > 0 || state.heat <= 0;
    setText($("lay-low"), rules.dirty ? "LAY LOW LOCKED" : state.layCooldown > 0 ?
      "LAY LOW · " + Math.ceil(state.layCooldown) + "s" : "LAY LOW");
    const remaining = state.loanDeadline ? Math.max(0, (state.loanDeadline - streetNow()) / 1000) : 0;
    $("loan-clock").hidden = !state.loanDeadline;
    $("loan-clock").value = remaining;
    $("loan-action").disabled = state.loanDeadline ? state.cash < state.loanDue : state.loanUsed;
    setText($("loan-action"), state.loanDeadline ? "REPAY $" + formatNumber(state.loanDue) :
      state.loanUsed ? "LOAN USED" : "BORROW $" + formatNumber(cashPerSecond() * 120));
    setText($("loan-note"), state.loanDeadline ? Math.ceil(remaining) + "s left before cash and a deal are seized." :
      "Borrow 120s of income. Repay 200s within 90s.");
    setText($("scale-badge"), DISTRICTS[state.tierIndex].scale);
    for (const [index, node] of [...$("empire-nodes").children].entries()) {
      const current = index === state.tierIndex;
      node.classList.toggle("conquered", index < state.tierIndex || current && (state.ride || state.bossDraft || state.finalBossDefeated));
      node.classList.toggle("current", current);
      node.style.setProperty("--turf", (current ? turfPercent : 0) + "%");
      if (current) node.setAttribute("aria-current", "step");
      else node.removeAttribute("aria-current");
    }
    $("boss-button").hidden = claimed !== 5 || !!state.ride || state.bossDraft;
    $("draft-button").hidden = !state.unlocks.chaos || state.chaosCredits === 0 || state.finalBossDefeated;
    $("boss-overdrive").hidden = !state.unlocks.overdrive;
    document.querySelector(".arena-controls").hidden = state.dynastyPhase !== "playing";
    setText($("boss-action-title"), state.finalBossDefeated ? "♛ NEW DYNASTY" : "⚔️ FIGHT BOSS!");
    setText($("boss-action-note"), state.finalBossDefeated ? "TIMELINE TAKEOVER · +0.5× EARNINGS" : rules.bossSeconds + "s SHOWDOWN");
    $("draft-close").hidden = state.bossDraft;
    setText($("stage-hint"), world.raid ? "TAP RAID MARKER · " + Math.ceil(world.raid.time) + "s TO BLOCK" :
      world.focus ? "⚡ FOCUS RALLY · " + Math.ceil(world.focus.time) + "s" : world.cooldown > 0 ?
        "RALLY RECHARGING · " + Math.ceil(world.cooldown) + "s" : "TAP THE AVENUE TO RALLY");
    const nextUnit = CREW.find(unit => unit.era > state.tierIndex);
    $("crew-unlock").hidden = !nextUnit;
    if (nextUnit) setText($("crew-unlock"), "Next unit unlocks in Era " + (nextUnit.era + 1));
    const canHire = CREW.some(unit => unit.era <= state.tierIndex && state.crewCounts[unit.id] + state.jailedCrew[unit.id] <= 4799 - rules.copy &&
      state.cash >= batchCost(unit, state.crewCounts[unit.id] + state.jailedCrew[unit.id], 1));
    const upgrades = availableUpgrades();
    const canUpgrade = upgrades.some(item => state.cash >= Math.ceil(item.cost * rules.cost));
    const damaged = state.dynastyPhase === "playing" && state.hqHp < maxHp(state);
    const canRepair = damaged && state.cash >= repairCost();
    const repair = $("hq-repair");
    repair.hidden = !damaged;
    repair.disabled = !canRepair;
    if (damaged) {
      repair.setAttribute("aria-label", "Repair HQ · $" + formatNumber(repairCost()) + " · +" + Math.min(40, maxHp(state) - state.hqHp) + " HP");
      repair.title = repair.getAttribute("aria-label");
      setText($("hq-repair-price"), "$" + formatNumber(repairCost()));
    }
    const jailed = jailedCount();
    $("crew-rescue").hidden = !jailed;
    if (jailed) {
      setText($("crew-bail-toggle"), "🚓 BAIL OUT (" + jailed + ")");
      setText($("jailed-roster"), CREW.flatMap((unit, index) => state.jailedCrew[unit.id] ?
        [state.jailedCrew[unit.id] + " × " + CREW_NAMES[state.tierIndex][index]] : []).join(" · "));
      setText($("crew-bail-pay"), "PAY BAIL · $" + formatNumber(bailCost()));
      $("crew-bail-pay").disabled = state.cash < bailCost();
      $("crew-jailbreak").disabled = state.jailbreakCooldown > 0;
      setText($("crew-jailbreak"), state.jailbreakCooldown > 0 ?
        "JAILBREAK · " + Math.ceil(state.jailbreakCooldown) + "s" : "FREE JAILBREAK · 60%");
    } else if (!$("rescue-options").hidden) setRescueOptions(false);
    $("upgrade-unlock").hidden = upgrades.length > 0;

    notifyTab($("crew-tab"), jailed > 0 || canHire, jailed ? jailed + " crew jailed" : "Crew hire affordable");
    notifyTab($("market-tab"), market.eventLive, "Market event live");
    notifyTab($("chaos-tab"), state.chaosCredits > 0 || canUpgrade,
      state.cloutPoints ? state.cloutPoints + " Clout Points to spend" :
        state.chaosCredits > 0 ? "Chaos Deal draft ready" : "Permanent upgrade affordable");
    if (state.cloutPoints && state.unlocks.chaos) $("chaos-tab").setAttribute("aria-description", state.cloutPoints + " Clout Points to spend");
    skills.update();
    chaos.update();
    market.updateCards();
    if (!$("tab-crew").hidden) {
      CREW.forEach((unit, index) => {
        const { button, price, rate } = crewCards[index];
        button.hidden = unit.era > state.tierIndex;
        if (button.hidden) return;
        const { quantity, cost } = buyQuote(unit);
        button.disabled = !quantity || cost > state.cash;
        const action = buyMode === "1" || !quantity ? "HIRE" : "HIRE ×" + quantity;
        setText(price, action + " · $" + formatNumber(cost));
        setText(button.querySelector(".card-copy strong"), CREW_NAMES[state.tierIndex][index]);
        const income = crewIncome(unit) * districtScale() * multipliers.income *
          (unit.id === "club_bouncer" ? heir.club ?? 1 : 1) * incomeMultiplier();
        const power = crewPower(unit) * 32 * rules.capture;
        setText(button.querySelector(".card-copy small"), "+" + formatNumber(power) + " PWR · +$" + formatNumber(income) + "/s");
        button.title = unit.desc;
        setText(rate, formatNumber(state.crewCounts[unit.id]) + " OWNED");
      });
    }
    if (!$("tab-chaos").hidden) {
      UPGRADES.forEach((item, index) => {
        const { button, price } = upgradeCards[index];
        button.hidden = !upgrades.includes(item);
        if (button.hidden) return;
        const cost = Math.ceil(item.cost * rules.cost);
        button.disabled = state.cash < cost;
        setText(price, "UPGRADE · $" + formatNumber(cost));
      });
    }
  }

  function syncMusic() {
    music.setMode(bossModal.open && round && performance.now() < round.deadline ? "boss" : state.overdriveRemaining > 0 ? "overdrive" : "streets", state.tierIndex);
  }

  function applySettings() {
    $("cabinet").classList.toggle("crt-on", state.settings.crt);
    $("crt-toggle").setAttribute("aria-pressed", state.settings.crt);
    $("audio-toggle").setAttribute("aria-pressed", !state.settings.muted);
    $("music-toggle").setAttribute("aria-pressed", state.settings.music);
    audio.setMuted(state.settings.muted);
    music.setEnabled(state.settings.music);
    music.setStudio(state.settings.studio);
    $("soundtrack-toggle").setAttribute("aria-pressed", state.settings.studio);
    setText($("soundtrack-toggle"), state.settings.studio ? "STUDIO" : "MOTIF");
  }

  function reset() {
    if (!window.confirm("Reset all GangstaCiv progress and settings?")) return;
    state = initialState();
    skills.reset();
    setRescueOptions(false);
    if (manualPause) togglePause();
    round = null;
    world.reset(0);
    keys.clear();
    buyMode = "1";
    modes.forEach(mode => mode.setAttribute("aria-pressed", mode.dataset.mode === buyMode));
    recalculate();
    market.reset();
    applySettings();
    syncMusic();
    if (save()) {
      try {
        localStorage.removeItem(LEGACY_SAVE);
        localStorage.removeItem(PREVIOUS_SAVE);
        localStorage.removeItem(V3_SAVE);
        localStorage.removeItem(V4_SAVE);
        localStorage.removeItem(V5_SAVE);
        localStorage.removeItem(V7_SAVE);
      } catch { /* Storage may be unavailable. */ }
    }
    selectedTab = tabs[0];
    setText($("drawer-title"), selectedTab.dataset.title);
    clearTimeout(ageTimer);
    $("age-banner").hidden = true;
    $("settings-modal").close();
    syncUnlocks();
    updateAvatar();
    updateHud();
    showDynasty();
  }

  const api = window.NEON_GAME = {
    get state() { return state; },
    get paused() { return paused; },
    get crewCount() { return crewRates.count; },
    formatNumber, cashPerSecond, save,
    tapValue: () => streetValue(18),
    onCutin: null, onBossChallenge: null, onMarketTick: null, onSfx: null,
  };
  const drip = dripRules.init({
    get state() { return state; },
    get activeCombos() { return rules.activeCombos.length; },
    get crewCount() { return crewRates.count; },
    stakes: STAKES, crewStickers, upgradeStickers, formatNumber, save, syncPause,
  });
  const streetEvents = {
    claim, collect, focus: rally, boss: challenge, raid: foilRaid, raidHit,
    push: index => dilemmas.push(index),
    raidAlert: () => {
      toast(counterRaidReady() ? "COUNTER-RAID · TAP THE MARKER TO SAVE YOUR TURF!" : "POLICE RAID · TAP THE MARKER TO BLOCK & LOOT");
      sfx("pagerAlert");
    },
    hqHit: damageHQ,
    clash: () => sfx("comicPunch"),
    bounty() {
      const amount = (has(state, "syndicate_overlord") ? 7.5 : 6) * stakes().payout;
      earn(amount);
      raise(1.5, .04);
      return amount;
    },
  };
  DISTRICTS.forEach(({ short }, i) => {
    const node = document.createElement("li");
    node.textContent = short;
    node.title = TIERS[i].name;
    $("empire-nodes").append(node);
  });
  const crewCards = CREW.map((unit, index) => makeCard(unit, purchase, $("crew-list"), crewStickers[index]));
  const upgradeCards = UPGRADES.map((item, index) => makeCard(item, upgrade, $("upgrade-list"), upgradeStickers[index]));
  for (let copy = 0; copy < 2; copy++) {
    const span = document.createElement("span");
    span.append(document.createElement("strong"), "   ◆   " + PAGER_HEADLINES.join("   ◆   "));
    $("pager-track").append(span);
  }
  const market = window.NEON_MARKET.init({
    get state() { return state; }, get rules() { return rules; }, get crewCount() { return crewRates.count; }, formatNumber, setText,
    save, earn, sfx, toast, page, raise, incomeMultiplier, rewardMultiplier: () => stakes().payout, refresh: updateHud,
    ambush: destination => dilemmas.ambush(destination),
  });
  const skills = skillRules.init({
    get state() { return state; }, setText, heal: healHQ,
    learned(name) {
      recalculate();
      toast("SKILL LEARNED · " + name.toUpperCase(), "profit");
      sfx("purchase");
      save();
      updateHud();
    },
  });
  const dilemmas = dilemmaRules.init({
    get state() { return state; }, market, formatNumber, streetValue, earn, pause: syncPause, save,
    venue: index => tier().venues[index],
    cost: base => Math.ceil(base * districtScale()),
    heal: healHQ, damage: damageHQ, jail: arrestCrew, rescue: rescueCrew, contest: contestTurf, lastClaimed,
    hype: amount => raise(amount, 0, true),
    feast: () => { state.feastTime = 45; },
    changeHeat(amount) {
      if (state.unlocks.heat) state.heat = Math.max(0, Math.min(5, state.heat + amount));
    },
    charge(amount) {
      const paid = Math.min(state.cash, amount);
      state.cash -= paid;
      if (paid) state.purchaseTime = 0;
      return paid;
    },
    finish(result) {
      syncPause();
      toast(result, "comic", 4800);
      if (fallenModal.open) {
        setText($("fallen-cause"), result);
        $("fallen-cause").hidden = false;
      }
      sfx("pagerAlert");
      save();
      updateHud();
    },
  });
  const chaos = chaosRules.init({
    get state() { return state; }, get rules() { return rules; },
    get firstDraft() { return state.tierIndex === 0 && !state.unlocks.overdrive && claimedCount() === 2; },
    choose: chooseDeal, reroll: rerollDraft, skip: skipDraft, draftCost, cashPerSecond, formatNumber, setText,
  });

  for (const tech of DYNASTY_TECH) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.tech = tech.id;
    button.innerHTML = '<strong></strong><small></small><small class="tech-cost"></small>';
    button.children[0].textContent = tech.name;
    button.children[1].textContent = tech.desc;
    button.addEventListener("click", () => {
      if (state.dynastyPhase !== "choose" || state.tech.includes(tech.id) || state.legacyRep < tech.cost) return;
      state.legacyRep -= tech.cost;
      state.tech.push(tech.id);
      save();
      updateTechTree();
    });
    $("tech-options").append(button);
  }
  $("start-dynasty").addEventListener("click", event => startDynasty(null, event.detail === 0));
  dynastyScreen.addEventListener("cancel", event => event.preventDefault());
  fallenModal.addEventListener("cancel", event => event.preventDefault());
  $("raise-heir").addEventListener("click", nextDynasty);
  $("hq-repair").addEventListener("click", repairHQ);
  $("crew-bail-toggle").addEventListener("click", () => setRescueOptions($("rescue-options").hidden));
  $("crew-bail-pay").addEventListener("click", () => bailOut(false));
  $("crew-jailbreak").addEventListener("click", () => bailOut(true));

  for (const button of tabs) {
    button.addEventListener("click", () => selectTab(button, true));
    button.addEventListener("keydown", event => {
      const visible = tabs.filter(tab => !tab.hidden);
      const index = visible.indexOf(button);
      const next = { ArrowLeft: (index + visible.length - 1) % visible.length, ArrowRight: (index + 1) % visible.length,
        Home: 0, End: visible.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      selectTab(visible[next]);
      visible[next].focus();
    });
  }
  for (const button of modes) {
    button.addEventListener("click", () => {
      buyMode = button.dataset.mode;
      modes.forEach(mode => mode.setAttribute("aria-pressed", mode === button));
      updateHud();
    });
  }

  $("drawer-close").addEventListener("click", () => setDrawer(false, true));
  $("drawer-backdrop").addEventListener("click", () => setDrawer(false, true));
  $("stakes-toggle").addEventListener("click", () => changeStakes(false));
  $("stakes-cool").addEventListener("click", () => changeStakes(true));
  pauseToggle.addEventListener("click", togglePause);
  mobile.addEventListener("change", () => {
    if (mobile.matches && manualPause) togglePause();
    setDrawer(false);
  });
  $("draft-button").addEventListener("click", chaos.open);
  canvas.addEventListener("pointerdown", event => {
    if (paused || event.button !== 0 || !event.isPrimary) return;
    canvas.focus({ preventScroll: true });
    const { x, y } = world.point(event.clientX, event.clientY);
    world.aim(x, y, streetEvents);
  });
  canvas.addEventListener("keydown", event => {
    if (paused || event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (claimedCount() === 5) challenge();
    else world.aim(world.venues[state.venueProgress.findIndex(value => value < 1)].x, -38, streetEvents);
  });
  window.addEventListener("keydown", event => {
    if (cabinet.querySelector("dialog[open]") || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (event.key === "Escape" && $("cabinet").classList.contains("drawer-open")) {
      setDrawer(false, true);
      return;
    }
    if ($("cabinet").classList.contains("drawer-open") || event.target.closest?.("input, textarea, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (key === "p" && !mobile.matches && !event.repeat) {
      event.preventDefault();
      togglePause();
    }
    if (!paused && directions.has(key) && (!key.startsWith("arrow") || !event.target.closest?.(".panel"))) {
      keys.add(key);
      event.preventDefault();
    }
  });
  window.addEventListener("keyup", event => {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener("blur", () => keys.clear());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return;
    keys.clear();
    save();
  });
  $("overdrive").addEventListener("click", activateOverdrive);
  $("boss-overdrive").addEventListener("click", activateOverdrive);
  $("overdrive-hold").addEventListener("click", () => {
    state.overdriveHold = !state.overdriveHold;
    state.fullHypeTime = 0;
    save();
    updateHud();
  });
  $("lay-low").addEventListener("click", layLow);
  $("loan-action").addEventListener("click", useLoanShark);
  $("ride-flip").addEventListener("click", flipRide);
  $("ride-bank").addEventListener("click", bankRide);
  rideModal.addEventListener("cancel", event => event.preventDefault());
  chaos.modal.addEventListener("cancel", event => { if (state.bossDraft) event.preventDefault(); });
  $("boss-button").addEventListener("click", challenge);
  $("boss-retry").addEventListener("click", startBossRound);
  moveButtons.forEach((button, index) => button.addEventListener("click", () => superMove(index)));
  bossModal.addEventListener("close", () => {
    round = null;
    syncMusic();
    save();
  });
  $("settings-toggle").addEventListener("click", () => $("settings-modal").showModal());
  $("skip-tutorial").addEventListener("click", () => {
    unlock(...FEATURES);
    state.expeditionStarted = true;
    $("settings-modal").close();
    save();
    updateHud();
    toast("ALL SYSTEMS UNLOCKED", "profit");
  });
  $("reset-save").addEventListener("click", reset);
  for (const [id, key] of [["crt-toggle", "crt"], ["audio-toggle", "muted"], ["music-toggle", "music"], ["soundtrack-toggle", "studio"]]) {
    $(id).addEventListener("click", event => {
      state.settings[key] = !state.settings[key];
      applySettings();
      if (key === "muted" && !state.settings.muted) audio.unlock(event);
      if (key === "music" && state.settings.music) music.unlock(event);
      save();
    });
  }

  recalculate();
  market.reset();
  applySettings();
  syncUnlocks();
  updateAvatar();
  world.init(canvas, state.tierIndex, state.venueProgress);
  detectCombos(false);
  expireLoan();
  syncMusic();
  updateHud();
  if (state.dynastyPhase === "fallen") showFallen();
  else if (state.dynastyPhase !== "playing") showDynasty();
  else if (state.ride) {
    renderRide();
    rideModal.showModal();
  } else if (dilemmas.resume()) {
    // Resume the saved choice before other street actions.
  } else if (state.bossDraft || state.staticCredits || state.chaosCredits && !state.unlocks.overdrive) {
    prepareDraft();
    chaos.open();
  }
  syncPause();
  let lastTick = performance.now();
  setInterval(() => {
    const now = performance.now();
    const dt = Math.min((now - lastTick) / 1000, .25);
    lastTick = now;
    if (state.dynastyPhase === "playing" && !paused) {
      earn(cashPerSecond() * dt);
      if (rules.wallet) state.cash *= .98 ** dt;
      if (!rules.burn) state.heat = Math.max(0, state.heat - .006 * dt);
      raise(PASSIVE_HYPE_PER_SECOND * dt, 0);
      const heatBand = Math.floor(state.heat);
      if (heatBand >= 3 && lastHeatBand < 3) sfx("pagerAlert");
      lastHeatBand = heatBand;
      state.districtTime += dt;
      state.purchaseTime += dt;
      state.stakesCooldown = Math.max(0, state.stakesCooldown - dt);
      state.layCooldown = Math.max(0, state.layCooldown - dt);
      state.layRemaining = Math.max(0, state.layRemaining - dt);
      state.encoreCrash = Math.max(0, state.encoreCrash - dt);
      state.feastTime = Math.max(0, state.feastTime - dt);
      state.jailbreakCooldown = Math.max(0, state.jailbreakCooldown - dt);
      state.counterRaidCooldown = Math.max(0, state.counterRaidCooldown - dt);
      if (state.overdriveRemaining > 0) {
        state.overdriveRemaining = Math.max(0, state.overdriveRemaining - dt);
        if (!state.overdriveRemaining && rules.encore) state.encoreCrash = 4;
      }
      if (state.hype >= rules.driveCharge && !state.overdriveHold && !state.overdriveRemaining) {
        state.fullHypeTime += dt;
        if (state.fullHypeTime >= 5 && !state.encoreCrash) activateOverdrive();
      }
      if (rules.cats) {
        state.catClock += dt;
        if (state.catClock >= 60) {
          state.catClock -= 60;
          const crew = CREW.filter(unit => unit.id !== "mecha_bodega_cat" && state.crewCounts[unit.id] > 0);
          const lost = crew[Math.floor(Math.random() * crew.length)];
          if (lost) {
            state.crewCounts[lost.id] -= Math.ceil(state.crewCounts[lost.id] * .1);
            recalculate();
            toast("NINE LIVES CLAUSE · " + lost.name.toUpperCase() + " CREW LOST");
            save();
          }
        }
      }
    }
    if (state.dynastyPhase === "playing") {
      expireLoan();
      dilemmas.resume();
      if (state.unlocks.market) market.tick(now, () => emit("onMarketTick", "market-tick", { items: CONTRABAND, prices: state.marketPrices, inventory: state.inventory }), paused);
    }
    if (bossModal.open && round) {
      updateBoss(now);
      if (round && now >= round.autoAt && now < round.deadline) {
        superMove(round.weak === 2 ? 0 : round.weak, true);
      }
    }
    syncMusic();
    updateHud();
  }, 100);

  const held = (a, b) => Number(keys.has(a) || keys.has(b));
  let lastFrame;
  let streetAnimation = 0;
  function frame(now) {
    const dt = lastFrame === undefined ? 0 : Math.min((now - lastFrame) / 1000, .05);
    lastFrame = now;
    if (state.dynastyPhase === "playing" && !paused && !state.finalBossDefeated) {
      streetAnimation += dt * 1000;
      world.pan((held("d", "arrowright") - held("a", "arrowleft")) * dt * 330);
      world.update(dt, {
        venueProgress: state.venueProgress, crewCounts: state.crewCounts, crewPower: crewRates.turf * (state.feastTime > 0 ? 1.35 : 1),
        expeditionStarted: state.expeditionStarted, unlocks: state.unlocks, heat: state.heat,
        raidHeat: heir.raidHeat ?? 3, rivalPressure: stakes().pressure, hqHp: state.hqHp, focusMult: heir.focus ?? 1, heirName: state.heir?.name,
        overdriveRemaining: state.overdriveRemaining, rules, shockwave: has(state, "revenge_fury") ? 2 : 1,
      }, streetEvents);
    }
    world.render(state.venueProgress, claimedCount() === 5 && !state.finalBossDefeated && !state.ride && !state.bossDraft,
      streetAnimation, state.finalBossDefeated ? 0 : (state.bossHp ?? bossMaxHp()) / bossMaxHp(), state.hqHp, maxHp(state), state.contested, stakes().pressure);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setInterval(save, 2500);
  window.addEventListener("pagehide", save);
})();
