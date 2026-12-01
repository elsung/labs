(() => {
  "use strict";

  const { CONTRABAND, CONTRABAND_NAMES, TIERS, MARKET_SPOTS, MARKET_DEMAND } = window.NEON_DATA;
  const { has } = window.NEON_SKILLS;
  const events = [
    { id: "chrome_pager_chips", factor: 2.1 },
    { id: "laser_gold_chains", factor: 2.2 },
    { id: "glow_ramen_dust", factor: .5 },
    { id: "vip_club_passes", factor: 2 },
  ];

  const stickers = ["item_turbotape", "item_ramen", "item_tamagomech", "sticker_chibi_gang",
    "crew_hacker", "tag_void", "item_chains", "tag_chrome"];

  function init(game) {
    const list = document.getElementById("market-list");
    const panel = document.getElementById("tab-market");
    panel.querySelector(".sticker-heading").prepend(window.NEON_ASSETS.sticker("sticker_mecha_cat"));
    const clock = document.getElementById("market-clock");
    const countdown = document.getElementById("market-countdown");
    const alert = document.getElementById("market-event");
    const stash = document.getElementById("stash-capacity");
    const stashLabel = document.getElementById("stash-label");
    const location = document.getElementById("market-location");
    const demand = document.getElementById("market-demand");
    const spots = document.getElementById("market-spots");
    const trends = new Map();
    let deadline;
    let ticksUntilEvent;
    let previousEvent;
    let eventLive = false;
    const interval = 10;
    let lastTick;
    const cash = amount => "$" + game.formatNumber(amount);
    const signed = percentage => (percentage > 0 ? "+" : "") + percentage + "%";
    const scale = () => TIERS[game.state.tierIndex].incomeMult * game.state.prestigeMult;
    const localRate = index => index % 2 === 0 ? MARKET_SPOTS[TIERS[game.state.tierIndex].artEra][index / 2] ?? 1 : 1;
    const available = () => game.state.venueProgress.flatMap((value, index) => value >= 1 ? [index] : []);
    const activeSpot = () => available().includes(game.state.marketSpot) ? game.state.marketSpot : available()[0];
    const priceOf = item => Math.max(1, Math.round(game.state.marketPrices[item.id] * scale() * localRate(activeSpot())));
    const buyPriceOf = item => priceOf(item);
    const size = () => Object.values(game.state.inventory).reduce((sum, count) => sum + count, 0);
    const capacity = () => 12 + (has(game.state, "deep_pockets") ? 10 : 0) + Math.min(10, Math.floor(game.crewCount / 4));
    const space = () => Math.max(0, capacity() - size());
    const buyQuantity = price => Math.min(space(), Math.floor(game.state.cash / price));
    const sellPriceOf = item => Math.max(1, Math.floor(priceOf(item) * .85 * game.rules.sellMult));
    const sellQuantity = (id, spot = activeSpot()) => Math.min(game.state.inventory[id], game.state.marketDemand[spot] ?? 0);
    function pack(index, count, unitCost = 0) {
      const quantity = Math.min(space(), count);
      if (!quantity) return 0;
      const { id } = CONTRABAND[index];
      const { inventory, marketAvgPrices } = game.state;
      inventory[id] += quantity;
      marketAvgPrices[id] += (unitCost - marketAvgPrices[id]) * (quantity / inventory[id]);
      return quantity;
    }

    function travel(index) {
      if (index === activeSpot() || !available().includes(index)) return;
      game.state.marketSpot = index;
      if (size()) game.toast("STASH DELIVERED · " + TIERS[game.state.tierIndex].venues[index], "profit");
      game.save();
      game.refresh();
    }

    const spotButtons = TIERS[0].venues.map((_, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.spot = index;
      button.append(document.createElement("strong"), document.createElement("small"));
      button.addEventListener("click", () => travel(index));
      spots.append(button);
      return button;
    });

    function updateRoute() {
      const state = game.state;
      const owned = available();
      const current = activeSpot();
      const names = TIERS[state.tierIndex].venues;
      stash.max = capacity();
      stash.value = size();
      game.setText(stashLabel, "STASH " + game.formatNumber(size()) + " / " + capacity());
      game.setText(location, current === undefined ? "Claim a landmark to trade" : "RUN STASH · " + names[current]);
      game.setText(demand, current === undefined ? "" : state.marketDemand[current] ? state.marketDemand[current] + " BUYER SLOTS" : "BUYERS FULL UNTIL DROP");
      const informant = has(state, "street_informant");
      const low = Math.min(...owned.map(localRate));
      const high = Math.max(...owned.map(localRate));
      spotButtons.forEach((button, index) => {
        button.hidden = !owned.includes(index);
        if (button.hidden) return;
        button.disabled = index === current;
        button.setAttribute("aria-pressed", String(index === current));
        button.setAttribute("aria-label", (index === current ? "At " : "Run stash to ") + names[index]);
        const rate = localRate(index);
        const label = informant && owned.length > 1 && rate === low ? "BEST BUY" :
          informant && owned.length > 1 && rate === high && state.marketDemand[index] ? "HOT SELL" :
            rate < 1 ? "CHEAP" : rate > 1 ? "HOT" : "BASE";
        button.dataset.quote = rate < 1 ? "cheap" : rate > 1 ? "hot" : "base";
        game.setText(button.firstElementChild, names[index]);
        game.setText(button.lastElementChild, label + " " + signed(Math.round((rate - 1) * 100)));
      });
      return current !== undefined;
    }

    function trade(item, action) {
      const state = game.state;
      const spot = activeSpot();
      if (spot === undefined) return;
      const id = item.id;
      if (action === "sell") {
        const quantity = sellQuantity(id, spot);
        if (!quantity) return;
        const proceeds = quantity * sellPriceOf(item);
        const profit = proceeds - quantity * state.marketAvgPrices[id];
        state.inventory[id] -= quantity;
        state.marketDemand[spot] -= quantity;
        if (!state.inventory[id]) state.marketAvgPrices[id] = 0;
        if (profit > 0) {
          const boostedProfit = profit * game.incomeMultiplier() * game.rules.marketProfit;
          game.earn(proceeds - profit + boostedProfit);
          game.raise(Math.min(8, quantity * 2));
          game.sfx("marketSellProfit");
          game.toast("JACKPOT FLIP! +" + cash(boostedProfit) + " PROFIT", "profit");
        } else {
          game.earn(proceeds);
          game.sfx("cashChime");
          game.toast("SOLD " + game.formatNumber(quantity) + " · " + cash(proceeds));
        }
      } else {
        const price = buyPriceOf(item);
        const affordable = buyQuantity(price);
        const quantity = action === "max" ? affordable : Math.min(affordable, 1);
        if (!quantity) return;
        state.cash -= quantity * price;
        pack(CONTRABAND.indexOf(item), quantity, price);
        game.sfx("marketBuy");
      }
      game.save();
      game.refresh();
    }

    const cards = CONTRABAND.map((item, index) => {
      const card = document.createElement("article");
      card.className = "market-card";
      card.innerHTML = '<div class="market-item"><span class="market-icon" aria-hidden="true"></span><div><h3></h3><p></p></div><div class="market-price"><strong></strong><small></small><span class="market-price-tag" hidden></span></div></div><div class="market-holdings"><span></span><span></span></div><div class="market-actions"><button type="button" data-trade="buy">BUY 1</button><button type="button" data-trade="max">MAX BUY</button><button type="button" data-trade="sell">SELL ALL</button></div>';
      card.dataset.item = item.id;
      card.querySelector("h3").textContent = item.name;
      card.querySelector("p").textContent = item.desc;
      card.querySelector(".market-icon").append(window.NEON_ASSETS.sticker(stickers[index], "card-sticker"));
      const [buy, max, sell] = card.querySelectorAll("button");
      for (const button of [buy, max, sell]) {
        button.setAttribute("aria-label", button.textContent + " · " + item.name);
        button.addEventListener("click", () => trade(item, button.dataset.trade));
      }
      list.append(card);
      const [owned, average] = card.querySelectorAll(".market-holdings span");
      return { name: card.querySelector("h3"), description: card.querySelector("p"), price: card.querySelector("strong"), trend: card.querySelector("small"), tag: card.querySelector(".market-price-tag"), owned, average, buy, max, sell };
    });

    function updateCards() {
      if (panel.hidden) return;
      const state = game.state;
      const canTrade = updateRoute();
      CONTRABAND.forEach((item, index) => {
        const { name, description, price, trend, tag, owned, average, buy, max, sell } = cards[index];
        const eraName = CONTRABAND_NAMES[state.tierIndex][index];
        game.setText(name, eraName);
        description.hidden = eraName !== item.name;
        const id = item.id;
        const current = sellPriceOf(item);
        const count = state.inventory[id];
        const avg = state.marketAvgPrices[id];
        const direction = trends.get(id) || 0;
        const change = Math.round((state.marketPrices[id] / item.basePrice - 1) * 100);
        const quoteDiff = Math.round((state.marketPrices[id] * localRate(activeSpot()) / item.basePrice - 1) * 100);
        tag.hidden = !canTrade || Math.abs(quoteDiff) < 10;
        tag.dataset.quote = quoteDiff < 0 ? "cheap" : "hot";
        game.setText(tag, quoteDiff < 0 ? "📉 CHEAP!" : "🔥 HOT!");
        game.setText(price, cash(current) + " SELL");
        game.setText(buy, "BUY · " + cash(buyPriceOf(item)));
        const quantity = sellQuantity(id);
        game.setText(sell, quantity && quantity < count ? "SELL " + game.formatNumber(quantity) : "SELL ALL");
        for (const button of [buy, max, sell]) button.setAttribute("aria-label", button.textContent + " · " + eraName);
        sell.title = "Sell each for " + cash(current);
        game.setText(trend, (direction > 0 ? "▲" : direction < 0 ? "▼" : "━") + " " + signed(change));
        trend.dataset.direction = direction;
        trend.setAttribute("aria-label", (direction > 0 ? "Rising" : direction < 0 ? "Falling" : "Flat") + ", " + signed(change) + " vs base");
        game.setText(owned, game.formatNumber(count) + " OWNED");
        game.setText(average, "AVG BUY " + (count ? cash(avg) : "—"));
        buy.disabled = max.disabled = !canTrade || buyQuantity(buyPriceOf(item)) <= 0;
        sell.disabled = !canTrade || !quantity;
        sell.classList.toggle("profitable", quantity > 0 && current > avg);
      });
    }

    function nextEventGap() {
      return 2 + Math.floor(Math.random() * 2);
    }

    function drop() {
      const { marketPrices, marketDemand } = game.state;
      marketDemand.fill(MARKET_DEMAND);
      let event;
      if (--ticksUntilEvent === 0) {
        const choices = events.filter(candidate => candidate !== previousEvent);
        event = previousEvent = choices[Math.floor(Math.random() * choices.length)];
        ticksUntilEvent = nextEventGap();
      }
      eventLive = Boolean(event);
      alert.hidden = !eventLive;
      for (const item of CONTRABAND) {
        const before = marketPrices[item.id];
        const drift = (item.basePrice - before) * .38;
        const swing = item.basePrice * (Math.random() * 1.05 - .525);
        const factor = event?.factor;
        const quote = event?.id === item.id ? item.basePrice * factor : before + drift + swing;
        const next = Math.max(item.minPrice, Math.min(item.maxPrice, Math.round(quote)));
        marketPrices[item.id] = next;
        trends.set(item.id, Math.sign(next - before));
      }
      if (event) {
        const item = CONTRABAND.find(entry => entry.id === event.id);
        const change = Math.round((marketPrices[item.id] / item.basePrice - 1) * 100);
        const eraName = CONTRABAND_NAMES[game.state.tierIndex][CONTRABAND.indexOf(item)];
        game.setText(alert, eraName + " " + signed(change) + (change > 0 ? " · SPIKE LIVE" : " · CRASH LIVE"));
      }
      game.save();
    }

    function tick(now, notify, paused = false) {
      if (paused) deadline += now - lastTick;
      lastTick = now;
      if (now >= deadline) {
        deadline = now + interval * 1000;
        drop();
        notify();
      }
      const left = (deadline - now) / 1000;
      game.setText(clock, "NEXT DROP: " + Math.ceil(left) + "s");
      countdown.value = left;
    }

    function reset() {
      lastTick = performance.now();
      deadline = lastTick + interval * 1000;
      countdown.max = interval;
      alert.hidden = true;
      eventLive = false;
      ticksUntilEvent = nextEventGap();
      previousEvent = undefined;
      trends.clear();
      tick(performance.now(), () => {});
    }

    return { updateCards, tick, reset, get eventLive() { return eventLive; } };
  }

  window.NEON_MARKET = { init };
})();
