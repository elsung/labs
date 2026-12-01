
(() => {
  "use strict";

  const { TIERS, DISTRICTS, CREW, UPGRADES, CONTRABAND, TEAM, PASSIVE_HYPE_PER_SECOND, CREW_NAMES, HEIRS, DYNASTY_TECH, MARKET_DEMAND, STAGE_COUNT, LEGACY_ERAS } = window.NEON_DATA;
  const tuning = window.NEON_TUNING;
  const world = window.NEON_WORLD;
  const audio = window.NEON_SFX;
  const music = window.NEON_MUSIC;
  const anime = window.NEON_ANIME_FX;
  const chaosRules = window.NEON_CHAOS;
  const skillRules = window.NEON_SKILLS;
  const { has, maxHp } = skillRules;
  const fusionRules = window.NEON_FUSION;
  const dripRules = window.NEON_DRIP;
  const SAVE_KEY = "neon_turf_199x_v16";
  const V15_SAVE = "neon_turf_199x_v8";
  const V7_SAVE = "neon_turf_199x_v6";
  const V5_SAVE = "neon_turf_199x_v5";
  const V4_SAVE = "neon_turf_199x_v4";
  const dynastyScreen = document.getElementById("dynasty-screen");
  const V3_SAVE = "neon_turf_199x_v3";
  const PREVIOUS_SAVE = "neon_turf_199x_v2";
  const LEGACY_SAVE = "neon_turf_199x_v1";
  const COST_GROWTH = 1.16;
  const PARRY_WINDOW = .85;
  const CLASH_SECONDS = 3;
  const PUNISH_WINDOW = 2.2;
  const TELEGRAPH_SECONDS = 2.2;
  const BOSS_HYPER_RECHARGE = 4.5;
  const BOSS_GUARD_DAMAGE = .25;
  const STAKES = ["NORMAL", "SPICY", "WILD", "OVERKILL"].map((label, level) => ({
    label, payout: (100 + level * 35) / 100, pressure: (100 + level * 20) / 100,
  }));
  const RIVAL_NAMES = { brawler: "Brawler", tank: "Tank", bomber: "Bomber", champion: "Champion" };
  const PHASE_TWO_TAUNTS = [
    "BEHOLD MY OTHER ROCK!", "BRING OUT THE GOLD CHARIOT!", "THE CROWD WANTS AN ENCORE!",
    "UNLEASH THE EMERGENCY MOAT!", "PUSH THE BOILER PAST RED!", "TURN THE BASS TO ELEVENTY!",
    "MY HAIR HAS ITS OWN GRAVITY!", "WHO TOUCHED THE REWIND BUTTON?!",
  ];
  const crewStickers = fusionRules.crewArt;
  const upgradeStickers = ["item_chains", "sticker_lowrider", "item_turbotape", "tag_chrome",
    "tag_heat", "crew_hacker", "tag_bass", "sticker_crown_skull"];
  const $ = id => document.getElementById(id);
  const canvas = $("world");
  const bossModal = $("boss-modal");
  const nextAgeModal = $("next-age-modal");
  const tempoBanners = [...document.querySelectorAll(".tempo-banner")];
  const fallenModal = $("fallen-modal");
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
  const modes = [...document.querySelectorAll("[data-mode]")];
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
  let selectedTab = tabs[0];
  let ageTimer;
  let heir;
  let avatarRequest = 0;

  const cabinet = $("cabinet");
  const pauseToggle = $("pause-toggle");
  let manualPause = false;
  let paused = false;

  function syncPause() {
    paused = manualPause || cabinet.classList.contains("drawer-open") || Boolean(cabinet.querySelector("dialog[open]"));
    $("planning-badge").hidden = !paused;
    cabinet.classList.toggle("planning", paused);
    if (paused) keys.clear();
    pauseToggle.setAttribute("aria-pressed", String(manualPause));
  }

  function togglePause() {
    manualPause = !manualPause;
    pauseToggle.textContent = manualPause ? "▶" : "⏸";
    pauseToggle.setAttribute("aria-label", manualPause ? "Resume street" : "Pause street");
    syncPause();
  }

  new MutationObserver(syncPause).observe(cabinet, { subtree: true, attributes: true, attributeFilter: ["open"] });

  function initialState() {
    return {
      hqHp: 100, runClaims: 0, runLegacyRep: 0,
      cloutPoints: 0, skills: [], firstClaims: Array(STAGE_COUNT).fill(false),
      stakesLevel: 0, v13: true,
      cash: 0, totalCash: 0, clout: 0, tierIndex: 0,
      venueProgress: Array(STAGE_COUNT).fill(0), hype: 0, overdriveRemaining: 0,
      prestigeCount: 0, prestigeMult: 1,
      dynastyPhase: "first",
      legacyRep: 0, tech: [], heir: null, heirChoices: [],
      crewCounts: Object.fromEntries(CREW.map(unit => [unit.id, 0])),
      fusions: {},
      ownedUpgrades: [],
      marketSpot: 0, marketDemand: Array(STAGE_COUNT).fill(MARKET_DEMAND),
      marketPrices: Object.fromEntries(CONTRABAND.map(item => [item.id, item.basePrice])),
      inventory: Object.fromEntries(CONTRABAND.map(item => [item.id, 0])),
      marketAvgPrices: Object.fromEntries(CONTRABAND.map(item => [item.id, 0])),
      stats: { taps: 0, recruits: 0, bossesDefeated: 0, overdrives: 0, claims: 0, bribes: 0, pickups: 0 },
      settings: { crt: true, muted: false, music: true, studio: true, ostDefaultV11b: true },
      bossGate: false, bossHp: null, bossDuel: null, readyForAge: false, finalBossDefeated: false,
      chaosCredits: 0, chaosDeals: [], chaosDraft: [], comboLog: [],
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
      const current = latest ?? localStorage.getItem(V15_SAVE) ?? localStorage.getItem(V7_SAVE) ?? localStorage.getItem(V5_SAVE);
      const v4 = localStorage.getItem(V4_SAVE);
      const previous = current ?? v4 ?? localStorage.getItem(V3_SAVE) ?? localStorage.getItem(PREVIOUS_SAVE);
      const saved = JSON.parse(previous ?? localStorage.getItem(LEGACY_SAVE));
      if (!saved || typeof saved !== "object") return result;
      if (previous === null) migrate(saved);
      for (const [key, value] of Object.entries(result)) {
        if (typeof value === "number" && Number.isFinite(saved[key]) && saved[key] >= 0) result[key] = saved[key];
      }
      for (const key of ["crewCounts", "marketPrices", "inventory", "stats"]) {
        for (const item of Object.keys(result[key])) {
          const number = saved[key]?.[item];
          if (!Number.isFinite(number) || number < 0) continue;
          const capped = Math.min(number, key === "crewCounts" ? 4800 : Number.MAX_SAFE_INTEGER);
          result[key][item] = key === "marketPrices" ? capped : Math.floor(capped);
        }
      }
      for (const unit of CREW) {
        const jailed = saved.jailedCrew?.[unit.id];
        if (Number.isFinite(jailed) && jailed > 0) result.crewCounts[unit.id] = Math.min(4800, result.crewCounts[unit.id] + Math.floor(jailed));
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
      const legacy = latest === null;
      result.tierIndex = legacy
        ? LEGACY_ERAS[Math.min(LEGACY_ERAS.length - 1, Math.floor(result.tierIndex))]
        : Math.min(TIERS.length - 1, Math.floor(result.tierIndex));
      if (legacy) {
        const oldProgress = saved.venueProgress || [];
        saved.venueProgress = result.venueProgress.map((_, i) => {
          const value = oldProgress[Math.floor(i / 2)];
          return Number.isFinite(value) ? Math.max(0, Math.min(1, value * 2 - i % 2)) : 0;
        });
        if (saved.venueProgress.every(value => value === 1) &&
            !(saved.readyForAge || saved.ride || saved.bossDraft || saved.finalBossDefeated)) {
          saved.venueProgress[STAGE_COUNT - 1] = .995;
          saved.bossGate = true;
        }
        saved.firstClaims = result.firstClaims.map((_, i) => saved.venueProgress[i] === 1);
        const oldDemand = saved.marketDemand;
        saved.marketDemand = result.marketDemand.map((value, i) => i % 2 ? value : oldDemand?.[i / 2]);
        result.marketSpot *= 2;
      }
      result.marketSpot = Math.min(STAGE_COUNT - 1, Math.floor(result.marketSpot));
      const activeTier = TIERS[result.tierIndex];
      result.fusions = fusionRules.restore(saved.fusions);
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
      result.skills = skillRules.restore(saved.skills);
      result.chaosDeals = chaosRules.restore(saved.chaosDeals);
      result.comboLog = Array.isArray(saved.comboLog) ? [...new Set(saved.comboLog.filter(name =>
        ["ENDLESS DROP", "FIVE-STAR DIVIDEND", "CAT SINGULARITY", "STATIC CROWN"].includes(name)))] : [];
      result.chaosCredits = Math.min(10, Math.floor(result.chaosCredits));
      if (current === null && v4 === null) {
        const owned = result.venueProgress.filter(value => value === 1).length;
        result.chaosCredits = Math.max(result.chaosCredits, Math.floor(owned / 2));
        // Older maps could be captured out of order. Preserve total progress on the new front.
        const total = result.venueProgress.reduce((sum, value) => sum + value, 0);
        result.venueProgress = result.venueProgress.map((_, i) => Math.max(0, Math.min(1, total - i)));
      }
      if (saved.v13 && result.chaosCredits) {
        result.chaosDraft = chaosRules.restore(saved.chaosDraft).filter(id => !result.chaosDeals.includes(id)).slice(0, 2);
      }
      const owned = result.venueProgress.filter(value => value === 1).length;
      result.readyForAge = owned === STAGE_COUNT && Boolean(saved.readyForAge || saved.ride || saved.bossDraft);
      if (result.readyForAge && Number.isFinite(saved.ride?.pot) && saved.ride.pot > 0 && !saved.ride.lost) {
        result.cash += saved.ride.pot;
        result.totalCash += saved.ride.pot;
      }
      result.firstClaims = result.venueProgress.map((value, i) => value === 1 || saved.firstClaims?.[i] === true);
      result.stakesLevel = Math.min(STAKES.length - 1, Math.floor(result.stakesLevel));
      result.marketDemand = result.marketDemand.map((value, i) => Number.isInteger(saved.marketDemand?.[i])
        ? Math.max(0, Math.min(MARKET_DEMAND, saved.marketDemand[i])) : value);
      result.cloutPoints = Math.floor(result.cloutPoints);
      if (latest === null && saved.cloutPoints === undefined) {
        const bosses = result.tierIndex + Number(Boolean(result.readyForAge || saved.finalBossDefeated));
        result.cloutPoints = result.tierIndex * STAGE_COUNT + owned + 2 * bosses;
      }
      const veteran = current === null || result.tierIndex > 0 || result.prestigeCount > 0;
      result.hqHp = Math.min(maxHp(result), result.hqHp);
      result.dynastyPhase = ["first", "choose", "playing", "fallen"].includes(saved.dynastyPhase) ? saved.dynastyPhase : "playing";
      if (result.dynastyPhase === "playing" && result.hqHp === 0) result.dynastyPhase = "fallen";
      if (!Number.isFinite(saved.runClaims) && result.dynastyPhase === "playing") result.runClaims = result.tierIndex * STAGE_COUNT + owned;
      result.tech = Array.isArray(saved.tech) ? DYNASTY_TECH.filter(tech => saved.tech.includes(tech.id)).map(tech => tech.id) : [];
      result.heir = readHeir(saved.heir);
      if (Array.isArray(saved.heirChoices)) {
        const choices = saved.heirChoices.map(readHeir).filter(Boolean);
        if (new Set(choices.map(choice => choice.id)).size === 3 && choices.length === 3) result.heirChoices = choices;
      }

      if (veteran && current === null) {
        const completed = result.tierIndex + Number(Boolean(result.readyForAge || saved.finalBossDefeated));
        result.legacyRep = 75 * result.prestigeCount + 5 * completed * (completed + 1) / 2;
      }
      const loadedRules = runRules(result);
      chaosRules.prepare(result);
      result.hype = Math.min(loadedRules.driveCharge, result.hype);
      result.overdriveRemaining = Math.min(loadedRules.driveSeconds, result.overdriveRemaining);
      result.finalBossDefeated = result.tierIndex === TIERS.length - 1 && saved.finalBossDefeated === true;
      const gate = activeTier.bosses.find(boss => boss.stage === result.venueProgress.findIndex(value => value < 1) + 1);
      result.bossGate = Boolean(gate && saved.bossGate && !result.readyForAge && !result.finalBossDefeated);
      if (result.bossGate && Number.isFinite(saved.bossHp) && saved.bossHp > 0) {
        result.bossHp = Math.min(gate.hp * loadedRules.bossHp, saved.bossHp);
      }
      if (result.finalBossDefeated) result.venueProgress.fill(1);
      if (result.readyForAge || result.finalBossDefeated) result.bossHp = 0;
      else if (result.dynastyPhase === "playing" && result.bossHp != null && saved.bossDuel) result.bossDuel = restoreDuel(saved.bossDuel, gate);
      result.drip = dripRules.restore(saved.drip);
      if (legacy && saved.drip) result.drip.maxEra = LEGACY_ERAS[Math.min(LEGACY_ERAS.length - 1, result.drip.maxEra)];
      if (!saved.drip) dripRules.restoreTrophies(result);
      // Keep earned legacy sticker IDs when converting the equipped cards.
      if (Array.isArray(saved.chaosDeals)) {
        const earned = new Set(result.drip.earned);
        for (const card of window.NEON_DATA.CHAOS_DEALS) if (saved.chaosDeals.includes(card.id)) earned.add(card.id);
        result.drip.earned = [...earned];
      }
      dripRules.capture(result);
    } catch {
      // Storage can be unavailable or contain a damaged save.
    }
    return result;
  }

  function save() {
    dripRules.capture(state);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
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
    heir = HEIRS.find(candidate => candidate.id === state.heir?.id) || {};
    rules = runRules(state);
    multipliers = { street: 1, income: 1, hype: 1 };
    for (const upgrade of UPGRADES) {
      if (state.ownedUpgrades.includes(upgrade.id)) multipliers[upgrade.effect] += upgrade.bonus;
    }
    const hybrids = fusionRules.owned(state);
    crewRates = { cash: 0, turf: 0, count: 0, hybrids, fusionPower: 0, clubCash: 0, push: 0, guard: 0 };
    for (const unit of CREW) {
      const count = state.crewCounts[unit.id];
      crewRates.count += count;
      crewRates.cash += count * crewIncome(unit);
      crewRates.turf += count * crewPower(unit);
    }
    crewRates.clubCash = state.crewCounts.club_bouncer * crewIncome(CREW[4]);
    let fusionHype = 0;
    for (const { recipe, count } of hybrids) {
      crewRates.count += count;
      crewRates.fusionPower += count * hybridPower(recipe);
      for (const [slot, index] of recipe.parents.entries()) {
        const income = crewIncome(CREW[index]) * count * recipe.cost[slot];
        crewRates.cash += income;
        if (CREW[index].id === "club_bouncer") crewRates.clubCash += income;
      }
      crewRates.push = Math.max(crewRates.push, recipe.push || 0);
      crewRates.guard = Math.max(crewRates.guard, recipe.guard || 0);
      fusionHype = Math.max(fusionHype, recipe.hype || 0);
    }
    crewRates.turf += crewRates.fusionPower;
    rules.hype *= 1 + fusionHype;
  }

  function crewPower(unit) {
    return unit.baseTurfRate * (has(state, "iron_knuckles") ? 1.3 : 1);
  }

  function upgradePower() {
    return 1 + Math.min(.4, state.ownedUpgrades.length * .07);
  }

  function hybridPower(recipe) {
    return recipe.power * recipe.parents.reduce((power, index) => power + crewPower(CREW[index]), 0);
  }

  function guardBlock(damageFactor) {
    return Math.min(.95, (1 - damageFactor) * (1 + crewRates.guard));
  }

  function crewIncome(unit) {
    return unit.id === "lookout_kid" && heir.noLookoutIncome ? 0 : unit.baseCps;
  }

  function runRules(run) {
    const traits = HEIRS.find(candidate => candidate.id === run.heir?.id) || {};
    const effects = chaosRules.effects(run);
    effects.hype *= (traits.hype ?? 1) * (run.tech.includes("faster_hype") ? 1.25 : 1);
    effects.bossHp = traits.bossHp ?? 1;
    effects.assist *= (traits.focus ?? 1) * (has(run, "revenge_fury") ? 1.25 : 1);
    effects.marketProfit = (traits.market ?? 1) * (has(run, "bail_bondsman") ? 1.3 : 1);
    if (has(run, "hype_reactor")) effects.hype *= 1.35;
    return effects;
  }

  function districtScale() {
    return tier().incomeMult * state.prestigeMult;
  }

  function incomeMultiplier() {
    return rules.payout * (has(state, "syndicate_overlord") ? 1.25 : 1) *
      (state.overdriveRemaining > 0 ? rules.driveCash : 1);
  }

  function changeStakes(delta) {
    if (paused || state.dynastyPhase !== "playing" || state.bossGate || claimedCount() === STAGE_COUNT || world.encounter(state.stakesLevel).phase === "peak") return;
    const next = state.stakesLevel + delta;
    if (!STAKES[next]) return;
    state.stakesLevel = next;
    sfx(delta > 0 ? "pagerAlert" : "cashChime");
    save();
    updateHud();
  }

  function streetValue(base, stakesLevel = 0) {
    return Math.round(base * districtScale() * multipliers.street * incomeMultiplier() * STAKES[stakesLevel].payout);
  }

  function cashPerSecond() {
    const clubBonus = (state.venueProgress[0] >= 1 ? .2 : 0) + crewRates.clubCash;
    return (crewRates.cash + claimedCount() * .2 + clubBonus * ((heir.club ?? 1) - 1)) *
      districtScale() * multipliers.income * incomeMultiplier();
  }

  function repairCost() {
    return 30 * districtScale();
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
    toast("HQ REPAIRED · " + Math.ceil(state.hqHp) + "/" + maxHp(state) + " HP", "profit");
    sfx("purchase");
    save();
    updateHud();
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

  function damageHQ(amount, cause) {
    if (state.dynastyPhase !== "playing") return;
    state.hqHp = Math.max(0, state.hqHp - amount);
    if (!bossModal.open) {
      world.hqImpact(amount);
      anime.hqHit();
    }
    sfx("strike");
    if (state.hqHp === 0) {
      state.overdriveRemaining = 0;
      state.bossDuel = round = null;
      if (bossModal.open) bossModal.close();
      state.dynastyPhase = "fallen";
      awardLegacy(state.tierIndex + 1);
      keys.clear();
      setDrawer(false);
      clearTimeout(ageTimer);
      $("age-banner").hidden = true;
      showFallen();
      if (cause) {
        setText($("fallen-cause"), cause + " · −" + amount + " HQ HP");
        $("fallen-cause").hidden = false;
      }
    }
    save();
    updateHud();
    return state.dynastyPhase === "fallen";
  }

  function activeBoss() {
    const index = state.venueProgress.findIndex(value => value < 1);
    return state.bossGate ? tier().bosses.find(boss => boss.stage === index + 1) : null;
  }

  function bossMaxHp(boss = activeBoss()) {
    return boss.hp * rules.bossHp;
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
    audio[sounds[name] || name](tier().artEra);
  }

  function toast(message, tone = "", duration = 2400) {
    const notice = $("event-toast");
    notice.dataset.tone = tone;
    notice.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { notice.textContent = ""; }, duration);
  }

  function cutin(id, extra = {}) {
    emit("onCutin", "cutin", { id, tierIndex: state.tierIndex, ...extra });
  }

  function raise(hype) {
    if (state.overdriveRemaining > 0) return;
    const gain = hype * multipliers.hype * rules.hype;
    state.hype = Math.min(rules.driveCharge, state.hype + gain);
  }

  function teamCommand(action) {
    if (paused || state.dynastyPhase !== "playing" || !world.command(action, { rules, overdriveRemaining: state.overdriveRemaining }, streetEvents)) return;
    state.stats.taps++;
    const assist = action === "assist";
    raise(assist ? 4 : 3);
    sfx(assist ? "rallyHorn" : "comicPunch");
    if (assist) toast(TEAM.assists[state.tierIndex].toUpperCase(), "comic", 1300);
    updateHud();
  }

  function claim(index, stakesLevel) {
    if (tier().bosses.some(boss => boss.stage === index + 1)) {
      state.venueProgress[index] = .995;
      state.bossGate = true;
      save();
      updateHud();
      challenge();
      return;
    }
    captureStage(index, stakesLevel);
    save();
    updateHud();
  }

  function captureStage(index, stakesLevel) {
    state.venueProgress[index] = 1;
    const amount = streetValue(14 + index * 4 + (has(state, "lucky_dice") ? 3 : 0), stakesLevel);
    if (!state.firstClaims[index]) {
      state.firstClaims[index] = true;
      state.cloutPoints++;
      state.stats.claims++;
      state.runClaims++;
      awardLegacy((state.tierIndex + 1) * (state.tech.includes("legacy_gain") ? 2.4 : 2));
      if (index === 1 || index === 3 || index === 7) chaosRules.award(state);
    }
    earn(amount);
    world.claim(index, "+$" + formatNumber(amount));
    raise(9);
    sfx("claim");
  }

  function collect(drop) {
    earn(drop.value);
    state.stats.pickups++;
    sfx("cashChime");
    save();
  }

  function chooseDeal(id, removed) {
    const card = chaosRules.pick(state, id, removed);
    if (!card) return false;
    recalculate();
    toast(card.name.toUpperCase() + " EQUIPPED", "profit");
    sfx("purchase");
    save();
    updateHud();
    return true;
  }

  function activateOverdrive() {
    if (state.dynastyPhase !== "playing" || paused && !round || state.hype < rules.driveCharge ||
        state.overdriveRemaining > 0 || state.finalBossDefeated || state.readyForAge) return;
    state.hype = 0;
    state.overdriveRemaining = rules.driveSeconds;
    state.stats.overdrives++;
    if (has(state, "hype_reactor")) healHQ(15);
    sfx("overdrive");
    cutin("cutin_overdrive");
    if (round) {
      bossCombo(24);
      strikeBoss(.10);
    } else world.hyper(streetEvents);
    syncMusic();
    save();
    updateHud();
  }

  function batchCost(unit, owned, quantity) {
    if (!quantity) return 0;
    return Math.max(1, Math.ceil(unit.baseCost * (heir.cost ?? 1) * rules.crewDiscount * COST_GROWTH ** owned *
      Math.expm1(quantity * Math.log(COST_GROWTH)) / (COST_GROWTH - 1) - 1e-9));
  }

  function buyQuote(unit) {
    const owned = state.crewCounts[unit.id];
    const cap = 4800 - owned;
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
    if (unit.era > state.tierIndex) return;
    const { quantity, cost } = buyQuote(unit);
    if (!quantity || cost > state.cash) return;
    const firstRecruit = crewRates.count === 0;
    state.cash -= cost;
    state.crewCounts[unit.id] += quantity;
    state.stats.recruits += quantity;
    recalculate();
    if (firstRecruit) cutin("cutin_crew_rising");
    sfx("purchase");
    save();
    updateHud();
  }

  function forge(id) {
    const recipe = fusionRules.forge(state, id);
    if (!recipe) return;
    recalculate();
    cutin("cutin_fusion", { recipe });
    toast("🧬 FUSED!! · " + recipe.name, "profit", 3000);
    sfx("purchase");
    save();
    updateHud();
  }

  function availableUpgrades() {
    const first = Math.min(state.tierIndex, UPGRADES.length - 2);
    return [...UPGRADES.slice(first), ...UPGRADES.slice(0, first)]
      .filter(item => !state.ownedUpgrades.includes(item.id)).slice(0, 2);
  }

  function upgrade(item) {
    const cost = item.cost;
    if (!availableUpgrades().includes(item) || state.cash < cost) return;
    state.cash -= cost;
    state.ownedUpgrades.push(item.id);
    recalculate();
    sfx("purchase");
    save();
    updateHud();
  }

  function completeBoss() {
    const boss = activeBoss();
    if (!boss || state.dynastyPhase !== "playing") return false;
    const finished = boss.rank === 2;
    state.bossGate = false;
    state.bossHp = null;
    state.bossDuel = round = null;
    captureStage(boss.stage - 1, state.stakesLevel);
    state.stats.bossesDefeated++;
    state.cloutPoints += finished ? 2 : 1;
    awardLegacy((state.tierIndex + 1) * (boss.rank + 3) * (state.tech.includes("legacy_gain") ? 1.2 : 1));
    const reward = streetValue([32, 50, has(state, "lucky_dice") ? 80 : 65][boss.rank], state.stakesLevel);
    earn(reward);
    if (!finished) healHQ(boss.rank === 0 ? 24 : 36);
    const hype = [18, 28, 38][boss.rank];
    state.hype = Math.min(rules.driveCharge, state.hype + hype);
    state.clout += (boss.rank + 1) * 100 / 3 * (state.tierIndex + 1);
    if (!state.drip.trophies.includes(boss.id)) state.drip.trophies.push(boss.id);
    state.readyForAge = finished;
    if (bossModal.open) bossModal.close();
    if (finished) showNextAge();
    else toast(boss.name + " KO · +$" + formatNumber(reward) + " · +" + hype + " HYPE", "profit");
    syncMusic();
    sfx("victory");
    cutin("cutin_boss_victory", { boss });
    save();
    updateHud();
    return true;
  }

  function showNextAge() {
    if (!state.readyForAge || cabinet.querySelector("dialog[open]")) return;
    const next = TIERS[state.tierIndex + 1];
    setText($("next-age-name"), next ? next.date + " · " + next.name : "ALL EIGHT PERIODS CONQUERED");
    setText($("advance-age"), next ? "🏛️ READY FOR NEXT AGE" : "♛ CLAIM THE TIMELINE");
    nextAgeModal.showModal();
  }

  function advanceDistrict() {
    if (!state.readyForAge || !nextAgeModal.open) return;
    state.readyForAge = false;
    nextAgeModal.close();
    anime.dismiss();
    state.bossHp = null;
    if (state.tierIndex === TIERS.length - 1) {
      state.finalBossDefeated = true;
      toast("GALACTIC SYNDICATE CONQUERED", "profit", 3600);
      save();
      updateHud();
      return;
    }
    state.tierIndex++;
    state.venueProgress.fill(0);
    state.firstClaims.fill(false);
    state.marketDemand.fill(MARKET_DEMAND);
    state.marketSpot = 0;
    market.reset();
    state.hqHp = maxHp(state);
    updateAvatar();
    world.reset(state.tierIndex, state.venueProgress);
    sfx("tierUp");
    const message = "🏛️ AGE UP · " + tier().name + " · " + TEAM.inventions[state.tierIndex];
    const banner = $("age-banner");
    clearTimeout(ageTimer);
    setText($("age-message"), message);
    banner.hidden = false;
    ageTimer = setTimeout(() => { banner.hidden = true; }, 4400);
    syncMusic();
    save();
    updateHud();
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
    recalculate();
    if (choosing) {
      state.cash = heir.cash ?? 0;
      state.crewCounts.mecha_bodega_cat = heir.cats ?? 0;
      state.chaosDeals = chaosRules.restore([heir.deal]);
      if (state.tech.includes("starting_crew")) {
        state.crewCounts.lookout_kid = 3;
        state.crewCounts.hover_lowrider = 1;
      }
      state.cloutPoints += Number(state.tech.includes("opening_hand")) + Number(state.tech.includes("reroll"));
      recalculate();
    }
    dynastyScreen.close();
    market.reset();
    updateHud();
    save();
    if (keyboard) canvas.focus({ preventScroll: true });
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
      chaosCredits: takeover ? state.chaosCredits : 0,
      legacyRep: state.legacyRep,
      tech: state.tech,
      dynastyPhase: "choose",
      comboLog: state.comboLog,
      drip: state.drip,
    });
    state = next;
    skills.reset();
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
    setDrawer(false);
    showDynasty();
    updateHud();
  }

  function challenge() {
    if (state.dynastyPhase !== "playing" || cabinet.querySelector("dialog[open]") || state.readyForAge) return;
    if (state.finalBossDefeated) {
      nextDynasty();
      return;
    }
    const boss = activeBoss();
    if (!boss) return;
    const challengedState = state;
    const resolve = () => state === challengedState && activeBoss() === boss && completeBoss();
    if (emit("onBossChallenge", "boss-challenge", { boss, tierIndex: state.tierIndex, resolve }) === false) return;
    if (state !== challengedState || activeBoss() !== boss || state.dynastyPhase !== "playing") return;
    state.bossHp ??= bossMaxHp(boss);
    if (!state.bossDuel) healHQ(boss.rank === 2 && state.stakesLevel === 0 ? maxHp(state) : 30);
    round = state.bossDuel ??= restoreDuel({}, boss);
    anime.portrait($("boss-art"), boss, state.tierIndex);
    setText($("boss-title"), boss.title.toUpperCase());
    setText($("boss-name"), boss.name);
    setText($("boss-crew"), crewRates.count ? "CREW AUTO-FIRE · " + formatNumber(crewRates.count) : "SOLO SHOWDOWN");
    setText($("boss-quote"), "“" + (round.phaseTwo ? PHASE_TWO_TAUNTS[state.tierIndex] : boss.quote) + "”");
    keys.clear();
    $("boss-impact-word").hidden = true;
    bossModal.showModal();
    setText($("boss-status"), "Tap weak points. Guard in the last flash to parry.");
    renderBoss();
    syncMusic();
    cutin("cutin_boss_challenge", { boss });
    save();
  }

  function restoreDuel(saved, boss) {
    const timer = (value, max, fallback = 0) => Number.isFinite(value) ? Math.max(0, Math.min(value, max)) : fallback;
    return {
      wait: timer(saved.wait, 7, 3.2), charge: timer(saved.charge, TELEGRAPH_SECONDS),
      hyper: timer(saved.hyper ?? saved.moves?.[0], BOSS_HYPER_RECHARGE), punish: timer(saved.punish, PUNISH_WINDOW),
      guarded: saved.guarded === true, patched: saved.patched === true || saved.patch > 0,
      phaseTwo: boss.rank > 0 && saved.phaseTwo === true, hits: 0, chain: 0,
      shield: Math.floor(timer(saved.shield, boss.shield, boss.shield)),
      weak: timer(saved.weak, 2.2), weakWait: timer(saved.weakWait, 5, 1.2), weakSide: saved.weakSide === true,
      meter: timer(saved.meter, 100), clash: timer(saved.clash, CLASH_SECONDS),
      clashUsed: saved.clashUsed === true, clashTaps: Math.floor(timer(saved.clashTaps, 12)),
    };
  }

  function renderBoss() {
    const boss = activeBoss();
    const charging = round.charge > 0 && !round.clash;
    const parry = charging && round.charge <= PARRY_WINDOW;
    bossModal.dataset.charging = charging;
    bossModal.dataset.phase = round.phaseTwo ? "2" : "1";
    bossModal.dataset.rank = boss.rank;
    $("boss-health").max = bossMaxHp(boss);
    $("boss-health").value = state.bossHp;
    setText($("boss-hp"), formatNumber(Math.ceil(state.bossHp)));
    $("boss-hq-health").max = maxHp(state);
    $("boss-hq-health").value = state.hqHp;
    setText($("boss-hq-hp"), Math.ceil(state.hqHp) + "/" + maxHp(state));
    setText($("boss-shield"), round.shield ? "ARMOR " + "◆".repeat(round.shield) : "ARMOR BROKEN");
    setText($("boss-attack"), round.clash ? "FINISHER WINDOW" : charging ? boss.attack : round.punish > 0 ? "💥 STAGGERED · ×2 DAMAGE" :
      round.phaseTwo ? "🔥 PHASE 2 · OVERDRIVE" : "WATCH FOR THE WINDUP");
    setText($("boss-clock"), (charging ? round.charge : round.punish || round.wait).toFixed(1) + "s");
    $("boss-countdown").max = round.phaseTwo ? 1.55 : TELEGRAPH_SECONDS;
    $("boss-countdown").value = round.charge;
    const guard = $("boss-parry");
    guard.disabled = !charging || !!round.clash || round.guarded && !parry;
    guard.dataset.parry = parry;
    setText(guard.lastElementChild, parry ? "🛡️ PARRY NOW!" : round.guarded ? "GUARD SET" :
      Math.round(guardBlock(BOSS_GUARD_DAMAGE) * 100) + "% BLOCK · G");
    const hyper = $("boss-hyper");
    hyper.disabled = round.hyper > 0;
    setText(hyper.lastElementChild, round.hyper > 0 ? round.hyper.toFixed(1) + "s RECHARGE" :
      round.punish > 0 ? "×2 DAMAGE" : "READY · H");
    $("boss-patch").disabled = round.patched || state.hqHp >= maxHp(state);
    setText($("boss-patch").lastElementChild, round.patched ? "USED" : "+35 HP · 1 USE");
    const weak = $("boss-weak");
    weak.hidden = !round.weak || !!round.clash;
    weak.dataset.side = round.weakSide ? "right" : "left";
    setText(weak.querySelector("small"), boss.weak + " · F");
    const clash = $("boss-clash");
    clash.hidden = !round.clash;
    $("clash-clock").value = round.clash;
    setText($("clash-taps"), round.clashTaps + "/" + clashTarget() + " · " + round.clash.toFixed(1) + "s");
    $("boss-clash-meter").value = round.meter;
    setText($("boss-meter"), round.clashUsed ? "CLASH SPENT" : "CLASH " + Math.floor(round.meter) + "%");
    const combo = $("boss-combo");
    combo.hidden = !round.chain;
    combo.classList.toggle("hyper", state.overdriveRemaining > 0);
    setText(combo, round.hits + " HIT!!" + (state.overdriveRemaining > 0 ? " HYPER COMBO!!" : ""));
  }

  function endWindup() {
    round.wait = (round.phaseTwo ? 4.3 : 5.2) - activeBoss().rank * .35;
    round.charge = 0;
    round.guarded = false;
  }

  function bossCombo(hits) {
    round.hits = (round.chain ? round.hits : 0) + hits;
    round.chain = 5.3;
  }

  function checkBossPhase() {
    const boss = activeBoss();
    const ratio = state.bossHp / bossMaxHp(boss);
    if (boss.rank > 0 && !round.phaseTwo && ratio <= .5) {
      round.phaseTwo = true;
      round.charge = Math.min(1.55, round.charge);
      round.wait = Math.min(2.6, round.wait);
      setText($("boss-quote"), "“" + PHASE_TWO_TAUNTS[state.tierIndex] + "”");
      setText($("boss-status"), "🔥 PHASE 2: OVERDRIVE!");
      cutin("cutin_super_move", { boss, words: "PHASE 2: OVERDRIVE!" });
    }
    if (!round.clashUsed && (round.meter >= 100 || ratio <= .25)) {
      round.meter = 100;
      round.clashUsed = true;
      round.clash = CLASH_SECONDS;
      round.weak = 0;
      setText($("boss-status"), "🔥 CLASH READY · RAPID TAP!");
      anime.bossImpact("CLASH READY!", "clash");
    }
  }

  function updateBoss(dt) {
    const boss = activeBoss();
    round.hyper = Math.max(0, round.hyper - dt);
    round.punish = Math.max(0, round.punish - dt);
    round.chain = Math.max(0, round.chain - dt);
    const passive = [.035, .030, .028][boss.rank] + Math.min(.008, Math.log1p(crewRates.count) * .0015 + crewRates.hybrids.length * .001);
    const drive = state.overdriveRemaining > 0 ? 2 : 1;
    const wasClashing = round.clash > 0;
    if (wasClashing) {
      round.clash = Math.max(0, round.clash - dt);
      if (!round.clash && round.clashTaps) finishClash();
      if (!round) return;
    }
    const passiveDamage = passive * dt * drive * (round.punish > 0 ? 2 : 1);
    state.bossHp = Math.max(wasClashing && round.clash ? 1 : 0, state.bossHp - bossMaxHp(boss) * passiveDamage);
    if (!state.bossHp) {
      completeBoss();
      return;
    }
    checkBossPhase();
    if (round.clash) {
      renderBoss();
      return;
    }
    round.weak = Math.max(0, round.weak - dt);
    round.weakWait = Math.max(0, round.weakWait - dt);
    if (!round.weakWait) {
      round.weak = 2.2;
      round.weakWait = round.phaseTwo ? 3.5 : 4.2;
      round.weakSide = !round.weakSide;
    }
    if (round.charge > 0) {
      round.charge = Math.max(0, round.charge - dt);
      if (!round.charge) {
        const guarded = round.guarded;
        const block = guardBlock(BOSS_GUARD_DAMAGE);
        const damage = bossDamage(boss) * (guarded ? 1 - block : 1);
        endWindup();
        if (!guarded) round.chain = 0;
        setText($("boss-status"), (guarded ? "🛡️ GUARD · " + Math.round(block * 100) + "% BLOCK" : "💥 BOSS HIT!") + " · −" + formatNumber(damage) + " HQ HP");
        anime.duelImpact(guarded, round.phaseTwo);
        if (damageHQ(damage, boss.attack)) return;
      }
    } else if (!round.punish) {
      round.wait = Math.max(0, round.wait - dt);
      if (!round.wait) {
        round.charge = round.phaseTwo ? 1.55 : TELEGRAPH_SECONDS;
        sfx("pagerAlert");
      }
    }
    renderBoss();
  }

  function bossDamage(boss) {
    return 6 + boss.rank * 2 + (round.phaseTwo ? 3 : 0) + Math.floor(state.tierIndex / 3) + state.stakesLevel;
  }

  function parryBoss() {
    if (!round?.charge || round.clash) return;
    if (round.charge > PARRY_WINDOW) {
      if (round.guarded) return;
      round.guarded = true;
      setText($("boss-status"), "🛡️ GUARD SET · TAP AGAIN ON THE FLASH");
      renderBoss();
      save();
      return;
    }
    const damage = bossDamage(activeBoss()) * .15;
    endWindup();
    round.punish = PUNISH_WINDOW;
    round.meter = Math.min(100, round.meter + 22);
    bossCombo(12);
    setText($("boss-status"), "⚡ PARRIED!! · 85% BLOCK · 12% REFLECTED");
    anime.duelImpact(true);
    anime.bossImpact("PARRIED!!", "parry");
    if (damageHQ(damage, activeBoss().attack)) return;
    strikeBoss(.12);
  }

  function strikeBoss(fraction) {
    state.bossHp = Math.max(round.clash ? 1 : 0, state.bossHp - bossMaxHp() * fraction);
    if (!state.bossHp) completeBoss();
    else {
      checkBossPhase();
      renderBoss();
      save();
    }
  }

  function crushWeakPoint() {
    if (!round?.weak || round.clash) return;
    round.weak = 0;
    const broke = round.shield > 0 && --round.shield === 0;
    round.meter = Math.min(100, round.meter + 32);
    if (broke) {
      endWindup();
      round.punish = PUNISH_WINDOW;
    }
    const words = broke ? "ARMOR SHATTERED!!" : "CRIT!!";
    setText($("boss-status"), words);
    anime.bossHit(false);
    anime.bossImpact(words, "weak");
    sfx("strike");
    bossCombo(8);
    strikeBoss((round.shield ? .075 : .10) * (round.punish ? 2 : 1));
  }

  function clashTarget() {
    return Math.max(5, 10 - Math.floor(Math.log2(1 + crewRates.hybrids.reduce((total, item) => total + item.count, 0)) * 2));
  }

  function tapClash() {
    if (!round?.clash) return;
    round.clashTaps++;
    if (round.clashTaps >= clashTarget()) finishClash();
    else {
      renderBoss();
      save();
    }
  }

  function finishClash() {
    const full = round.clashTaps >= clashTarget();
    const damage = full ? .48 : .22 * round.clashTaps / clashTarget();
    round.clash = 0;
    const recipe = crewRates.hybrids[0]?.recipe;
    const words = full ? recipe?.call || "OVERLORD + CREW FINISHER!!" : "CREW CLASH!!";
    setText($("boss-status"), words);
    anime.bossHit(full);
    anime.bossImpact(words, "clash");
    sfx("strike");
    bossCombo(full ? 36 : 12);
    if (full) {
      const boss = activeBoss();
      earn(streetValue(25 + boss.rank * 12, state.stakesLevel));
      if (!state.drip.earned.includes("arcade_finisher")) state.drip.earned.push("arcade_finisher");
    }
    strikeBoss(damage);
    cutin("cutin_super_move", { words, recipe });
  }

  function superMove() {
    if (!round || round.hyper > 0) return;
    const punish = round.punish > 0;
    const hyper = state.overdriveRemaining > 0;
    const damage = (.083 + Math.min(.012, Math.log1p(crewRates.count) * .002)) *
      (punish ? 2 : 1) * (hyper ? 2 : 1) * (round.shield ? .72 : 1);
    round.hyper = BOSS_HYPER_RECHARGE;
    bossCombo(punish ? 24 : 16);
    const words = punish ? "HYPER PUNISH ×2!" : "TEAM HYPER!!";
    setText($("boss-status"), "💥 " + words);
    sfx("strike");
    anime.bossHit(state.bossHp <= bossMaxHp() * damage);
    cutin("cutin_super_move", { words });
    strikeBoss(damage);
  }

  function patchBossHQ() {
    if (!round || $("boss-patch").disabled) return;
    round.patched = true;
    setText($("boss-status"), "🩹 HQ PATCHED · +" + formatNumber(healHQ(35)) + " HP");
    sfx("cashChime");
    renderBoss();
    save();
    updateHud();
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
    if (restoreFocus) {
      selectedTab.focus();
      updateHud();
    }
  }

  function selectTab(tab, toggle = false) {
    if (tab.hidden) return;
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

  function updateEncounter() {
    const wave = world.encounter(state.stakesLevel);
    const { phase, index, remaining, lineup, budget, stakes } = wave;
    const ready = state.bossGate || claimedCount() === STAGE_COUNT;
    $("threat-forecast").dataset.phase = ready ? "complete" : phase;
    const groups = [];
    for (const role of lineup) {
      if (groups.at(-1)?.role === role) groups.at(-1).count++;
      else groups.push({ role, count: 1 });
    }
    const order = groups.map(({ role, count }) => count === 1 ? RIVAL_NAMES[role] : count + " " + RIVAL_NAMES[role] + "s").join(" → ");
    const seconds = Math.ceil(remaining) + "s";
    const upcoming = RIVAL_NAMES[lineup[wave.arrived]];
    let forecast;
    if (state.finalBossDefeated) forecast = "🏆 ALL EIGHT PERIODS CONQUERED";
    else if (state.readyForAge) forecast = "PERIOD CONQUERED";
    else if (ready) forecast = "⚔️ " + activeBoss()?.name + " · BOSS READY";
    else if (phase === "build") forecast = "⚡ INCOMING! · " + order + " · " + seconds;
    else if (phase === "relief") forecast = "🎉 LOOT & CAPTURE · " + seconds;
    else {
      const countdown = Math.max(1, Math.ceil(wave.nextIn)) + "s";
      let pressure = "WAVE CLEARED";
      if (upcoming) pressure = wave.live === tuning.maxLiveEnemies ? "NEXT · " + upcoming : upcoming + " in " + countdown;
      else if (wave.live) pressure = wave.live + (wave.live === 1 ? " rival" : " rivals");
      forecast = "💥 PEAK BRAWL · " + pressure + " · " + seconds;
    }
    setText($("forecast-line"), forecast);
    const nextIndex = Math.min(STAGE_COUNT - 1, phase === "build" ? index : index + 1);
    const next = world.preview(nextIndex, state.stakesLevel);
    const preview = phase === "build" ? "" : " · Next L" + state.stakesLevel + " · " + formatNumber(next.budget) +
      " budget · +" + state.stakesLevel * 35 + "% rewards";
    setText($("forecast-stakes"), ready ? "" : "Stakes L" + stakes + " · " + formatNumber(budget) +
      " budget · +" + stakes * 35 + "% rewards" + preview);

    const locked = paused || ready;
    const stakesLocked = locked || phase === "peak";
    $("stakes-toggle").disabled = stakesLocked || state.stakesLevel === STAKES.length - 1;
    $("stakes-cool").hidden = !state.stakesLevel || ready;
    $("stakes-cool").disabled = stakesLocked;
    setText($("stakes-reading"), "L" + state.stakesLevel + " · +" + state.stakesLevel * 35 + "% reward / +" +
      state.stakesLevel * 20 + "% budget");
    $("stakes-toggle").title = phase === "peak" ? "Stakes are locked during the brawl" : "+35% rewards and +20% next-wave budget per level";
    cabinet.dataset.stakes = state.stakesLevel;

    const recharge = world.cooldown;
    for (const id of ["call-assist", "team-guard"]) $(id).disabled = locked || recharge > 0;
    setText($("assist-reading"), recharge > 0 ? recharge.toFixed(1) + "s SHARED" : TEAM.assists[state.tierIndex]);
    setText($("guard-reading"), recharge > 0 ? recharge.toFixed(1) + "s SHARED" :
      Math.round(guardBlock(tuning.guardDamage) * 100) + "% BLOCK · " + tuning.guardTime + "s");
    setText($("age-invention"), TEAM.inventions[state.tierIndex] + " · " + TEAM.perks[state.tierIndex]);
    const hits = world.combo;
    const counter = $("street-combo");
    counter.hidden = hits < 2;
    counter.classList.toggle("hyper", state.overdriveRemaining > 0);
    counter.dataset.level = hits >= 50 ? "3" : hits >= 25 ? "2" : hits >= 10 ? "1" : "0";
    setText(counter, hits + " HIT!!" + (state.overdriveRemaining > 0 ? " HYPER COMBO!!" : ""));
  }

  function updateHud() {
    drip.updateBadge();
    updateEncounter();
    const active = state.overdriveRemaining > 0;
    const ready = !active && state.hype >= rules.driveCharge;
    const hype = (active ? state.overdriveRemaining / rules.driveSeconds : state.hype / rules.driveCharge) * 100;
    setText($("cash"), "$" + formatNumber(state.cash));
    setText($("hq-reading"), Math.ceil(state.hqHp) + "/" + maxHp(state));
    $("hq-health").max = maxHp(state);
    $("hq-health").value = state.hqHp;
    $("hq-health").classList.toggle("critical", state.hqHp <= 28);
    const period = tier();
    const index = state.venueProgress.findIndex(progress => progress < 1);
    const stage = index < 0 ? STAGE_COUNT : index + 1;
    const nextBoss = index < 0 ? null : period.bosses.find(boss => boss.stage >= stage);
    setText($("tier-badge"), period.date + " · " + period.name);
    setText($("landmark-name"), "STAGE " + stage + "/" + STAGE_COUNT + " · " + period.venues[stage - 1]);
    setText($("boss-milestone"), nextBoss ? "NEXT BOSS · " + nextBoss.rankName.toUpperCase() + " · STAGE " + nextBoss.stage : "PERIOD CONQUERED");
    $("landmark-progress").value = index < 0 ? 1 : state.venueProgress[index];
    cabinet.style.setProperty("--era-accent", DISTRICTS[state.tierIndex].color);
    $("hype-fill").style.width = Math.min(100, hype) + "%";
    setText($("hype-reading"), active ? rules.driveCash + "× CASH · " + Math.ceil(state.overdriveRemaining) + "s" :
      ready ? "HYPE READY" : "HYPE " + Math.floor(hype) + "%");
    cabinet.classList.toggle("tempo-active", active);
    for (const banner of tempoBanners) {
      banner.hidden = !active;
      if (active) {
        banner.querySelector("progress").value = state.overdriveRemaining / rules.driveSeconds;
        setText(banner.querySelector(".tempo-seconds"), state.overdriveRemaining.toFixed(1) + "s");
      }
    }
    for (const button of [$("overdrive"), $("boss-overdrive")]) {
      button.classList.toggle("active", active);
      button.classList.toggle("ready", ready);
      button.disabled = !ready || state.readyForAge || state.finalBossDefeated;
    }
    $("boss-overdrive").hidden = !ready;
    $("boss-button").hidden = !(state.bossGate || state.finalBossDefeated) || state.readyForAge;
    $("draft-button").hidden = !state.chaosCredits || state.finalBossDefeated;
    document.querySelector(".arena-controls").hidden = state.dynastyPhase !== "playing";
    setText($("boss-action-title"), state.finalBossDefeated ? "♛ NEW DYNASTY" : "⚔️ FIGHT BOSS!");

    const nextUnit = CREW.find(unit => unit.era > state.tierIndex);
    $("crew-unlock").hidden = !nextUnit;
    if (nextUnit) setText($("crew-unlock"), "Next unit unlocks in Period " + (nextUnit.era + 1));
    const canHire = CREW.some(unit => unit.era <= state.tierIndex && state.crewCounts[unit.id] < 4800 &&
      state.cash >= batchCost(unit, state.crewCounts[unit.id], 1));
    const upgrades = availableUpgrades();
    const canUpgrade = upgrades.some(item => state.cash >= item.cost);
    const damaged = state.dynastyPhase === "playing" && state.hqHp < maxHp(state);
    const canRepair = damaged && state.cash >= repairCost();
    const repair = $("hq-repair");
    repair.hidden = !damaged;
    repair.disabled = !canRepair;
    if (damaged) {
      repair.setAttribute("aria-label", "Repair HQ · $" + formatNumber(repairCost()) + " · +" + formatNumber(Math.min(40, maxHp(state) - state.hqHp)) + " HP");
      repair.title = repair.getAttribute("aria-label");
      setText($("hq-repair-price"), "$" + formatNumber(repairCost()));
    }
    $("upgrade-unlock").hidden = upgrades.length > 0;
    const fuseReady = fusion.update();
    notifyTab($("crew-tab"), canHire || fuseReady, fuseReady ? "Fusion ready" : "Crew hire affordable");
    notifyTab($("market-tab"), market.eventLive, "Market price event");
    notifyTab($("chaos-tab"), state.chaosCredits > 0 || canUpgrade,
      state.cloutPoints ? state.cloutPoints + " Clout Points to spend" : "Combat Invention or upgrade available");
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
        const cost = item.cost;
        button.disabled = state.cash < cost;
        setText(price, "UPGRADE · $" + formatNumber(cost));
      });
    }
  }

  function syncMusic() {
    music.setMode(bossModal.open && round ? "boss" : "streets", state.tierIndex, state.overdriveRemaining > 0);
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
        localStorage.removeItem(V15_SAVE);
      } catch { /* Storage may be unavailable. */ }
    }
    selectedTab = tabs[0];
    setText($("drawer-title"), selectedTab.dataset.title);
    clearTimeout(ageTimer);
    $("age-banner").hidden = true;
    $("settings-modal").close();
    setDrawer(false);
    updateAvatar();
    updateHud();
    showDynasty();
  }

  const api = window.NEON_GAME = {
    get state() { return state; },
    get paused() { return paused; },
    get streetPower() { return (14 + 32 * crewRates.turf) * rules.capture * upgradePower(); },
    get crewCount() { return crewRates.count; },
    formatNumber, cashPerSecond, save,
    tapValue: () => streetValue(18),
    onCutin: null, onBossChallenge: null, onMarketTick: null, onSfx: null,
  };
  const drip = dripRules.init({
    get state() { return state; },
    get activeCombos() { return state.chaosDeals.length; },
    get crewCount() { return crewRates.count; },
    stakes: STAKES, crewStickers, upgradeStickers, formatNumber, save, syncPause,
  });
  const streetEvents = {
    claim, collect, boss: challenge,
    waveCleared(stakesLevel) {
      if (rules.salvage) world.crate(world.venues[world.encounter(state.stakesLevel).index].x - 60,
        streetValue(rules.salvage, stakesLevel));
      raise(5);
    },
    relief(stakesLevel) {
      healHQ(rules.recovery + (stakesLevel === 0 ? tuning.normalReliefRepair : 0));
    },
    hqHit(amount, cause) {
      return damageHQ(amount, cause);
    },
    clash: () => sfx("comicPunch"),
    bounty(stakesLevel) {
      const amount = streetValue(2, stakesLevel);
      earn(amount);
      raise(1.5);
      return amount;
    },
  };
  const crewCards = CREW.map((unit, index) => makeCard(unit, purchase, $("crew-list"), crewStickers[index]));
  const fusion = fusionRules.init({
    get state() { return state; }, forge,
    power: recipe => formatNumber(hybridPower(recipe) * 32 * rules.capture),
  });
  const upgradeCards = UPGRADES.map((item, index) => makeCard(item, upgrade, $("upgrade-list"), upgradeStickers[index]));
  const market = window.NEON_MARKET.init({
    get state() { return state; }, get rules() { return rules; }, get crewCount() { return crewRates.count; }, formatNumber, setText,
    save, earn, sfx, toast, raise, incomeMultiplier, refresh: updateHud,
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
  const chaos = chaosRules.init({ get state() { return state; }, choose: chooseDeal, setText });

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
  $("stakes-toggle").addEventListener("click", () => changeStakes(1));
  $("stakes-cool").addEventListener("click", () => changeStakes(-1));
  pauseToggle.addEventListener("click", togglePause);
  mobile.addEventListener("change", () => {
    if (mobile.matches && manualPause) togglePause();
    setDrawer(false);
  });
  $("draft-button").addEventListener("click", chaos.open);
  canvas.addEventListener("pointerdown", event => {
    if (paused || state.dynastyPhase !== "playing" || event.button !== 0 || !event.isPrimary) return;
    canvas.focus({ preventScroll: true });
    const { x, y } = world.point(event.clientX, event.clientY);
    if (world.aim(x, y, state, streetEvents)) {
      state.stats.taps++;
      raise(tuning.jabHype);
      sfx("comicPunch");
      updateHud();
    }
  });
  canvas.addEventListener("keydown", event => {
    if (paused || event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (state.bossGate || state.finalBossDefeated) challenge();
    else teamCommand("assist");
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
  $("call-assist").addEventListener("click", () => teamCommand("assist"));
  $("team-guard").addEventListener("click", () => teamCommand("guard"));
  nextAgeModal.addEventListener("cancel", event => event.preventDefault());
  $("advance-age").addEventListener("click", advanceDistrict);
  $("boss-button").addEventListener("click", challenge);
  $("boss-weak").addEventListener("click", crushWeakPoint);
  $("boss-clash").addEventListener("click", tapClash);
  bossModal.addEventListener("keydown", event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const action = { g: parryBoss, f: crushWeakPoint, c: tapClash, h: superMove }[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
  });
  $("boss-parry").addEventListener("click", parryBoss);
  $("boss-patch").addEventListener("click", patchBossHQ);
  $("boss-hyper").addEventListener("click", superMove);
  bossModal.addEventListener("close", () => {
    round = null;
    syncMusic();
    save();
  });
  $("settings-toggle").addEventListener("click", () => $("settings-modal").showModal());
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
  setDrawer(false);
  updateAvatar();
  world.init(canvas, state.tierIndex, state.venueProgress);
  syncMusic();
  updateHud();
  if (state.dynastyPhase === "fallen") showFallen();
  else if (state.dynastyPhase !== "playing") showDynasty();
  else if (state.readyForAge) showNextAge();
  syncPause();
  let lastTick = performance.now();
  setInterval(() => {
    const now = performance.now();
    const dt = Math.min((now - lastTick) / 1000, .25);
    lastTick = now;
    if (state.dynastyPhase === "playing" && !paused && !document.hidden) {
      earn(cashPerSecond() * dt);
      raise(PASSIVE_HYPE_PER_SECOND * dt);
    }
    if (state.dynastyPhase === "playing") {
      market.tick(now, () => emit("onMarketTick", "market-tick", { items: CONTRABAND, prices: state.marketPrices, inventory: state.inventory }), paused || document.hidden);
    }
    if ((!paused || bossModal.open) && !document.hidden && state.overdriveRemaining > 0) {
      state.overdriveRemaining = Math.max(0, state.overdriveRemaining - dt);
    }
    if (bossModal.open && round && !document.hidden) updateBoss(dt);
    syncMusic();
    updateHud();
  }, 100);

  const held = (a, b) => Number(keys.has(a) || keys.has(b));
  let lastFrame;
  let streetAnimation = 0;
  function frame(now) {
    const dt = lastFrame === undefined ? 0 : Math.min((now - lastFrame) / 1000, .05);
    lastFrame = now;
    if (state.dynastyPhase === "playing" && !paused && !document.hidden && !state.finalBossDefeated) {
      streetAnimation += dt * 1000;
      world.pan((held("d", "arrowright") - held("a", "arrowleft")) * dt * 330);
      world.update(dt, {
        venueProgress: state.venueProgress, bossGate: state.bossGate, crewCounts: state.crewCounts, crewPower: crewRates.turf,
        hybrids: crewRates.hybrids, fusionPower: crewRates.fusionPower, streetPush: crewRates.push,
        guardDamage: 1 - guardBlock(tuning.guardDamage),
        upgradePower: upgradePower(),
        stakesLevel: state.stakesLevel, overdriveRemaining: state.overdriveRemaining, rules, heirName: state.heir?.name,
      }, streetEvents);
    }
    else world.setSquad(state.crewCounts, crewRates.hybrids);
    const boss = activeBoss();
    world.render(state.venueProgress, !!boss, streetAnimation,
      boss && state.bossHp != null ? state.bossHp / bossMaxHp(boss) : 1, state.hqHp, maxHp(state));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setInterval(save, 2500);
  window.addEventListener("pagehide", save);
})();
