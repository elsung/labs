(() => {
  "use strict";

  const callers = ["Cave Watch", "Sheriff", "Vice Squad", "Airlock Patrol", "Cosmic Customs"];
  const rides = ["mammoth", "chariot", "lowrider", "moon buggy", "warp cab"];
  const snacks = ["roast mammoth", "royal gruel", "bodega nachos", "freeze-dried pizza", "nova noodles"];
  const gear = ["fur slides", "velvet capes", "chrome tracksuits", "moon boots", "photon grills"];
  const cash = (g, amount) => "$" + g.formatNumber(amount);
  const choice = (label, detail, resolve, cost = 0) => ({ label, detail, resolve, cost });
  const risk = (odds, win, lose) => () => Math.random() < odds ? win() : lose();
  const loss = (g, count) => {
    const jailed = g.jail(count);
    return jailed ? " · " + jailed + " CREW JAILED" : "";
  };
  const payout = (g, amount, punchline) => {
    g.earn(amount);
    return punchline + " +" + cash(g, amount);
  };
  const wound = (g, amount, punchline) => {
    g.damage(amount);
    return punchline + " · −" + amount + " HQ HP";
  };
  const mend = (g, amount, punchline) => punchline + " · +" + g.heal(amount) + " HQ HP";
  const flip = g => g.contest();
  const turfHit = g => flip(g) ? "🔥 TURF FLIPPED · TAKE IT BACK FOR 2× CASH!" : wound(g, 12, "THEY TOOK IT OUT ON HQ!");
  const pack = (g, item, count, cost = 0) => g.market.pack(item, count, cost);
  const cargoGift = (g, item, count, punchline) => {
    const packed = pack(g, item, count);
    return punchline + (packed ? " · +" + packed + " CARGO" : " · STASH FULL");
  };
  const heat = g => g.state.unlocks.heat ? " · +1 Heat" : "";
  const street = [
    ["blockade", g => {
      const bribe = Math.floor(g.state.cash * .3);
      const score = g.streetValue(135);
      const cop = callers[g.state.tierIndex];
      return [cop.toUpperCase() + " BLOCKADE!", cop + " has a toll booth and a handwritten badge. The receipt just says “mine.”", [
        choice("Pay the bribe", "Give up 30% of your cash for safe passage.", () => "TOLL PAID · KEEP IT MOVING!", bribe),
        choice("Ram through", "60% win " + cash(g, score) + " · 40% jail 1 crew and lose 15 HQ HP.", risk(.6,
          () => payout(g, score, "TOLL BOOTH JACKPOT!"),
          () => wound(g, 15, "THAT BOOTH HAD REBAR!") + loss(g, 1))),
        choice("Take the sewer", "50% find rare cargo" + (g.state.unlocks.heat ? heat(g) : " · lose 5 HQ HP to the flood") + ".", () => {
          const flooded = !g.state.unlocks.heat;
          if (flooded) g.damage(5);
          else g.changeHeat(1);
          const result = Math.random() < .5 ? cargoGift(g, 5, 1, "SEWER TREASURE!") : "PHEW! YOU MADE IT THROUGH.";
          return result + (flooded ? " · −5 HQ HP" : " · HEAT UP");
        }),
      ]];
    }],
    ["turf-ambush", g => {
      const bribe = Math.floor(g.state.cash * .25);
      const score = g.streetValue(180);
      const target = g.lastClaimed();
      const locate = target >= 0 ? g.venue(target) : "HQ";
      return ["RIVAL TURF AMBUSH!", "Rivals are outside " + locate + " putting their initials on your bins.", [
        choice("Hold the line", "55% win " + cash(g, score) + " · 45% lose " + (target >= 0 ? locate : "12 HQ HP") + ".", risk(.55,
          () => payout(g, score, "BIN DAY BELONGS TO YOU!"), () => turfHit(g))),
        choice("Pay protection", "Give up 25% of your cash to keep your ground.", () => "PROTECTION PAID · TURF SECURE!", bribe),
        choice("Send a decoy", "Jail 1 lookout to keep your ground and cash.", () => "DECOY TOOK THE HEAT!" + loss(g, 1), g.state.crewCounts.lookout_kid ? 0 : Infinity),
      ]];
    }],
    ["shady-dealer", g => {
      const quantity = g.market.space();
      const unit = Math.ceil(g.market.quote(0) * .3);
      const cost = quantity * unit;
      const score = g.streetValue(65);
      return ["SHADY DEALER IN THE ALLEY!", "A dealer opens a tiny trench coat. Inside is another coat, stuffed with cargo.", [
        choice("Buy the lot", "Fill " + quantity + " stash slots at 70% off" + heat(g) + ".", () => {
          pack(g, 0, quantity, unit);
          g.changeHeat(1);
          return "COAT CLEARED · +" + quantity + " CARGO!";
        }, quantity ? cost : Infinity),
        choice("Rob the dealer", "50% win " + cash(g, score) + " and fill stash · 50% lose 20 HQ HP.", risk(.5,
          () => cargoGift(g, 0, quantity, payout(g, score, "THE COAT IS YOURS!")),
          () => wound(g, 20, "SURPRISE! THE COAT HAD BACKUP."))),
        choice("Walk away", "+10 HQ HP" + (g.state.unlocks.heat ? " · −1 Heat" : "") + ".", () => {
          g.changeHeat(-1);
          return mend(g, 10, "LET THAT COAT WALK");
        }),
      ]];
    }],
    ["snacks", g => ["CREW DEMANDS SNACKS & DRIP!", "The crew wants " + snacks[g.state.tierIndex] + " and matching " + gear[g.state.tierIndex] + ". They have a petition.", [
      choice("Throw a feast", "+35% crew power for 45 street seconds.", () => { g.feast(); return "FEAST MODE · +35% CREW POWER!"; }, g.cost(45)),
      choice("Give a pep talk", "50% +20% Hype · 50% one crew member walks into lockup.", risk(.5,
        () => { g.hype(20); return "THEY BOUGHT THE SPEECH · HYPE UP!"; },
        () => "THE SPEECH BOMBED!" + loss(g, 1))),
      choice("Share the stash", "Trade 1 cargo for +50% Hype.", () => {
        g.market.seize(1); g.hype(50); return "STASH SHARED · HYPE UP!";
      }, g.market.size() ? 0 : Infinity),
    ]]],
    ["heist", g => ["THE HEIST HAS A GIFT SHOP!", "The vault tour ends beside an unattended tip jar labeled “definitely a trap.”", [
      choice("Swipe the tip jar", "Take " + cash(g, g.streetValue(45)) + " and leave.", () => payout(g, g.streetValue(45), "KEEP THE CHANGE!")),
      choice("Crack the vault", "45% win " + cash(g, g.streetValue(230)) + " · 55% jail 2 crew and lose 10 HQ HP.", risk(.45,
        () => payout(g, g.streetValue(230), "VAULT POPPED!"),
        () => wound(g, 10, "THE ALARM HAD AN ALARM!") + loss(g, 2))),
      choice("Sell fake tours", "Take " + cash(g, g.streetValue(80)) +
        (g.state.unlocks.heat ? heat(g) : " · lose 8 HQ HP when guests demand a refund") + ".", () => {
        const result = payout(g, g.streetValue(80), "GROUP RATE, BABY!");
        if (!g.state.unlocks.heat) return wound(g, 8, result);
        g.changeHeat(1);
        return result + " · HEAT UP";
      }),
    ]]],
    ["parking", g => ["TOW NOTICE!", "Your " + rides[g.state.tierIndex] + " is double-parked in a rival's reserved spot.", [
      choice("Pay the tow crew", "Get the ride back and heal 18 HQ HP.", () => mend(g, 18, "THEY THREW IN SPARE PARTS"), g.cost(35)),
      choice("Steal it back", "65% +25% Hype · 35% jail 1 crew and lose 12 HQ HP.", risk(.65,
        () => { g.hype(25); return "THE GETAWAY GOT APPLAUSE!"; }, () => wound(g, 12, "TOW CREW TOWED YOU!") + loss(g, 1))),
      choice("Part it out", "Pocket " + cash(g, g.streetValue(55)) + " · lose 8 HQ HP stripping your barricade.", () =>
        payout(g, g.streetValue(55), wound(g, 8, "SPARE PARTS SOLD") + " ·")),
    ]]],
    ["mascot", g => ["MASCOT IN WITNESS PROTECTION!", "A bodega cat in sunglasses offers to point out a rival cache for a snack.", [
      choice("Feed the cat", "Buy a tip. Score 3 cargo if your stash has room.", () => cargoGift(g, 6, 3, "MEOW MEANS JACKPOT"), g.cost(24)),
      choice("Follow for free", "50% win " + cash(g, g.streetValue(115)) + " · 50% lose 14 HQ HP.", risk(.5,
        () => payout(g, g.streetValue(115), "CACHE FOUND!"), () => wound(g, 14, "CAT LED YOU TO A MOUSE TRAP!"))),
      choice("Give it a badge", "+12 HQ HP from the newest security guard.", () => mend(g, 12, "CAPTAIN WHISKERS REPORTING")),
    ]]],
    ["inspection", g => ["HQ SAFETY INSPECTION!", "The inspector declares your front door “technically a large hole.”", [
      choice("Hire a contractor", "Repair 28 HQ HP.", () => mend(g, 28, "THAT HOLE HAS A LOCK NOW"), g.cost(38)),
      choice("Forge an inspection", "55% take " + cash(g, g.streetValue(100)) + " · 45% jail 1 crew and lose 16 HQ HP.", risk(.55,
        () => payout(g, g.streetValue(100), "REFUND APPROVED!"),
        () => wound(g, 16, "THEY CONDEMNED THE DOOR!") + loss(g, 1))),
      choice("Pay the fine", "Pay 10% cash" + (g.state.unlocks.heat ? " and drop 1 Heat" : " to stay open") + ".", () => {
        g.changeHeat(-1); return "FINE PAID · HQ STAYS OPEN!";
      }, Math.floor(g.state.cash * .1)),
    ]]],
    ["bootleg", g => ["BOOTLEG MERCH WAR!", "Someone is selling knockoff " + gear[g.state.tierIndex] + " with your name spelled correctly, which is suspicious.", [
      choice("Buy the trademark", "Gain +35% Hype and up to 2 cargo.", () => {
        g.hype(35); return cargoGift(g, 6, 2, "SIGNED, SEALED, DRIPPED");
      }, g.cost(32)),
      choice("Crash the stall", "60% win " + cash(g, g.streetValue(105)) + " · 40% rival turf strike.", risk(.6,
        () => payout(g, g.streetValue(105), "MERCH RECLAIMED!"), () => turfHit(g))),
      choice("Take a royalty", "Take " + cash(g, g.streetValue(30)) + " · lose 5% Hype.", () => {
        g.hype(-5); return payout(g, g.streetValue(30), "BRAND DEAL ·");
      }),
    ]]],
    ["fundraiser", g => ["BAIL FUND BAKE SALE!", "The rival gang showed up with a tray of suspiciously perfect " + snacks[g.state.tierIndex] + ".", [
      choice("Sponsor the bake sale", "Restore 1 jailed crew or heal 14 HQ HP.", () =>
        g.rescue(1) ? "ONE CREW SPRUNG ON A CUPCAKE!" : mend(g, 14, "THE CREW FIXED THE STOOP"), g.cost(28)),
      choice("Bet on your batch", "55% win " + cash(g, g.streetValue(125)) + " · 45% lose 20% of cash.", risk(.55,
        () => payout(g, g.streetValue(125), "BEST IN SHOW!"),
        () => "LAST PLACE · −" + cash(g, g.charge(Math.floor(g.state.cash * .2))))),
      choice("Sell recipes", "Take " + cash(g, g.streetValue(36)) + " and walk.", () => payout(g, g.streetValue(36), "SECRET SAUCE SOLD!")),
    ]]],
    ["radio", g => ["BASS CURFEW!", "The " + callers[g.state.tierIndex] + " confiscates anything louder than a disappointed sigh.", [
      choice("Soundproof HQ", "Heal 20 HQ HP.", () => mend(g, 20, "THICK WALLS, THICK BASS"), g.cost(30)),
      choice("Turn it up", "50% +55% Hype · 50% jail 2 crew" + heat(g) + ".", risk(.5,
        () => { g.hype(55); return "THE WHOLE DISTRICT FELT THAT!"; },
        () => { g.changeHeat(1); return "THE SPEAKERS RATTED YOU OUT!" + loss(g, 2); })),
      choice("Sell the speakers", "Take " + cash(g, g.streetValue(47)) + " · lose 15% Hype.", () => {
        g.hype(-15); return payout(g, g.streetValue(47), "BASS CASH!");
      }),
    ]]],
  ];
  const catalog = new Map(street);

  function marketAmbush(g, pending) {
    const bribe = Math.floor(g.state.cash * .2);
    const ditch = Math.ceil(g.market.size() / 3);
    return ["STASH RUN AMBUSH!", "The " + callers[g.state.tierIndex] + " boxed in your " + rides[g.state.tierIndex] +
      " on the way to " + g.venue(pending.destination) + ".", [
      choice("Bribe", "Give up 20% of your cash and keep the entire stash.", () => "BRIBE PAID · STASH DELIVERED!", bribe),
      choice("Fight", "60% win " + cash(g, g.streetValue(95)) + " · 40% lose 2 cargo, 1 crew and 15 HQ HP. Turf at risk.", risk(.6,
        () => payout(g, g.streetValue(95), "AMBUSH BUSTED!"),
        () => wound(g, 15, "THEY WRECKED YOUR RIDE!") + loss(g, 1) + " · −" + g.market.seize(2) + " CARGO" +
          (g.state.hqHp && flip(g) ? " · TURF FLIPPED!" : ""))),
      choice("Ditch cargo", "Drop " + ditch + " cargo and leave with your crew via the back alley.", () =>
        "CARGO DITCHED · −" + g.market.seize(ditch) + " CARGO · CREW SAFE!"),
    ]];
  }

  function restore(saved) {
    if (saved?.kind === "run" && Number.isInteger(saved.destination) && saved.destination >= 0 && saved.destination < 5) {
      return { kind: "run", destination: saved.destination };
    }
    if (saved?.kind === "street" && catalog.has(saved.id)) {
      const index = Number.isInteger(saved.index) && saved.index > 0 && saved.index < 5 ? saved.index : null;
      return { kind: "street", id: saved.id, index };
    }
    return null;
  }

  function init(game) {
    const modal = document.getElementById("dilemma-modal");
    const options = document.getElementById("dilemma-choices");
    const illustration = document.getElementById("dilemma-sticker");
    const stickers = {
      blockade: "tag_heat", "turf-ambush": "sticker_crown_skull", "shady-dealer": "tag_void",
      snacks: "sticker_chibi_gang", heist: "tag_hustle", parking: "sticker_lowrider",
      mascot: "sticker_mecha_cat", inspection: "tag_chrome", bootleg: "tag_swarm",
      fundraiser: "sticker_chibi_gang", radio: "tag_bass",
    };
    modal.addEventListener("cancel", event => event.preventDefault());

    function resume() {
      const pending = game.state.pendingDilemma;
      if (!pending || modal.open || document.querySelector("dialog[open]")) return false;
      const run = pending.kind === "run";
      const [title, copy, choices] = run ? marketAmbush(game, pending) : catalog.get(pending.id)(game);
      window.NEON_ASSETS.setSticker(illustration, run ? "sticker_lowrider" : stickers[pending.id]);
      document.getElementById("dilemma-kind").textContent = run ? "MARKET RUN · PAUSED" :
        pending.index ? "STREET DILEMMA · " + game.venue(pending.index) : "STREET DILEMMA · PAUSED";
      document.getElementById("dilemma-title").textContent = title;
      document.getElementById("dilemma-copy").textContent = copy;
      options.replaceChildren(...choices.map(({ label, detail, resolve, cost }, index) => {
        const button = document.createElement("button");
        button.type = "button";
        const heading = document.createElement("strong");
        heading.textContent = "ABC"[index] + " · " + label.toUpperCase();
        const description = document.createElement("span");
        description.textContent = detail + (cost === Infinity ? " · UNAVAILABLE" : cost ? " · COST " + cash(game, cost) : "");
        button.disabled = game.state.cash < cost;
        button.append(heading, description);
        button.addEventListener("click", () => {
          if (game.state.pendingDilemma !== pending || game.state.cash < cost) return;
          game.state.pendingDilemma = null;
          game.charge(cost);
          modal.close();
          const result = resolve();
          if (run && game.state.hqHp) game.market.arrive(pending.destination);
          game.finish(result);
        });
        return button;
      }));
      modal.showModal();
      game.pause();
      game.save();
      return true;
    }

    return {
      resume,
      push(index) {
        const state = game.state;
        if (index < 1 || state.pushDilemmas[index] || state.pendingDilemma) return false;
        let pool = street.filter(([id]) => !state.dilemmaHistory.includes(id));
        if (!pool.length) {
          state.dilemmaHistory = [];
          pool = street;
        }
        const id = pool[Math.floor(Math.random() * pool.length)][0];
        state.dilemmaHistory.push(id);
        state.pushDilemmas[index] = true;
        state.pendingDilemma = { kind: "street", id, index };
        return resume();
      },
      ambush(destination) {
        if (game.state.pendingDilemma) return false;
        game.state.pendingDilemma = { kind: "run", destination };
        return resume();
      },
    };
  }

  window.NEON_DILEMMAS = { init, restore };
})();
