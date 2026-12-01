(() => {
  "use strict";

  const { CREW, CREW_NAMES, FUSION_PARTS, LEGENDARY_FUSIONS } = window.NEON_DATA;
  const assets = window.NEON_ASSETS;
  const $ = id => document.getElementById(id);
  const pairKey = (a, b) => Math.min(a, b) + "-" + Math.max(a, b);
  const legends = new Map(LEGENDARY_FUSIONS.map(recipe => [pairKey(...recipe.parents), recipe]));
  const prefixes = ["CHROME", "TURBO", "NEON", "ULTRA", "DISCO"];
  const catalog = CREW.flatMap((_, a) => CREW.slice(a + 1).map((__, offset) => {
    const b = a + 1 + offset;
    const key = pairKey(a, b);
    const parts = [FUSION_PARTS[a], FUSION_PARTS[b]];
    const recipe = legends.get(key) || {
      id: "mix_" + CREW[a].id + "_" + CREW[b].id,
      parents: [a, b], cost: [2, 2], era: Math.max(CREW[a].era, CREW[b].era),
      name: prefixes[(a * 3 + b + 2) % prefixes.length] + " " + parts.map(part => part.word).join("-"),
      power: 2.6, kind: "custom", call: "MASHUP BLAST!",
      push: (parts[0].push || 0) + (parts[1].push || 0),
      hype: (parts[0].hype || 0) + (parts[1].hype || 0),
      guard: (parts[0].guard || 0) + (parts[1].guard || 0),
    };
    return { ...recipe, parts, art: parts.map(part => part.art) };
  }));
  const byId = new Map(catalog.map(recipe => [recipe.id, recipe]));
  const byPair = new Map(catalog.map(recipe => [pairKey(...recipe.parents), recipe]));
  const legendary = LEGENDARY_FUSIONS.map(recipe => byId.get(recipe.id));
  const maxCount = 4800;

  function restore(saved) {
    return Object.fromEntries(catalog.flatMap(({ id }) => {
      const count = saved?.[id];
      return Number.isFinite(count) && count >= 1 ? [[id, Math.min(maxCount, Math.floor(count))]] : [];
    }));
  }

  function owned(state) {
    return catalog.flatMap(recipe => state.fusions[recipe.id] ? [{ recipe, count: state.fusions[recipe.id] }] : []);
  }

  function canFuse(state, recipe) {
    return state.dynastyPhase === "playing" && recipe && (recipe.kind === "custom" || state.tierIndex >= recipe.era) &&
      (state.fusions[recipe.id] || 0) < maxCount &&
      recipe.parents.every((index, slot) => state.crewCounts[CREW[index].id] >= recipe.cost[slot]);
  }

  function forge(state, id) {
    const recipe = byId.get(id);
    if (!canFuse(state, recipe)) return null;
    recipe.parents.forEach((index, slot) => { state.crewCounts[CREW[index].id] -= recipe.cost[slot]; });
    state.fusions[id] = (state.fusions[id] || 0) + 1;
    return recipe;
  }

  function badge(recipe) {
    const stack = document.createElement("span");
    stack.className = "fusion-badge";
    stack.setAttribute("aria-hidden", "true");
    stack.append(...recipe.art.map(id => assets.sticker(id)));
    const stamp = document.createElement("b");
    stamp.textContent = "FUSED!!";
    stack.append(stamp);
    return stack;
  }

  function perks(recipe) {
    const bonuses = ["push", "hype", "guard"].flatMap(key =>
      recipe[key] ? ["+" + Math.round(recipe[key] * 100) + "% " + key.toUpperCase()] : []);
    return ["×" + recipe.power + " PWR", ...bonuses].join(" · ");
  }

  function init(game) {
    const panel = $("fusion-panel");
    const ready = $("fusion-ready");
    const featured = $("fusion-featured");
    const roster = $("fusion-roster");
    const [a, b] = [$("fusion-a"), $("fusion-b")];
    const mix = $("fusion-mix");
    const preview = $("fusion-preview");
    let previous;
    let available = false;

    function chosen() {
      return a.value && b.value ? byPair.get(pairKey(Number(a.value), Number(b.value))) : undefined;
    }

    function cost(recipe, state) {
      return recipe.parents.map((i, slot) =>
        recipe.cost[slot] + "× " + CREW_NAMES[state.tierIndex][i] + " (" + state.crewCounts[CREW[i].id] + ")"
      ).join(" + ");
    }

    function updatePick() {
      const state = game.state;
      const recipe = chosen();
      preview.textContent = recipe ? recipe.name + " · " + perks(recipe) + " · " + cost(recipe, state) :
        "Pick two different crew types you own. Custom fusions cost 2 of each.";
      mix.disabled = !canFuse(state, recipe);
    }

    function card(recipe, detail, count) {
      const article = document.createElement("article");
      article.className = "fusion-card";
      article.dataset.fusion = recipe.id;
      const copy = document.createElement("div");
      const name = document.createElement("strong");
      const stats = document.createElement("small");
      const note = document.createElement("p");
      name.textContent = recipe.name;
      stats.textContent = (count ? "×" + count + " OWNED · " : "") + perks(recipe);
      note.textContent = detail;
      copy.append(name, stats, note);
      article.append(badge(recipe), copy);
      return article;
    }

    function update() {
      const state = game.state;
      const key = JSON.stringify([state.tierIndex, state.dynastyPhase, state.crewCounts, state.fusions, state.skills, state.chaosDeals]);
      if (key === previous) return available;
      previous = key;
      available = catalog.some(recipe => canFuse(state, recipe));
      ready.hidden = !available;

      const visible = legendary.filter(recipe => recipe.era <= state.tierIndex + 1)
        .sort((a, b) => Number(canFuse(state, b)) - Number(canFuse(state, a)) ||
          Number(a.era > state.tierIndex) - Number(b.era > state.tierIndex) || b.era - a.era);
      featured.replaceChildren(...visible.map(recipe => {
        const locked = recipe.era > state.tierIndex;
        const article = card(recipe, recipe.move + " · " + (locked ? "PERIOD " + (recipe.era + 1) : cost(recipe, state)));
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.forge = recipe.id;
        button.textContent = locked ? "🔒 PERIOD " + (recipe.era + 1) : "🧬 FUSE";
        button.disabled = !canFuse(state, recipe);
        article.lastElementChild.append(button);
        return article;
      }));

      for (const select of [a, b]) {
        const selected = select.value;
        select.replaceChildren(new Option("Choose crew", ""), ...CREW.flatMap(({ id }, i) =>
          state.crewCounts[id] ? [new Option(CREW_NAMES[state.tierIndex][i] + " ×" + state.crewCounts[id], String(i))] : []));
        if ([...select.options].some(option => option.value === selected)) select.value = selected;
      }
      updatePick();

      const units = owned(state);
      $("fusion-roster-title").hidden = units.length === 0;
      roster.replaceChildren(...units.map(({ recipe, count }) => card(recipe,
        "+" + game.power(recipe) + " STREET PWR EACH · " + (recipe.move || recipe.parts.map(part => part.gear).join(" + ")), count)));
      return available;
    }

    featured.addEventListener("click", event => {
      const id = event.target.closest("[data-forge]")?.dataset.forge;
      if (id) {
        game.forge(id);
        (featured.querySelector('[data-forge="' + id + '"]:enabled') || panel.querySelector("summary")).focus({ preventScroll: true });
      }
    });
    for (const select of [a, b]) select.addEventListener("change", updatePick);
    mix.addEventListener("click", () => {
      const recipe = chosen();
      if (recipe) game.forge(recipe.id);
      if (mix.disabled) a.focus({ preventScroll: true });
    });
    return { update };
  }

  window.NEON_FUSION = { catalog, restore, owned, forge, badge, init, crewArt: FUSION_PARTS.map(part => part.art) };
})();
