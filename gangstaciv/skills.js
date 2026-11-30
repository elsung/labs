(() => {
  "use strict";

  const branches = [
    { name: "Warlord", crest: "sticker_crown_skull", color: "warlord", nodes: [
      ["iron_knuckles", "Iron Knuckles", "+30% crew brawl power"],
      ["fortified_gates", "Fortified Gates", "+40 max HQ HP and +15 HP now"],
      ["revenge_fury", "Revenge Fury", "2× Focus Rally and reclaim shockwave damage"],
    ] },
    { name: "Mogul", crest: "tag_hustle", color: "mogul", nodes: [
      ["deep_pockets", "Deep Pockets", "+10 stash capacity"],
      ["street_informant", "Street Informant", "Best buys, hot sells and −15 points of ambush risk"],
      ["bail_bondsman", "Bail Bondsman", "Half-price bail and +30% trading profit"],
    ] },
    { name: "Megalomaniac", crest: "tag_void", color: "megalomaniac", nodes: [
      ["lucky_dice", "Lucky Dice", "+10 points to Let It Ride odds and 1 free reroll"],
      ["hype_reactor", "Hype Reactor", "+35% Hype gain and +15 HQ HP on Overdrive"],
      ["syndicate_overlord", "Syndicate Overlord", "+1 Chaos slot and +25% payouts"],
    ] },
  ];

  const has = (state, id) => state.skills?.includes(id) ?? false;
  const maxHp = state => has(state, "fortified_gates") ? 140 : 100;

  function restore(saved) {
    if (!Array.isArray(saved)) return [];
    return branches.flatMap(({ nodes }) => {
      const owned = [];
      for (const [id] of nodes) {
        if (!saved.includes(id)) break;
        owned.push(id);
      }
      return owned;
    });
  }

  function init(game) {
    const get = id => document.getElementById(id);
    const balance = get("skill-clout");
    const badge = get("clout-badge");
    const dealsToggle = get("chaos-view-toggle");
    const skillsToggle = get("skills-view-toggle");

    function select(showSkills) {
      dealsToggle.setAttribute("aria-pressed", String(!showSkills));
      skillsToggle.setAttribute("aria-pressed", String(showSkills));
      get("chaos-deals-view").hidden = showSkills;
      get("skills-view").hidden = !showSkills;
      get("tab-chaos").scrollTop = 0;
      update();
    }

    dealsToggle.addEventListener("click", () => select(false));
    skillsToggle.addEventListener("click", () => select(true));

    const cards = branches.flatMap(branch => {
      const column = document.createElement("section");
      column.className = "skill-branch";
      column.dataset.branch = branch.color;
      const heading = document.createElement("h3");
      heading.append(window.NEON_ASSETS.sticker(branch.crest), branch.name);
      column.append(heading);
      get("skill-branches").append(column);

      return branch.nodes.map(([id, name, description], index) => {
        const prerequisite = branch.nodes[index - 1]?.[0];
        const button = document.createElement("button");
        button.type = "button";
        button.className = "skill-node";
        button.dataset.skill = id;
        const title = document.createElement("strong");
        title.textContent = name;
        const effect = document.createElement("span");
        effect.textContent = description;
        const status = document.createElement("small");
        button.append(title, effect, status);
        column.append(button);
        button.addEventListener("click", () => {
          const state = game.state;
          if (!state.unlocks.chaos || state.cloutPoints < 1 || has(state, id) || prerequisite && !has(state, prerequisite)) return;
          state.cloutPoints--;
          state.skills.push(id);
          if (id === "fortified_gates") game.heal(15);
          if (id === "lucky_dice") state.freeRerolls++;
          game.learned(name);
        });
        return { id, prerequisite, button, status };
      });
    });

    function update() {
      const state = game.state;
      badge.hidden = !state.unlocks.chaos || !state.cloutPoints;
      game.setText(badge, state.cloutPoints + " CP");
      game.setText(balance, state.cloutPoints + " CP");
      if (get("skills-view").hidden) return;
      for (const { id, prerequisite, button, status } of cards) {
        const owned = has(state, id);
        const locked = prerequisite && !has(state, prerequisite);
        button.disabled = owned || Boolean(locked) || state.cloutPoints < 1;
        button.dataset.status = owned ? "owned" : locked ? "locked" : "open";
        game.setText(status, owned ? "UNLOCKED" : locked ? "LOCKED" : "1 CP");
      }
    }

    return { update, reset: () => select(false) };
  }

  window.NEON_SKILLS = { branches, has, maxHp, restore, init };
})();
