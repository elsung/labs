(() => {
  "use strict";

  const { CHAOS_DEALS, PASSIVE_HYPE_PER_SECOND } = window.NEON_DATA;
  const catalog = new Map(CHAOS_DEALS.map(card => [card.id, card]));
  const level = (state, id) => state.chaosLevels?.[id] || 1;
  const active = state => (state.chaosDeals || []).map(id => catalog.get(id)).filter(Boolean);
  const strength = (state, id) => state.chaosDeals?.includes(id) ? [0, 1, 1.5, 2][level(state, id)] : 0;
  const dealIds = values => Array.isArray(values) ? [...new Set(values.filter(id => catalog.has(id)))] : [];
  const slots = (ids, state) => (ids.includes("deal_with_the_static") ? 6 : 8) +
    Number(window.NEON_SKILLS.has(state ?? {}, "syndicate_overlord"));
  const ownedCount = state => (state.venueProgress || []).filter(value => value >= 1).length;
  const countCrew = state => Object.values(state.crewCounts || {}).reduce((sum, n) => sum + n, 0);
  const heatStars = state => Math.floor(state.heat || 0);
  const combos = [
    { name: "ENDLESS DROP", sticker: "tag_bass", cards: ["speaker_stack", "feedback_loop", "encore"] },
    { name: "FIVE-STAR DIVIDEND", sticker: "tag_heat", cards: ["wanted_poster", "hot_money", "dirty_badge", "burn_notice"] },
    { name: "CAT SINGULARITY", sticker: "tag_swarm", cards: ["nine_lives_clause", "cat_lobby", "copy_machine"] },
    { name: "STATIC CROWN", sticker: "tag_void", tag: "VOID", minimum: 3 },
  ];

  function setMultiplier(count) {
    return count >= 4 ? 2 : count >= 2 ? 1.25 : 1;
  }

  function payoutFactors(state) {
    const rank = id => strength(state, id);
    const counts = {};
    for (const card of active(state)) counts[card.tag] = (counts[card.tag] || 0) + 1;
    const heat = heatStars(state);
    const bonus = {
      CHROME: rank("gold_plated_everything") + .2 * rank("protection_racket") * ownedCount(state) +
        .03 * rank("compound_crime") * Math.min(30, Math.floor((state.districtTime || 0) / 10)) +
        .1 * rank("tight_fist") * Math.min(10, Math.floor((state.purchaseTime || 0) / 10)),
      HEAT: .4 * rank("wanted_poster") * heat,
      SWARM: .02 * rank("headcount") * countCrew(state),
    };
    const staticBoost = rank("side_b_is_pain");
    const hot = rank("hot_money");
    const wallet = rank("black_hole_wallet");
    const xCards = [];
    if (hot) xCards.push((heat >= 5 ? 3 * hot : heat <= 1 ? .5 : 1) + staticBoost);
    if (wallet) xCards.push(4 * wallet + staticBoost);
    return { counts, bonus, xCards, crown: (counts.VOID || 0) >= 3 ? 2 : 1 };
  }

  function computePayoutMult(state) {
    const { counts, bonus, xCards, crown } = payoutFactors(state);
    return Object.values(bonus).reduce((product, percent) => product * (1 + percent), 1) *
      xCards.reduce((product, factor) => product * factor, 1) *
      Object.values(counts).reduce((product, count) => product * setMultiplier(count), 1) * crown;
  }

  function effects(state) {
    const rank = id => strength(state, id);
    const cats = rank("nine_lives_clause");
    const feedback = rank("feedback_loop");
    return {
      hype: 1 + 1.5 * rank("speaker_stack"),
      feedback: .75 * feedback,
      driveSeconds: 12 + 6 * rank("encore"), driveCash: 5, driveCharge: 100,
      encore: Boolean(rank("encore")), moon: rank("drop_the_moon"),
      heatGain: (rank("speaker_stack") ? 1.25 : 1) * (rank("rush_hour") ? 1.5 : 1),
      cost: rank("gold_plated_everything") ? 1.3 : 1,
      raidLoss: rank("protection_racket") ? .15 : .1,
      dirty: Boolean(rank("dirty_badge")), burn: rank("burn_notice"),
      crewDiscount: 1 - .4 * rank("bulk_discount"),
      sellMult: 1 + .6 * rank("insider_pager"),
      rideOdds: .5 + .1 * rank("loaded_coin"),
      bossHp: (1 - .25 * rank("loaded_coin")) * (rank("side_b_is_pain") ? 1.5 : 1),
      fence: 15 * rank("fence_everything"),
      copy: Math.floor(rank("copy_machine")),
      catLobby: rank("cat_lobby"),
      catIncome: cats ? Math.min(1e150, (1 + .09 * cats) ** (state.crewCounts?.mecha_bodega_cat || 0)) : 1,
      capture: 1 + rank("rush_hour") * Math.min(3, .05 * countCrew(state)),
      wallet: Boolean(rank("black_hole_wallet")), cats: Boolean(cats),
      bossSeconds: 12,
      activeCombos: combos.filter(combo => combo.cards ? combo.cards.every(id => rank(id)) :
        active(state).filter(card => card.tag === combo.tag).length >= combo.minimum),
    };
  }

  function prepare(state, reroll = false) {
    if (!state.chaosCredits || (!reroll && state.chaosDraft.length)) return;
    const ownedTags = new Set(active(state).map(card => card.tag));
    const two = state.chaosDeals.includes("bulk_discount");
    const needsVoid = state.tierIndex > 0;
    const available = CHAOS_DEALS.filter(card => (needsVoid || card.tag !== "VOID") &&
      (needsVoid || state.unlocks?.heat !== false || card.tag !== "HEAT") &&
      (!state.chaosDeals.includes(card.id) || level(state, card.id) < 3));
    const groups = [];
    const offTagExists = available.some(card => !ownedTags.has(card.tag));
    const onTagExists = available.some(card => ownedTags.has(card.tag));
    const voidAvailable = needsVoid && available.some(card => card.tag === "VOID");
    function fill(size) {
      for (let i = 0; i < available.length; i++) {
        for (let j = i + 1; j < available.length; j++) {
          const pair = [available[i], available[j]];
          const options = size === 2 ? [pair] : available.slice(j + 1).map(card => [...pair, card]);
          for (const cards of options) {
            if (onTagExists && !cards.some(card => ownedTags.has(card.tag))) continue;
            if (offTagExists ? cards.every(card => ownedTags.has(card.tag)) : cards.every(card => card.tag === cards[0].tag)) continue;
            if (voidAvailable && !cards.some(card => card.tag === "VOID")) continue;
            if (!cards.some(card => card.downside)) continue;
            groups.push(cards);
          }
        }
      }
    }
    if (two) fill(2);
    if (!groups.length) fill(3);
    const alternative = groups.filter(cards => cards.some(card => !state.chaosDraft.includes(card.id)));
    const pool = alternative.length ? alternative : groups;
    state.chaosDraft = (pool[Math.floor(Math.random() * pool.length)] || available.slice(0, two ? 2 : 3)).map(card => card.id);
  }

  function award(state) {
    state.chaosCredits++;
    prepare(state);
  }

  function replacements(state, id) {
    if (state.chaosDeals.includes(id)) return 0;
    const next = [...state.chaosDeals, id];
    return Math.max(0, next.length - slots(next, state));
  }

  function finish(state) {
    state.chaosCredits--;
    if (!state.bossDraft && state.staticCredits > 0) state.staticCredits--;
    state.chaosDraft = [];
    state.rerolls = 0;
  }

  function pick(state, id, remove = []) {
    if (!state.chaosCredits || !state.chaosDraft.includes(id)) return null;
    const previousLevel = state.chaosDeals.includes(id) ? level(state, id) : 0;
    if (previousLevel >= 3) return null;
    if (!previousLevel) {
      if (new Set(remove).size !== remove.length || remove.some(old => !state.chaosDeals.includes(old))) return null;
      const next = [...state.chaosDeals.filter(old => !remove.includes(old)), id];
      if (next.length > slots(next, state)) return null;
      state.chaosDeals = next;
      for (const old of remove) delete state.chaosLevels[old];
    }
    state.chaosLevels[id] = previousLevel + 1;
    finish(state);
    if (id === "deal_with_the_static") {
      const drafts = previousLevel ? 1 : 2;
      state.chaosCredits += drafts;
      state.staticCredits = (state.staticCredits || 0) + drafts;
    }
    return { deal: catalog.get(id), level: previousLevel + 1 };
  }

  function verifyComboMath() {
    const fixture = (chaosDeals, extra) => ({ chaosDeals, ...extra });
    const endless = effects(fixture(combos[0].cards));
    const hypePerCycle = PASSIVE_HYPE_PER_SECOND * endless.driveSeconds * endless.hype * endless.feedback;
    const heatMult = computePayoutMult(fixture(combos[1].cards, { heat: 5 }));
    const catMult = effects(fixture(combos[2].cards, { crewCounts: { mecha_bodega_cat: 20 } })).catIncome;
    return {
      hypePerCycle, heatMult, catMult, requestedHeatMult: 10.5,
      hypePass: Math.abs(hypePerCycle - 105) < 1e-9,
      heatPass: heatMult === 10.5,
      heatFormulaPass: heatMult === 18,
      catsPass: Math.round(catMult * 10) === 56,
    };
  }

  function init(game) {
    const modal = document.getElementById("chaos-modal");
    const cards = document.getElementById("chaos-options");
    const activeList = document.getElementById("active-deals");
    const notice = document.getElementById("draft-banner");
    const reroll = document.getElementById("draft-reroll");
    const skip = document.getElementById("draft-skip");
    const back = document.getElementById("draft-back");
    const status = document.getElementById("draft-instructions");
    const chips = [...document.querySelectorAll("[data-synergies]")];
    const art = new Map();
    let lastDeals;
    let replacement = null;
    const selected = new Set();

    window.NEON_ASSETS.art.then(manifest => {
      for (const slot of manifest.cutins || []) {
        const path = window.NEON_ASSETS.localPath(slot);
        if (path) art.set(slot.id, path);
      }
      if (modal.open && !replacement) renderDraft();
    });

    function choose(id, removed) {
      if (!game.choose(id, removed)) return;
      replacement = null;
      if (game.state.staticCredits) renderDraft();
      else modal.close();
    }

    function makeCard(card, action, actionLabel, showArt = false) {
      const element = document.createElement("article");
      element.className = "deal-card";
      element.dataset.deal = card.id;
      element.dataset.tag = card.tag;
      const rank = game.state.chaosDeals.includes(card.id) ? level(game.state, card.id) : 0;
      const tagSticker = window.NEON_ASSETS.sticker("tag_" + card.tag.toLowerCase(), "deal-tag-sticker");
      element.innerHTML = '<div class="deal-copy"><small class="tag-stamp"></small><h3></h3><p class="deal-up"><b>UPSIDE</b><span></span></p><p class="deal-down"><b>DOWNSIDE</b><span></span></p></div>';
      element.querySelector(".tag-stamp").textContent = card.tag + (rank ? " · LV" + rank : "");
      element.querySelector("h3").textContent = card.icon + " " + card.name;
      element.querySelector(".deal-up span").textContent = card.upside;
      const downside = element.querySelector(".deal-down");
      downside.hidden = !card.downside;
      downside.querySelector("span").textContent = card.downside;
      if (showArt) {
        const artwork = document.createElement("div");
        artwork.className = "deal-art";
        artwork.setAttribute("aria-hidden", "true");
        if (art.has(card.cardSlot)) {
          const image = new Image();
          image.className = "deal-print";
          image.alt = "";
          image.addEventListener("error", () => image.remove());
          image.src = art.get(card.cardSlot);
          artwork.append(image);
        }
        artwork.append(tagSticker, window.NEON_ASSETS.sticker("sticker_chibi_gang", "deal-reaction"));
        element.prepend(artwork);
      } else element.prepend(tagSticker);
      if (action) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = actionLabel;
        button.setAttribute("aria-label", actionLabel + " · " + card.name);
        button.addEventListener("click", action);
        element.append(button);
      }
      return element;
    }

    function renderReplacement(id) {
      replacement = id;
      reroll.hidden = skip.hidden = true;
      back.hidden = false;
      const needed = replacements(game.state, id);
      cards.replaceChildren(...active(game.state).map(card => {
        const element = makeCard(card, () => {
          if (selected.has(card.id)) selected.delete(card.id);
          else selected.add(card.id);
          const next = [...game.state.chaosDeals.filter(old => !selected.has(old)), id];
          if (next.length <= slots(next, game.state)) choose(id, [...selected]);
          else renderReplacement(id);
        }, selected.has(card.id) ? "SELECTED" : "REPLACE");
        return element;
      }));
      status.textContent = "Make room for " + catalog.get(id).name + ". Select up to " + needed + " cards to replace.";
    }

    function renderDraft() {
      if (!game.state.chaosCredits) return;
      replacement = null;
      selected.clear();
      reroll.hidden = skip.hidden = false;
      back.hidden = true;
      status.textContent = game.firstDraft ? "Chaos Deals unlocked. Pick a powerup. Matching tags stack." :
        game.state.chaosDeals.length + "/" + slots(game.state.chaosDeals, game.state) + " slots · Duplicates level up";
      cards.replaceChildren(...game.state.chaosDraft.map(id => {
        const rank = game.state.chaosDeals.includes(id) ? level(game.state, id) : 0;
        return makeCard(catalog.get(id), () => {
          if (replacements(game.state, id)) renderReplacement(id);
          else choose(id);
        }, rank ? "LEVEL UP · LV" + (rank + 1) : "[SLAP CARD]", true);
      }));
      update();
    }

    function open() {
      if (document.querySelector("dialog[open]") || !game.state.chaosCredits) return;
      prepare(game.state);
      renderDraft();
      modal.showModal();
    }

    function update() {
      const state = game.state;
      notice.hidden = state.chaosCredits === 0;
      const count = state.chaosCredits + (state.chaosCredits === 1 ? " PICK AVAILABLE" : " PICKS AVAILABLE");
      game.setText(notice.querySelector("small"), count);
      const cost = game.draftCost();
      reroll.disabled = state.cash < cost;
      game.setText(reroll, cost ? "REROLL · $" + game.formatNumber(cost) : "FREE REROLL · " + state.freeRerolls + " LEFT");
      game.setText(skip, "SKIP · +$" + game.formatNumber(game.cashPerSecond() * 45));
      game.setText(document.getElementById("chaos-slots"), state.chaosDeals.length + "/" + slots(state.chaosDeals, state) + " slots");
      const key = JSON.stringify([state.chaosLevels, state.comboLog]);
      if (key === lastDeals) return;
      lastDeals = key;
      activeList.replaceChildren(...active(state).map(card => makeCard(card)));
      document.getElementById("no-deals").hidden = state.chaosDeals.length > 0;
      for (const container of chips) {
        const labels = game.rules.activeCombos.map(combo => {
          const chip = document.createElement("span");
          chip.textContent = combo.name;
          return chip;
        });
        container.replaceChildren(...labels);
        container.hidden = !labels.length;
      }
      const log = document.getElementById("combo-log");
      log.parentElement.hidden = !state.comboLog.length;
      log.replaceChildren(...state.comboLog.map(name => {
        const entry = document.createElement("li");
        const combo = combos.find(combo => combo.name === name);
        entry.append(window.NEON_ASSETS.sticker(combo.sticker), name);
        return entry;
      }));
    }

    notice.addEventListener("click", open);
    reroll.addEventListener("click", () => { if (game.reroll()) renderDraft(); });
    skip.addEventListener("click", () => {
      if (!game.skip()) return;
      if (game.state.staticCredits) renderDraft();
      else modal.close();
    });
    back.addEventListener("click", renderDraft);
    return { modal, open, update };
  }

  window.NEON_CHAOS = { effects, computePayoutMult, verifyComboMath, dealIds, slots, prepare, award, finish, pick, init };
})();
