(() => {
  "use strict";

  const { INVENTIONS } = window.NEON_DATA;
  const catalog = new Map(INVENTIONS.map(card => [card.id, card]));
  const slots = 3;
  const active = state => state.chaosDeals.map(id => catalog.get(id)).filter(Boolean);

  function restore(values) {
    if (!Array.isArray(values)) return [];
    const aliases = {
      speaker_stack: "bass_capacitor", encore: "bass_capacitor", feedback_loop: "bass_capacitor",
      cat_lobby: "crew_amplifier", rush_hour: "crew_amplifier", copy_machine: "crew_amplifier",
      gold_plated_everything: "chrome_till", protection_racket: "chrome_till", headcount: "chrome_till",
      bulk_discount: "bargain_blueprints", insider_pager: "trade_scanner", drop_the_moon: "rocket_tags",
      dirty_badge: "bubble_wrap", burn_notice: "rocket_tags", fence_everything: "salvage_claw",
    };
    return [...new Set(values.map(id => catalog.has(id) ? id : aliases[id]).filter(id => catalog.has(id)))].slice(0, slots);
  }

  function effects(state) {
    const has = id => Number(state.chaosDeals.includes(id));
    return {
      hype: 1 + .35 * has("bass_capacitor"),
      driveSeconds: 12, driveCash: 2.5, driveCharge: 100,
      assist: 1 + .25 * has("rocket_tags"),
      recovery: 16 + 7 * has("bubble_wrap"),
      capture: 1 + .25 * has("crew_amplifier"),
      crewDiscount: 1 - .2 * has("bargain_blueprints"),
      sellMult: 1 + .12 * has("trade_scanner"),
      payout: 1 + .2 * has("chrome_till"),
      salvage: 3 * has("salvage_claw"),
    };
  }

  function prepare(state) {
    if (!state.chaosCredits || state.chaosDraft.length === 2) return;
    const pool = INVENTIONS.filter(card => !state.chaosDeals.includes(card.id));
    const first = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const second = pool[Math.floor(Math.random() * pool.length)];
    state.chaosDraft = [first.id, second.id];
  }

  function award(state) {
    state.chaosCredits++;
    prepare(state);
  }

  function pick(state, id, removed) {
    if (!state.chaosCredits || !state.chaosDraft.includes(id) || state.chaosDeals.includes(id)) return null;
    if (state.chaosDeals.length === slots) {
      const index = state.chaosDeals.indexOf(removed);
      if (index < 0) return null;
      state.chaosDeals[index] = id;
    } else state.chaosDeals.push(id);
    state.chaosCredits--;
    state.chaosDraft = [];
    prepare(state);
    return catalog.get(id);
  }

  function init(game) {
    const get = id => document.getElementById(id);
    const modal = get("chaos-modal");
    const cards = get("chaos-options");
    const activeList = get("active-deals");
    const notice = get("draft-banner");
    const back = get("draft-back");
    const status = get("draft-instructions");
    const art = new Map();
    let lastDeals;
    let replacement;

    window.NEON_ASSETS.art.then(manifest => {
      for (const slot of manifest.cutins || []) {
        const path = window.NEON_ASSETS.localPath(slot);
        if (path) art.set(slot.id, path);
      }
      if (modal.open) show(replacement);
    });

    function makeCard(card, action, actionLabel) {
      const element = document.createElement("article");
      element.className = "deal-card";
      element.dataset.deal = card.id;
      element.dataset.tag = card.tag;
      const sticker = window.NEON_ASSETS.sticker("tag_" + card.tag.toLowerCase(), "deal-tag-sticker");
      element.innerHTML = '<div class="deal-copy"><h3></h3><p class="deal-up"></p></div>';
      element.querySelector("h3").textContent = card.icon + " " + card.name;
      element.querySelector(".deal-up").textContent = card.upside;
      if (action) {
        const artwork = document.createElement("div");
        artwork.className = "deal-art";
        artwork.setAttribute("aria-hidden", "true");
        if (art.has(card.cardSlot)) {
          const image = new Image();
          image.className = "deal-print";
          image.alt = "";
          image.src = art.get(card.cardSlot);
          artwork.append(image);
        }
        artwork.append(sticker, window.NEON_ASSETS.sticker("sticker_chibi_gang", "deal-reaction"));
        element.prepend(artwork);
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = actionLabel;
        button.setAttribute("aria-label", actionLabel + " · " + card.name);
        button.addEventListener("click", action);
        element.append(button);
      } else element.prepend(sticker);
      return element;
    }

    function choose(id, removed) {
      if (game.choose(id, removed)) modal.close();
    }

    function show(id) {
      replacement = id;
      back.hidden = !id;
      status.textContent = id ? "Choose a slot for " + catalog.get(id).name + "." : "Pick 1 of 2 to equip.";
      cards.replaceChildren(...(id ? active(game.state).map(card =>
        makeCard(card, () => choose(id, card.id), "REPLACE")) :
        game.state.chaosDraft.map(option => makeCard(catalog.get(option), () => {
          if (game.state.chaosDeals.length === slots) show(option);
          else choose(option);
        }, "EQUIP"))));
    }

    function open() {
      if (document.querySelector("dialog[open]") || !game.state.chaosCredits) return;
      prepare(game.state);
      show();
      modal.showModal();
    }

    function update() {
      const state = game.state;
      notice.hidden = !state.chaosCredits;
      game.setText(notice.querySelector("small"), state.chaosCredits + " AVAILABLE");
      game.setText(get("chaos-slots"), state.chaosDeals.length + "/" + slots + " EQUIPPED");
      const key = state.chaosDeals.join();
      if (key === lastDeals) return;
      lastDeals = key;
      const equipped = active(state).map(card => makeCard(card));
      for (let i = equipped.length; i < slots; i++) {
        const empty = document.createElement("p");
        empty.className = "invention-empty";
        empty.textContent = "Empty slot";
        equipped.push(empty);
      }
      activeList.replaceChildren(...equipped);
    }

    notice.addEventListener("click", open);
    back.addEventListener("click", () => show());
    return { modal, open, update };
  }

  window.NEON_CHAOS = { effects, restore, prepare, award, pick, init };
})();
