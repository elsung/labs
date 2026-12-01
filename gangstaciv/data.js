(() => {
  "use strict";

  const PALETTE = {
    asphalt: "#0B0A16", concrete: "#1C1A33", magenta: "#FF1E8E", cyan: "#00F5FF",
    lime: "#B6FF00", gold: "#FFB800", crimson: "#FF2A4B", white: "#F4F7FF",
  };

  const TIERS = [
    { name: "STONE AGE · PEBBLE MOB", mission: "RUN THEM PEBBLES!", venues: ["CLUB UGH", "FLINT BODEGA", "BONE CHOP SHOP", "MAMMOTH BARBER", "SHAMAN VAULT", "GRONK'S CAVE"], incomeMult: 1,
      overlord: "overlord_stone", music: "bgm_stone",
      boss: { id: "boss_stone", attack: "🦴 MEGA BONE SLAM!", name: "BIG CLUB GRONK", title: "Inventor of Protection Pebbles", hp: 220, quote: "PROTECTION PEBBLES WENT UP. INFLATION, UNGA BUNGA!" } },
    { name: "MEDIEVAL HOOD · CROWN & CHROME", mission: "PUT THY BOOTS ON THE BLOCK", venues: ["NEON TAVERN", "CHARIOT GARAGE", "DRIP BLACKSMITH", "JOUST ARENA", "KING'S VAULT", "BARON'S CASTLE"], incomeMult: 4,
      overlord: "overlord_medieval", music: "bgm_medieval",
      boss: { id: "boss_medieval", attack: "⚔️ ROYAL TAX SMASH!", name: "BARON VON DRIP", title: "Duke of Unpaid Tavern Tabs", hp: 650, quote: "THY CHARIOT IS DOUBLE-PARKED. I CHALLENGE THEE TO A TOW!" } },
    { name: "199X NEON · BASS ON THE BLOCK", mission: "TURN THE BASS UP", venues: ["VIP NIGHTCLUB", "PACHINKO", "PIRATE FM", "CYBER LOUNGE", "DRIFT GARAGE", "RADIO HQ"], incomeMult: 16,
      boss: { id: "boss_t2_reiko", attack: "🔊 SUBWOOFER QUAKE!", name: "DJ SUBWOOFER REIKO", title: "Pirate-Radio Queen", hp: 1800, quote: "YOUR BLOCK GOT NO BASS. I CAN HEAR THE RENT DUE!" } },
    { name: "CYBER-MOON · LOW-G OUTLAWS", mission: "MAKE THE MOON PAY RENT", venues: ["CRATER CLUB", "ZERO-G CASINO", "MOON GARAGE", "ORBIT LOUNGE", "STAR VAULT", "RIVAL HQ"], incomeMult: 64,
      boss: { id: "boss_t4_pompadour", attack: "☄️ ORBITAL HAIR BEAM!", name: "COMMODORE POMPADOUR", title: "Low-G Lunar Biker", hp: 5200, quote: "MY POMPADOUR GETS JUPITER. YOUR SIGNAL GETS EVICTED!" } },
    { name: "GALACTIC SYNDICATE · COSMIC OGs", mission: "PUT THE STARS ON PAYROLL", venues: ["NEBULA CLUB", "WORMHOLE CASINO", "HYPER GARAGE", "NOVA LOUNGE", "DYSON VAULT", "EMPEROR HQ"], incomeMult: 256,
      boss: { id: "boss_t5_cassettex", attack: "📼 SIDE-B ERASE!", name: "EMPEROR CASSETTE-X", title: "Asteroid Boombox Warlord", hp: 15000, quote: "I OWN SIDE A AND SIDE B. YOU CAN HAVE THE REWIND BUTTON!" } },
  ];

  const LANDMARK_DURABILITY = [1, 1.25, 1.5, 1.75, 2];
  const ENCOUNTER = {
    build: 6, peak: 16, relief: 8, spacing: 1.5, liveCap: 4,
    budgets: [4, 5, 6, 7, 8],
    costs: { brawler: 1, tank: 2, bomber: 2, champion: 4 },
    lineups: [
      ["brawler", "brawler", "tank"],
      ["brawler", "tank", "bomber"],
      ["brawler", "tank", "bomber", "brawler"],
      ["brawler", "champion", "tank"],
      ["brawler", "champion", "bomber", "brawler"],
    ],
  };
  const TEAM = {
    recharge: 4.5, guardTime: 2.5, guardDamage: .25,
    assists: ["Mammoth-Bone Drive-By", "Chrome Chariot Charge", "Pirate Radio Laser Barrage", "Low-G Meteor Slam", "Galactic Star-Beam"],
    inventions: ["Caveman Fire", "Lowered Chariot", "Pirate Radio", "Low Gravity", "Side-B Rewind"],
    perks: ["Fire scatters clustered rivals", "Assist breaks Tank shields", "Guard chains an electric stun", "Double launch distance and collision hits", "First Assist each wave echoes"],
  };
  const RIVAL_ARCHETYPES = {
    brawler: { color: "#ff6980", hp: 2, speed: 125, scale: 1, lines: [
      "GROG WANTS YOUR CAVE!", "DRAW THY BLADE!", "SQUARE UP!", "AIRLOCK BRAWL!", "CATCH THESE COMETS!",
    ] },
    tank: { color: "#a7a5ff", hp: 5, speed: 112, scale: 1.28, lines: [
      "BONE SHIELD UP!", "SHIELD WALL!", "RIOT SHIELD UP!", "HULL PLATE UP!", "STAR SHIELD UP!",
    ] },
    bomber: { color: "#ff355f", hp: 3, speed: 97, scale: .97, lines: [
      "FLINT BURST!", "CATAPULT CHARGE!", "BASS GRENADE!", "PLASMA BURST!", "RED SHIFT!",
    ] },
    champion: { color: "#ef51cc", hp: 18, speed: 91, scale: 1.6, lines: [
      "BOW TO THE BONE CROWN!", "I HOLD THE CROWN!", "THE BLOCK STOPS HERE!", "KING OF THIS CRATER!", "MY STAR. MY RULES!",
    ] },
  };

  const STREET_LINES = [
    ["RUN THEM PEBBLES!", "THIS CAVE MINE NOW!", "MY MAMMOTH GOT HYDRAULICS!", "UGG GOT DRIP!", "NO TAX ON FIRE!"],
    ["THY COIN OR THY CROWN!", "YEET THE SHERIFF!", "CHROME KNIGHT DRIP!", "FOR THE HOOD, M'LORD!"],
    ["BEEP ME WHEN U PAID!", "CHECK THE RIMZ!", "RESPECT THE BLOCK!", "BASS TOO LOUD!"],
    ["ZERO-G SWAGGER!", "MOON TAX DUE!", "ORBITAL DRIP!"],
    ["BOW TO THE GALACTIC OG!", "YOUR PLANET IS OURS!", "COSMIC CLOUT!"],
  ];

  const CREW = [
    { id: "lookout_kid", era: 0, name: "Lookout Kid", desc: "Paid in slushies and secrets.", baseCost: 15, baseCps: .15, baseTurfRate: 0.12, icon: "▣" },
    { id: "hover_lowrider", era: 0, name: "Hover-Lowrider", desc: "Hydraulics for a car with no wheels.", baseCost: 75, baseCps: .72, baseTurfRate: 0.48, icon: "▰" },
    { id: "pager_hacker", era: 1, name: "Pager Hacker", desc: "Beep twice to reroute the cash.", baseCost: 300, baseCps: 2.2, baseTurfRate: 1.5, icon: "▥" },
    { id: "mecha_bodega_cat", era: 1, name: "Mecha-Bodega Cat", desc: "Nine lives. Three laser sights.", baseCost: 1250, baseCps: 7.2, baseTurfRate: 4, icon: "◆" },
    { id: "club_bouncer", era: 2, name: "Club Bouncer", desc: "Puts rivals on the wrong side of the velvet rope.", baseCost: 5500, baseCps: 21, baseTurfRate: 12, icon: "▤" },
    { id: "orbital_bass_cannon", era: 3, name: "Orbital Bass Cannon", desc: "Feel the drop from low orbit.", baseCost: 24000, baseCps: 65, baseTurfRate: 38, icon: "◉" },
    { id: "galactic_raid_drone", era: 4, name: "Galactic Raid Drone", desc: "Patrols the block at lightspeed.", baseCost: 110000, baseCps: 180, baseTurfRate: 120, icon: "✥" },
  ];

  const UPGRADES = [
    { id: "chrome_gold_chain", name: "Chrome Gold Chain", desc: "+20% street payouts.", cost: 45, effect: "street", bonus: .2, icon: "◇" },
    { id: "turbo_hydraulic_kit", name: "Turbo Hydraulic Kit", desc: "+25% crew and venue income.", cost: 180, effect: "income", bonus: .25, icon: "⋈" },
    { id: "dual_deck_mixtape", name: "Dual-Deck Mixtape", desc: "+25% Hype gain.", cost: 480, effect: "hype", bonus: .25, icon: "▥" },
    { id: "illegal_neon_underglow", name: "Illegal Neon Underglow", desc: "+20% street payouts.", cost: 1400, effect: "street", bonus: .2, icon: "≋" },
    { id: "laser_pompadour_comb", name: "Laser Pompadour Comb", desc: "+25% Hype gain.", cost: 4200, effect: "hype", bonus: .25, icon: "✧" },
    { id: "satellite_pager_relay", name: "Satellite Pager Relay", desc: "+25% crew and venue income.", cost: 15000, effect: "income", bonus: .25, icon: "⊕" },
    { id: "anti_gravity_boombox", name: "Anti-Gravity Boombox", desc: "+20% street payouts.", cost: 60000, effect: "street", bonus: .2, icon: "▣" },
    { id: "galactic_syndicate_crown", name: "Galactic Syndicate Crown", desc: "+25% crew and venue income.", cost: 250000, effect: "income", bonus: .25, icon: "▤" },
  ];

  const CONTRABAND = [
    { id: "turbo_tape_99", name: "Turbo-Tape 99", basePrice: 25, minPrice: 8, maxPrice: 76, desc: "Bootleg street-racing telemetry on chrome tape." },
    { id: "glow_ramen_dust", name: "Glow-Ramen Dust", basePrice: 48, minPrice: 14, maxPrice: 160, desc: "The packet glows through the bowl." },
    { id: "bootleg_tamago_mech", name: "Bootleg Tamago-Mech", basePrice: 128, minPrice: 34, maxPrice: 390, desc: "Comes with three button cells and a grudge." },
    { id: "zero_g_hair_gel", name: "Zero-G Hair Gel", basePrice: 250, minPrice: 80, maxPrice: 770, desc: "Maintains structural integrity in vacuum." },
    { id: "chrome_pager_chips", name: "Chrome Pager Chips", basePrice: 640, minPrice: 190, maxPrice: 2432, desc: "Unlocked to beep on every frequency." },
    { id: "smuggled_dark_matter_ice", name: "Smuggled Dark-Matter Ice", basePrice: 1800, minPrice: 520, maxPrice: 5600, desc: "Makes any soda weigh more than the fridge." },
    { id: "laser_gold_chains", name: "Laser Gold Chains", basePrice: 85, minPrice: 24, maxPrice: 357, desc: "Solid gold. Glows through a chrome jacket." },
    { id: "vip_club_passes", name: "VIP Club Passes", basePrice: 320, minPrice: 90, maxPrice: 1120, desc: "Backstage access on every planet." },
  ];

  // Every age has a supplier, a premium buyer, and three intermediate districts.
  const MARKET_SPOTS = [
    [.55, 1.3, 1, .78, 2.8],
    [1.15, .55, 1.44, 2.8, .83],
    [2.8, .7, 1, .55, 1.34],
    [.55, 1.42, 2.8, .8, 1],
    [1, .55, 1.62, .76, 2.8],
  ];
  const MARKET_DEMAND = 16;

  const PAGER_HEADLINES = [
    "COPS BAFFLED BY HOVER-CIVIC DOING DONUTS ON MOON",
    "LOCAL TEEN MONOPOLIZES BOOTLEG RAMEN FLAVOR PACKETS",
    "GALACTIC SENATE BANS BASS OVER 400dB",
    "BODEGA CAT DENIES OWNING THIRD LASER",
    "PAGER ROMANCE ENDS IN FREQUENCY DISPUTE",
    "ARCADE CABINET WINS SEAT ON CITY COUNCIL",
    "VENDING MACHINE DEMANDS PROTECTION MONEY",
    "LUNAR BARBER CHARGES EXTRA FOR REENTRY",
    "RIVAL CREW CHALLENGES A JUKEBOX TO A DANCE-OFF",
    "LOCAL DJ ARRESTED FOR MOVING THE MOON",
    "ASTEROID STRIP MALL OFFERS FREE TWO-HOUR ORBIT",
    "CHROME SUIT RECALLED FOR EXCESSIVE HOSTILITY",
  ];

  const DISTRICTS = [
    { short: "10,000 BC", scale: "100M VALLEY", hq: "NEON CAVE STOOP", color: "#ffc277" },
    { short: "1299 AD", scale: "5 KM KINGDOM", hq: "CHROME KEEP", color: "#f795ff" },
    { short: "199X", scale: "50 KM METRO", hq: "NEON PENTHOUSE", color: "#95aaff" },
    { short: "2099", scale: "384,000 KM ORBIT", hq: "LUNAR CITADEL", color: "#99ffcd" },
    { short: "9999", scale: "100,000 LY GALAXY", hq: "GALACTIC MOTHERSHIP", color: "#ffba78" },
  ];

  const CREW_NAMES = [
    ["Lookout Kid", "Mammoth-Bone Lowrider", "Grunt Translator", "Sabertooth Bodega Cat", "Club Ugh Bouncer", "Rockslide Bass Cannon", "Pterodactyl Scout"],
    ["Town Crier", "Lowered Chariot", "Pager Hacker", "Mecha-Bodega Cat", "Tavern Bouncer", "Bass Trebuchet", "Carrier-Pigeon Drone"],
    CREW.map(unit => unit.name),
    ["Crater Lookout", "Moon Buggy", "Habitat Hacker", "Mecha-Moon Cat", "Airlock Bouncer", "Orbital Bass Cannon", "Galactic Raid Drone"],
    ["Nebula Lookout", "Warp Lowrider", "Quantum Hacker", "Mecha-Nebula Cat", "Wormhole Bouncer", "Pulsar Bass Cannon", "Galactic Raid Drone"],
  ];

  const CONTRABAND_NAMES = [
    ["Bootleg Flint", "Mammoth Jerky Dust", "Counterfeit Pet Rock", "Tar Hair Gel", "Forbidden Fire Chips", "Glacier Cubes", "Gold Bone Chains", "Front-Row Cave Passes"],
    ["Forged Scrolls", "Glowing Gruel Dust", "Bootleg Clockwork Egg", "Royal Pomade", "Enchanted Ledger Chips", "Unlicensed Dragon Ice", "Gilded Chainmail", "Joust Box Seats"],
    CONTRABAND.map(item => item.name),
    ["Moon Buggy Tapes", "Crater Ramen Dust", "Bootleg Lunar Mech", "Zero-G Hair Gel", "Airlock Override Chips", "Comet Ice", "Laser Gold Chains", "Orbit Lounge Passes"],
    ["Warp-Speed Tapes", "Nebula Ramen Dust", "Bootleg Dyson Mech", "Pulsar Pomade", "Quantum Pager Chips", "Smuggled Dark-Matter Ice", "Photon Gold Chains", "Wormhole VIP Passes"],
  ];

  const HEIRS = [
    { id: "grog", names: ["OG Grog the Loud", "Lil' Grunt Almighty", "MC Ooga Booga"], era: 0,
      perk: "Bass Capacitor and +25% Hype", quirk: "Crew costs +5%", deal: "speaker_stack", hype: 1.25, cost: 1.05 },
    { id: "vex", names: ["Lady Vex the Flipper", "Dame Coinpurse", "Countess Cashout"], era: 1,
      perk: "$150 and +40% market profit", quirk: "Crew costs +10%", cash: 150, market: 1.4, cost: 1.1 },
    { id: "catnip", names: ["Sir Catnip IX", "Duke Purrjury", "Baron von Mittens"], era: 1,
      perk: "2 Mecha-Cats and Crew Amplifier", quirk: "Lookouts earn $0", deal: "cat_lobby", cats: 2, noLookoutIncome: true },
    { id: "turbo", names: ["Baroness Turbo", "Lady Burnout", "Velvet Vroom"], era: 3,
      perk: "+35% Assist damage and capture surge", quirk: "Crew costs +8%", focus: 1.35, cost: 1.08 },
    { id: "chrome", names: ["DJ Chrome-Bone", "MC Side B", "Grandmaster Buffer"], era: 2,
      perk: "+30% club income", quirk: "Bosses have +15% HP", club: 1.3, bossHp: 1.15 },
    { id: "nova", names: ["Don Nebula", "Big Uncle Black Hole", "Princess Tax Eclipse"], era: 4,
      perk: "Start with Chrome Cash Till", quirk: "Crew costs +10%", deal: "gold_plated_everything", cost: 1.10 },
  ];

  const DYNASTY_TECH = [
    { id: "opening_hand", name: "Opening Hand", cost: 10, desc: "Start with 1 Clout Point." },
    { id: "reroll", name: "Extra Clout", cost: 15, desc: "Start with 1 extra Clout Point." },
    { id: "starting_crew", name: "Starting Crew", cost: 20, desc: "Start with 3 Lookouts and a Lowrider." },
    { id: "faster_hype", name: "Faster Hype", cost: 25, desc: "Generate 25% more Hype." },
    { id: "legacy_gain", name: "+20% Legacy Gain", cost: 30, desc: "Earn 20% more REP from bosses and landmarks." },
  ];

  const portraits = ["cutin_overdrive", "cutin_boss_challenge", "cutin_boss_victory", "cutin_timeline_takeover"];
  const CHAOS_DEALS = [
    ["speaker_stack", "Speaker Stack", "BASS", "🔊", "+150% Hype", "+25% Heat gain"],
    ["encore", "Encore", "BASS", "🎛", "+6s Overdrive", "Half income for 4s after Overdrive"],
    ["feedback_loop", "Feedback Loop", "BASS", "⟲", "Charge Hype during Overdrive at 75%", ""],
    ["drop_the_moon", "Drop the Moon", "BASS", "☾", "Overdrive hits all landmarks for 20% HP and the boss for 8%", "+1 Heat per activation"],
    ["gold_plated_everything", "Gold-Plated Everything", "CHROME", "✦", "+100% income", "+30% purchase costs"],
    ["protection_racket", "Protection Racket", "CHROME", "▣", "+20% income per owned landmark", "Missed raids cost 15% of cash"],
    ["compound_crime", "Compound Crime", "CHROME", "↗", "+3% income per 10s, up to +90% per district", ""],
    ["tight_fist", "Tight Fist", "CHROME", "✊", "+10% payouts per 10s, up to +100%", "Resets on purchase"],
    ["wanted_poster", "Wanted Poster", "HEAT", "★", "+40% income per Heat star", ""],
    ["hot_money", "Hot Money", "HEAT", "🔥", "3× payouts at five stars", "Half payouts at zero or one star"],
    ["dirty_badge", "Dirty Badge", "HEAT", "⬟", "Blocked raids pay an extra 10% of cash", "Disables Lay Low"],
    ["burn_notice", "Burn Notice", "HEAT", "⚡", "+100% Focus Rally capture", "Heat never decays"],
    ["bulk_discount", "Bulk Discount", "HUSTLE", "▦", "−40% crew costs", "Drafts offer two choices"],
    ["insider_pager", "Insider Pager", "HUSTLE", "◈", "+60% contraband sale proceeds", ""],
    ["loaded_coin", "Loaded Coin", "HUSTLE", "🎲", "60% Let It Ride odds and −25% base boss HP", ""],
    ["fence_everything", "Fence Everything", "HUSTLE", "▤", "Each landmark drops a crate worth 15s of income", ""],
    ["headcount", "Headcount", "SWARM", "♟", "+2% income per crew member", ""],
    ["copy_machine", "Copy Machine", "SWARM", "▥", "+1 free crew per hire", "Crew cost growth rises to 1.22"],
    ["cat_lobby", "Cat Lobby", "SWARM", "🐈", "Cats cost 50% less and capture twice as fast", "Lookout Kids contribute zero capture"],
    ["rush_hour", "Rush Hour", "SWARM", "»", "+5% capture per crew member, up to +300%", "+50% Heat gain"],
    ["black_hole_wallet", "Black Hole Wallet", "VOID", "◉", "4× payouts", "Lose 2% of cash per second"],
    ["nine_lives_clause", "Nine Lives Clause", "VOID", "◆", "Each cat multiplies all cat income by 1.09", "Lose 10% of a random non-cat crew type every 60s"],
    ["side_b_is_pain", "Side B Is Pain", "VOID", "▧", "+1 to each × payout card", "Boss HP rises 50%"],
    ["deal_with_the_static", "Deal With the Static", "VOID", "☠", "Two immediate bonus drafts", "Lose two card slots"],
  ].map(([id, name, tag, icon, upside, downside], i) => ({
    id, name, tag, icon, upside, downside, cardSlot: portraits[i % portraits.length],
  }));

  const INVENTIONS = [
    ["rocket_tags", "Rocket Tags", "BASS", "🚀", "+25% Assist damage and capture surge"],
    ["bubble_wrap", "Battle Bubble Wrap", "HEAT", "🫧", "+7 HQ HP at each Relief"],
    ["crew_amplifier", "Crew Amplifier", "SWARM", "📣", "+25% squad brawl power and faster capture"],
    ["bass_capacitor", "Bass Capacitor", "BASS", "🔋", "+35% Hype gain"],
    ["chrome_till", "Chrome Cash Till", "CHROME", "💵", "+20% crew and street payouts"],
    ["bargain_blueprints", "Bargain Blueprints", "HUSTLE", "🛠", "Crew hires cost 20% less"],
    ["trade_scanner", "Trade Scanner", "HUSTLE", "📡", "+12% market sale price"],
    ["salvage_claw", "Salvage Claw", "VOID", "🦾", "Each cleared wave pays an extra bounty"],
  ].map(([id, name, tag, icon, upside], i) => ({
    id, name, tag, icon, upside, cardSlot: portraits[i % portraits.length],
  }));

  const PASSIVE_HYPE_PER_SECOND = 56 / 18;

  window.NEON_DATA = {
    PALETTE, TIERS, DISTRICTS, CREW, UPGRADES, CONTRABAND, PAGER_HEADLINES, CHAOS_DEALS, INVENTIONS, PASSIVE_HYPE_PER_SECOND,
    CREW_NAMES, CONTRABAND_NAMES, HEIRS, DYNASTY_TECH, STREET_LINES, MARKET_SPOTS, MARKET_DEMAND,
    LANDMARK_DURABILITY, RIVAL_ARCHETYPES, ENCOUNTER, TEAM,
  };
})();
