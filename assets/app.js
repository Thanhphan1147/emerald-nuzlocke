(() => {
  "use strict";

  const GAME_CONFIGS = {
    emerald: {
      data: "data/emerald.json",
      storageKey: "emerald-nuzlocke-v1",
      title: "Emerald Nuzlocke",
      kicker: "Hoenn · Gen III",
      loading: "Loading the Hoenn field guide…",
    },
    platinum: {
      data: "data/platinum.json",
      storageKey: "platinum-nuzlocke-v1",
      title: "Platinum Nuzlocke",
      kicker: "Sinnoh · Gen IV",
      loading: "Loading the Sinnoh field guide…",
    },
  };
  const GAME_KEY = "nuzlocke-game";
  const CATEGORY_LABELS = {
    walk: "Grass & caves",
    surf: "Surfing",
    fishing: "Fishing",
    seaweed: "Underwater",
    special: "Special",
  };
  const CATEGORY_CHIP_LABELS = {
    walk: "Grass",
    surf: "Surf",
    fishing: "Fishing",
    seaweed: "Dive",
    special: "Special",
  };
  const CATEGORY_ORDER = ["walk", "surf", "fishing", "seaweed", "special"];
  const CAP_FILTERS = [
    { id: "all", label: "All" },
    { id: "gym", label: "Gyms", tiers: ["gym"] },
    { id: "story", label: "Story", tiers: ["rival", "villain"] },
    { id: "league", label: "League", tiers: ["elite_four", "champion"] },
    { id: "postgame", label: "Post-game", tiers: ["postgame"] },
  ];
  const STAT_LABELS = {
    atk: "Attack",
    def: "Defense",
    spa: "Sp. Atk",
    spd: "Sp. Def",
    spe: "Speed",
  };
  const NATURE_STAT_ORDER = ["atk", "def", "spa", "spd", "spe"];
  const NATURES = [
    { name: "Lonely", up: "atk", down: "def" },
    { name: "Brave", up: "atk", down: "spe" },
    { name: "Adamant", up: "atk", down: "spa" },
    { name: "Naughty", up: "atk", down: "spd" },
    { name: "Bold", up: "def", down: "atk" },
    { name: "Relaxed", up: "def", down: "spe" },
    { name: "Impish", up: "def", down: "spa" },
    { name: "Lax", up: "def", down: "spd" },
    { name: "Modest", up: "spa", down: "atk" },
    { name: "Mild", up: "spa", down: "def" },
    { name: "Quiet", up: "spa", down: "spe" },
    { name: "Rash", up: "spa", down: "spd" },
    { name: "Calm", up: "spd", down: "atk" },
    { name: "Gentle", up: "spd", down: "def" },
    { name: "Sassy", up: "spd", down: "spe" },
    { name: "Careful", up: "spd", down: "spa" },
    { name: "Timid", up: "spe", down: "atk" },
    { name: "Hasty", up: "spe", down: "def" },
    { name: "Jolly", up: "spe", down: "spa" },
    { name: "Naive", up: "spe", down: "spd" },
  ];
  const NEUTRAL_NATURES = ["Hardy", "Docile", "Serious", "Bashful", "Quirky"];

  const ICONS = {
    plus: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12.5 4.3 4.3L19 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" fill="currentColor"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 4 20 20M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.8 10.8 0 0 1 12 5c5.5 0 9 5.2 9 7 0 .8-.5 1.9-1.5 3M6.1 6.1C3.6 7.7 2 10.3 2 12c0 1.8 3.5 7 10 7 1.2 0 2.3-.2 3.3-.6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.9"/><path d="M12 10.7V17M12 7.6v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  };

  const state = {
    gameId: "emerald",
    data: null,
    routes: [],
    routeById: {},
    chapters: [],
    caps: [],
    encounters: {},
    items: {},
    party: [],
    dupesClause: true,
    view: "tracker",
    teamSourceGame: null,
    teamBox: 0,
  };

  const datasetCache = {};

  let currentRoute = null;
  let openSheet = null;
  let lastFocused = null;
  let encFilter = "all";
  let encSearch = "";
  let capFilter = "all";
  let resetTimer = null;
  let teamDetailGame = null;
  let teamDetailSlug = null;
  let teamDetailCaughtSlug = null;
  let teamRenderToken = 0;
  let toastTimer = null;
  let scrollFrame = 0;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]));
  }

  function titleCase(value) {
    if (!value) return "";
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function icon(name) {
    return ICONS[name] || "";
  }

  function levelRange(encounter) {
    if (encounter.levelMin === encounter.levelMax) return `Lv ${encounter.levelMin}`;
    return `Lv ${encounter.levelMin}–${encounter.levelMax}`;
  }

  function typePills(types) {
    if (!types || !types.length) return "";
    return types
      .map((type) => {
        const safe = String(type).replace(/[^a-z]/g, "");
        return `<span class="type-pill type-${safe}">${escapeHtml(type)}</span>`;
      })
      .join("");
  }

  function prettyMoveName(slug) {
    return String(slug)
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  const EVOLUTION_ITEM_NAMES = {
    "kings-rock": "King's Rock",
    "deep-sea-tooth": "Deep Sea Tooth",
    "deep-sea-scale": "Deep Sea Scale",
  };

  function prettyItemName(slug) {
    if (!slug) return "";
    return EVOLUTION_ITEM_NAMES[slug] || prettyMoveName(slug);
  }

  function speciesName(slug) {
    const species = state.data && state.data.species ? state.data.species[slug] : null;
    return species ? species.name : prettyMoveName(slug);
  }

  function prettyLocationName(slug) {
    if (!slug) return "";
    if (slug === "mt-coronet") return "Mt. Coronet";
    const route = slug.match(/^sinnoh-(?:sea-)?route-(\d+)$/);
    if (route) return `Route ${route[1]}`;
    return prettyMoveName(slug);
  }

  function genderNote(evo) {
    if (evo.gender === 1) return " (female only)";
    if (evo.gender === 2) return " (male only)";
    return "";
  }

  function evolutionConditionText(evo) {
    if (!evo) return "";
    const from = speciesName(evo.from);
    const gender = genderNote(evo);
    if (evo.trigger === "use-item") {
      return `Evolves from ${from} with ${prettyItemName(evo.item)}${gender}`;
    }
    if (evo.trigger === "trade") {
      let cond = "by trade";
      if (evo.heldItem) cond += ` holding ${prettyItemName(evo.heldItem)}`;
      if (evo.tradeSpecies) cond += ` for ${speciesName(evo.tradeSpecies)}`;
      return `Evolves from ${from} ${cond}${gender}`;
    }
    if (evo.trigger === "shed") {
      return `Evolves from ${from} with an empty party slot and a spare Poké Ball`;
    }
    if (evo.trigger === "level-up") {
      const parts = [];
      if (evo.minLevel) parts.push(`at Lv ${evo.minLevel}`);
      if (evo.minHappiness) parts.push(`with Friendship ${evo.minHappiness}+`);
      if (evo.minBeauty) parts.push(`with Beauty ${evo.minBeauty}+`);
      if (evo.minAffection) parts.push(`with Affection ${evo.minAffection}+`);
      if (evo.timeOfDay === "day") parts.push("during the day");
      else if (evo.timeOfDay === "night") parts.push("at night");
      if (evo.heldItem) parts.push(`holding ${prettyItemName(evo.heldItem)}`);
      if (evo.knownMove) parts.push(`knowing ${prettyMoveName(evo.knownMove)}`);
      if (evo.knownMoveType) parts.push(`with a ${titleCase(evo.knownMoveType)}-type move`);
      if (evo.location) parts.push(`at ${prettyLocationName(evo.location)}`);
      if (evo.needsOverworldRain) parts.push("in rain");
      return `Evolves from ${from}${parts.length ? " " + parts.join(" ") : ""}`;
    }
    return `Evolves from ${from}${evo.trigger ? ` (${evo.trigger})` : ""}`;
  }

  function renderMoveRows(learnset) {
    const moveData = (state.data && state.data.moves) || {};
    return learnset.map((entry) => {
      const move = moveData[entry.move] || {
        name: prettyMoveName(entry.move),
        type: "normal",
        power: null,
        accuracy: null,
        pp: null,
      };
      const levelLabel = entry.level > 0 ? `Lv ${entry.level}` : "Evo";
      const power = move.power == null ? "—" : move.power;
      const accuracy = move.accuracy == null ? "—" : move.accuracy;
      const pp = move.pp == null ? "—" : move.pp;
      return `<div class="move-row">
        <span class="move-level">${escapeHtml(levelLabel)}</span>
        <span class="move-copy">
          <span class="move-name-line">
            <span class="move-name">${escapeHtml(move.name)}</span>
            <span class="type-pills">${typePills([move.type])}</span>
          </span>
          <span class="move-meta">Pow ${escapeHtml(String(power))} · Acc ${escapeHtml(String(accuracy))} · PP ${escapeHtml(String(pp))}</span>
        </span>
      </div>`;
    }).join("");
  }

  function renderLearnset(slug, options = {}) {
    const data = options.data || state.data;
    const speciesMap = (data && data.species) || {};
    const species = speciesMap[slug];
    if (!species || !Array.isArray(species.learnset) || !species.learnset.length) return "";
    const openAttr = options.open ? " open" : "";

    if (options.singleStage) {
      const evoText = evolutionConditionText(species.evolution);
      return `<details class="learnset-panel"${openAttr}>
      <summary><span>Level-up learnset</span><span class="learnset-count">${species.learnset.length} moves</span></summary>
      <div class="learnset-stages">
        <section class="learnset-stage is-current">
          <header class="learnset-stage-head">
            <img class="sprite" src="assets/sprites/${species.id}.png" alt="" width="30" height="30" loading="lazy">
            <span class="learnset-stage-name">${escapeHtml(species.name)}</span>
            <span class="type-pills">${typePills(species.types)}</span>
          </header>
          ${evoText ? `<p class="learnset-stage-evo">${escapeHtml(evoText)}</p>` : ""}
          <div class="learnset-list">${renderMoveRows(species.learnset)}</div>
        </section>
      </div>
    </details>`;
    }

    const stages = speciesFamily(slug, speciesMap)
      .map((member) => speciesMap[member])
      .filter((member) => member && Array.isArray(member.learnset) && member.learnset.length);

    if (stages.length <= 1) {
      return `<details class="learnset-panel"${openAttr}>
      <summary><span>Level-up learnset</span><span class="learnset-count">${species.learnset.length} moves</span></summary>
      <div class="learnset-list">${renderMoveRows(species.learnset)}</div>
    </details>`;
    }

    const totalMoves = stages.reduce((sum, member) => sum + member.learnset.length, 0);
    const stageMarkup = stages.map((member) => {
      const isCurrent = member === species;
      const evoText = evolutionConditionText(member.evolution);
      return `<section class="learnset-stage${isCurrent ? " is-current" : ""}">
        <header class="learnset-stage-head">
          <img class="sprite" src="assets/sprites/${member.id}.png" alt="" width="30" height="30" loading="lazy">
          <span class="learnset-stage-name">${escapeHtml(member.name)}</span>
          <span class="type-pills">${typePills(member.types)}</span>
          ${isCurrent ? '<span class="learnset-stage-tag">Caught here</span>' : ""}
        </header>
        ${evoText ? `<p class="learnset-stage-evo">${escapeHtml(evoText)}</p>` : ""}
        <div class="learnset-list">${renderMoveRows(member.learnset)}</div>
      </section>`;
    }).join("");

    return `<details class="learnset-panel"${openAttr}>
      <summary><span>Level-up learnsets</span><span class="learnset-count">${stages.length} stages · ${totalMoves} moves</span></summary>
      <div class="learnset-stages">${stageMarkup}</div>
    </details>`;
  }

  function speciesFamily(slug, speciesMap) {
    const map = speciesMap || (state.data && state.data.species) || {};
    const species = map[slug] || null;
    return species && Array.isArray(species.family) && species.family.length ? species.family : [slug];
  }

  function itemKey(item) {
    return `${item.hidden ? "h" : "v"}:${item.name}`;
  }

  function saveState() {
    try {
      localStorage.setItem(storageKey(), JSON.stringify({
        v: 1,
        encounters: state.encounters,
        items: state.items,
        party: state.party,
        dupesClause: state.dupesClause,
      }));
    } catch (_) {
      /* Private mode / storage blocked: the run stays in memory. */
    }
  }

  function storageKey() {
    const config = GAME_CONFIGS[state.gameId] || GAME_CONFIGS.emerald;
    return config.storageKey;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(storageKey());
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        if (saved.encounters && typeof saved.encounters === "object") {
          state.encounters = saved.encounters;
        }
        if (saved.items && typeof saved.items === "object") {
          state.items = saved.items;
        }
        if (Array.isArray(saved.party)) {
          state.party = saved.party.filter((slug) => typeof slug === "string");
        }
        if (typeof saved.dupesClause === "boolean") {
          state.dupesClause = saved.dupesClause;
        }
      }
    } catch (_) {
      /* Ignore corrupt or unavailable storage. */
    }
  }

  function sanitizeState() {
    for (const routeId of Object.keys(state.encounters)) {
      const route = state.routeById[routeId];
      if (!route || !route.encounters.some((entry) => entry.slug === state.encounters[routeId])) {
        delete state.encounters[routeId];
      }
    }
    for (const routeId of Object.keys(state.items)) {
      const route = state.routeById[routeId];
      if (!route) {
        delete state.items[routeId];
        continue;
      }
      const allowed = new Set(
        [...route.items.key, ...route.items.hidden, ...route.items.other].map(itemKey),
      );
      for (const key of Object.keys(state.items[routeId])) {
        if (!allowed.has(key)) delete state.items[routeId][key];
      }
      if (!Object.keys(state.items[routeId]).length) delete state.items[routeId];
    }
    const caught = new Set(Object.values(state.encounters));
    const seen = new Set();
    state.party = (Array.isArray(state.party) ? state.party : []).filter((slug) => {
      if (typeof slug !== "string" || !caught.has(slug) || seen.has(slug)) return false;
      seen.add(slug);
      return true;
    }).slice(0, 6);
  }

  function chapterOf(route) {
    return state.chapters.find((chapter) => chapter.id === route.chapter) || null;
  }

  function capById(id) {
    return state.caps.find((cap) => cap.id === id) || null;
  }

  function currentChapterInfo() {
    const catchable = state.routes.filter((route) => route.encounterCount > 0);
    const main = catchable.filter((route) => !route.optional);
    const firstMain = main.find((route) => !state.encounters[route.id]);
    if (firstMain) {
      return { phase: "main", route: firstMain, chapter: chapterOf(firstMain) };
    }
    const remaining = catchable.filter((route) => !state.encounters[route.id]);
    if (!remaining.length) {
      return { phase: "complete", route: null, chapter: state.chapters[state.chapters.length - 1] };
    }
    return {
      phase: "optional",
      route: remaining[0],
      chapter: state.chapters[state.chapters.length - 1],
    };
  }

  function chapterCap(chapter) {
    if (!chapter || !chapter.caps || !chapter.caps.length) return null;
    return chapter.caps.reduce((best, cap) => (
      !best || cap.levelCap > best.levelCap ? cap : best
    ), null);
  }

  function findOtherRouteForSpecies(slug, currentRouteId) {
    const family = new Set(speciesFamily(slug));
    for (const [routeId, selectedSlug] of Object.entries(state.encounters)) {
      if (routeId === currentRouteId) continue;
      if (family.has(selectedSlug)) {
        return { route: state.routeById[routeId] || null, slug: selectedSlug };
      }
    }
    return null;
  }

  function checkedItemCount(route) {
    const map = state.items[route.id] || {};
    let checked = 0;
    let total = 0;
    for (const group of ["key", "hidden", "other"]) {
      for (const item of route.items[group]) {
        total += 1;
        if (map[itemKey(item)]) checked += 1;
      }
    }
    return { checked, total };
  }

  function itemBadges(route) {
    const map = state.items[route.id] || {};
    const keyTotal = route.items.key.length;
    const hiddenTotal = route.items.hidden.length;
    const keyChecked = route.items.key.filter((item) => map[itemKey(item)]).length;
    const hiddenChecked = route.items.hidden.filter((item) => map[itemKey(item)]).length;
    const otherTotal = route.items.other.length;

    if (!keyTotal && !hiddenTotal) {
      if (otherTotal) {
        return `<span class="item-badge empty">${otherTotal} other item${otherTotal === 1 ? "" : "s"}</span>`;
      }
      return '<span class="item-badge empty">No pickups</span>';
    }

    let html = "";
    if (keyTotal) {
      html += `<span class="item-badge key" title="Key items">${icon("star")}${keyChecked}/${keyTotal}</span>`;
    }
    if (hiddenTotal) {
      html += `<span class="item-badge hidden" title="Hidden items">${icon("eyeOff")}${hiddenChecked}/${hiddenTotal}</span>`;
    }
    return html;
  }

  function refreshCardItemBadges(routeId) {
    const route = state.routeById[routeId];
    const target = document.querySelector(`.route-card[data-route-id="${routeId}"] .item-badges`);
    if (route && target) target.innerHTML = itemBadges(route);
  }

  function renderSummary() {
    const catchable = state.routes.filter((route) => route.encounterCount > 0);
    const total = catchable.length;
    const caught = catchable.filter((route) => state.encounters[route.id]).length;
    const pct = total ? Math.round((caught / total) * 100) : 0;
    const info = currentChapterInfo();
    const cap = chapterCap(info.chapter);

    $("#caughtCount").textContent = String(caught);
    $("#totalCount").textContent = String(total);
    $("#ringPct").textContent = `${pct}%`;
    $("#summaryRing").style.setProperty("--pct", pct);
    $("#progressBar").style.width = `${pct}%`;

    let sub = "Choose your starter to begin the run.";
    if (caught === total && total > 0) {
      sub = "Every catchable route is logged. Post-game caps are in the caps sheet.";
    } else if (info.phase === "optional") {
      sub = `Main story complete · ${total - caught} optional route${total - caught === 1 ? "" : "s"} left.`;
    } else if (info.phase === "main" && info.route) {
      sub = `Next up: ${info.route.name} · ${total - caught} left.`;
    }
    $("#summarySub").textContent = sub;

    const capLabel = $("#nextCapLabel");
    if (cap) {
      capLabel.textContent = `Lv ${cap.levelCap}`;
      capLabel.title = `${cap.name} · ${cap.tierLabel}`;
    } else {
      capLabel.textContent = "—";
      capLabel.title = "";
    }

    const dupes = $("#dupesToggle");
    if (dupes.checked !== state.dupesClause) dupes.checked = state.dupesClause;
  }

  function capPill(cap) {
    return `<span class="cap-pill" data-tier="${escapeHtml(cap.tier)}" title="${escapeHtml(cap.tierLabel)}">${escapeHtml(cap.name)} <b>Lv ${cap.levelCap}</b></span>`;
  }

  function routeCard(route) {
    const selectedSlug = state.encounters[route.id];
    const selected = selectedSlug
      ? route.encounters.find((encounter) => encounter.slug === selectedSlug)
      : null;
    const tags = [];
    if (route.optional) tags.push('<span class="route-tag optional">Optional</span>');

    let slot;
    if (selected) {
      slot = `<span class="encounter-slot">
        <img class="sprite" src="${escapeHtml(selected.sprite)}" alt="" width="34" height="34" loading="lazy">
        <span class="encounter-slot-copy">
          <span class="encounter-slot-name">${escapeHtml(selected.name)}</span>
          <span class="encounter-slot-meta">${escapeHtml(selected.methodLabels.join(" · "))} · ${escapeHtml(levelRange(selected))}</span>
        </span>
      </span>`;
    } else if (route.encounterCount === 0) {
      slot = '<span class="encounter-slot"><span class="empty-encounter">No wild encounters</span></span>';
    } else {
      slot = `<span class="encounter-slot"><span class="empty-encounter">${icon("plus")} Choose encounter</span></span>`;
    }

    return `<button type="button" class="route-card${selected ? " is-caught" : ""}" data-route-id="${escapeHtml(route.id)}" aria-label="Open ${escapeHtml(route.name)}">
      <span class="route-main">
        <span class="route-line"><span class="route-name">${escapeHtml(route.name)}</span>${tags.join("")}</span>
        ${route.note ? `<span class="route-note">${escapeHtml(route.note)}</span>` : ""}
        ${slot}
      </span>
      <span class="route-side">
        <span class="item-badges">${itemBadges(route)}</span>
        <span class="card-chevron" aria-hidden="true">›</span>
      </span>
    </button>`;
  }

  function renderFeed() {
    const feed = $("#routeFeed");
    feed.innerHTML = state.chapters.map((chapter) => {
      const routes = chapter.routeIds.map((id) => state.routeById[id]).filter(Boolean);
      const catchable = routes.filter((route) => route.encounterCount > 0);
      const caught = catchable.filter((route) => state.encounters[route.id]).length;
      const progress = catchable.length ? `${caught}/${catchable.length}` : "—";
      return `<section class="chapter-section" id="chapter-${escapeHtml(chapter.id)}" data-chapter="${escapeHtml(chapter.id)}">
        <header class="chapter-head">
          <div class="chapter-head-top">
            <div>
              <p class="eyebrow">${escapeHtml(chapter.kicker)}</p>
              <h2 class="chapter-title">${escapeHtml(chapter.title)}</h2>
              <p class="chapter-blurb">${escapeHtml(chapter.blurb)}</p>
            </div>
            <span class="chapter-progress">${progress}</span>
          </div>
          ${chapter.caps.length ? `<div class="chapter-caps">${chapter.caps.map(capPill).join("")}</div>` : ""}
        </header>
        <div class="route-list">${routes.map(routeCard).join("")}</div>
      </section>`;
    }).join("");
    updateActiveChapter();
  }

  function renderChapterNav() {
    const nav = $("#chapterNav");
    nav.innerHTML = state.chapters.map((chapter, index) => (
      `<button type="button" class="chapter-chip" data-chapter="${escapeHtml(chapter.id)}">${String(index + 1).padStart(2, "0")} ${escapeHtml(chapter.navLabel || chapter.title)}</button>`
    )).join("");
  }

  function updateActiveChapter() {
    const sections = $$(".chapter-section");
    if (!sections.length) return;
    const threshold = 68 + 52 + 160;
    let activeId = sections[0].dataset.chapter;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= threshold) activeId = section.dataset.chapter;
    }
    const chips = $$(".chapter-chip");
    for (const chip of chips) {
      const isActive = chip.dataset.chapter === activeId;
      chip.classList.toggle("is-active", isActive);
      if (isActive) chip.setAttribute("aria-current", "true");
      else chip.removeAttribute("aria-current");
    }
  }

  function renderSelectedSummary(route) {
    const target = $("#selectedSummary");
    if (route.encounterCount === 0) {
      target.innerHTML = `<div class="empty-selection">${icon("info")} No wild encounters here. The items below are still trackable.</div>`;
      return;
    }
    const slug = state.encounters[route.id];
    const selected = slug ? route.encounters.find((encounter) => encounter.slug === slug) : null;
    if (!selected) {
      const hint = state.dupesClause
        ? "Choose one encounter below. Duplicates and evolutions are greyed out."
        : "Choose one encounter below.";
      target.innerHTML = `<div class="empty-selection">${icon("plus")} ${escapeHtml(hint)}</div>`;
      return;
    }
    target.innerHTML = `<div class="selected-card">
      <img class="sprite" src="${escapeHtml(selected.sprite)}" alt="" width="46" height="46">
      <span class="selected-copy">
        <span class="selected-kicker">Caught here</span>
        <span class="selected-name-line">
          <span class="selected-name">${escapeHtml(selected.name)}</span>
          <span class="type-pills">${typePills(selected.types)}</span>
        </span>
        <span class="selected-meta">${escapeHtml(selected.methodLabels.join(" · "))} · ${escapeHtml(levelRange(selected))}</span>
      </span>
      <span class="selected-actions">
        <button class="text-btn danger" type="button" data-action="clear" data-route="${escapeHtml(route.id)}">Clear</button>
      </span>
    </div>${renderLearnset(selected.slug)}`;
  }

  function renderFilterChips(route) {
    const categories = Array.from(new Set(route.encounters.flatMap((encounter) => encounter.categories)))
      .sort((a, b) => CATEGORY_ORDER.indexOf(a) - CATEGORY_ORDER.indexOf(b));
    const chips = [{ id: "all", label: "All" }].concat(categories.map((category) => ({
      id: category,
      label: CATEGORY_CHIP_LABELS[category] || titleCase(category),
    })));
    $("#filterChips").innerHTML = chips.map((chip) => (
      `<button type="button" class="filter-chip${encFilter === chip.id ? " is-active" : ""}" data-filter="${escapeHtml(chip.id)}">${escapeHtml(chip.label)}</button>`
    )).join("");
  }

  function filteredEncounters(route) {
    const term = encSearch.trim().toLowerCase();
    return route.encounters.filter((encounter) => {
      if (term && !encounter.name.toLowerCase().includes(term) && !encounter.slug.includes(term)) {
        return false;
      }
      if (encFilter !== "all" && !encounter.categories.includes(encFilter)) return false;
      return true;
    });
  }

  function encounterRow(route, encounter) {
    const selected = state.encounters[route.id] === encounter.slug;
    const otherMatch = findOtherRouteForSpecies(encounter.slug, route.id);
    const otherRoute = otherMatch ? otherMatch.route : null;
    const isDupe = Boolean(otherRoute);
    const isEvolutionDupe = isDupe && otherMatch.slug !== encounter.slug;
    const disabled = isDupe && state.dupesClause && !selected;
    const dupeLabel = !isDupe
      ? ""
      : (isEvolutionDupe ? `Evo line: ${otherRoute.name}` : `Caught: ${otherRoute.name}`);
    const dupeTitle = !isDupe
      ? ""
      : (isEvolutionDupe
        ? `Evolution line already caught on ${otherRoute.name}`
        : `Already caught on ${otherRoute.name}`);
    return `<button type="button" class="encounter-row${selected ? " is-selected" : ""}${isDupe ? " is-dupe" : ""}" data-action="select" data-route="${escapeHtml(route.id)}" data-slug="${escapeHtml(encounter.slug)}" aria-pressed="${selected}" ${disabled ? "disabled" : ""}>
      <img class="sprite" src="${escapeHtml(encounter.sprite)}" alt="" width="40" height="40" loading="lazy">
      <span class="encounter-copy">
        <span class="encounter-name-line">
          <span class="encounter-name">${escapeHtml(encounter.name)}</span>
          ${isDupe ? `<span class="dupe-tag" title="${escapeHtml(dupeTitle)}">${escapeHtml(dupeLabel)}</span>` : ""}
        </span>
        <span class="type-pills">${typePills(encounter.types)}</span>
        <span class="encounter-meta">${escapeHtml(encounter.methodLabels.join(" · "))} · ${escapeHtml(levelRange(encounter))} · ${encounter.chance}%</span>
      </span>
      <span class="row-action" aria-hidden="true">${selected ? icon("check") : icon("plus")}</span>
    </button>`;
  }

  function renderEncounterGroups(route) {
    const target = $("#encounterGroups");
    if (route.encounterCount === 0) {
      target.innerHTML = "";
      return;
    }
    const results = filteredEncounters(route);
    if (!results.length) {
      target.innerHTML = '<div class="encounter-empty">No encounters match your search.</div>';
      return;
    }

    let groups;
    if (encFilter !== "all") {
      groups = [{
        category: encFilter,
        label: CATEGORY_LABELS[encFilter] || titleCase(encFilter),
        encounters: results,
      }];
    } else {
      groups = CATEGORY_ORDER
        .map((category) => ({
          category,
          label: CATEGORY_LABELS[category] || titleCase(category),
          encounters: results.filter((encounter) => encounter.category === category),
        }))
        .filter((group) => group.encounters.length);
    }

    target.innerHTML = groups.map((group) => `<div class="encounter-group">
      <h4>${escapeHtml(group.label)} <span>${group.encounters.length}</span></h4>
      <div class="encounter-list">${group.encounters.map((encounter) => encounterRow(route, encounter)).join("")}</div>
    </div>`).join("");
  }

  function itemRow(route, item) {
    const key = itemKey(item);
    const checked = Boolean((state.items[route.id] || {})[key]);
    let note = (item.locations && item.locations[0]) || (item.hidden ? "Hidden item" : "");
    if (item.count > 1) note = note ? `${note} · ${item.count} spots` : `${item.count} spots`;
    return `<button type="button" class="item-row${checked ? " is-checked" : ""}" data-action="toggle-item" data-route="${escapeHtml(route.id)}" data-item-key="${escapeHtml(key)}" aria-pressed="${checked}">
      <span class="item-check" aria-hidden="true">${icon("check")}</span>
      <span class="item-copy">
        <span class="item-name-line">
          <span class="item-name">${escapeHtml(item.name)}</span>
          ${item.qty > 1 ? `<span class="item-qty">×${item.qty}</span>` : ""}
          ${item.hidden ? '<span class="item-hidden-tag">Hidden</span>' : ""}
        </span>
        ${note ? `<span class="item-note">${escapeHtml(note)}</span>` : ""}
      </span>
    </button>`;
  }

  function renderItems(route) {
    const groups = route.items;
    const target = $("#itemGroups");
    const total = groups.key.length + groups.hidden.length + groups.other.length;
    const count = checkedItemCount(route);
    $("#itemsCount").textContent = total ? `${count.checked}/${count.total} found` : "";

    if (!total) {
      target.innerHTML = '<div class="items-empty">No key or hidden items on this route.</div>';
      return;
    }

    let html = "";
    if (groups.key.length) {
      html += `<div class="item-group">
        <div class="item-group-title key">${icon("star")} Key items</div>
        <div class="item-list">${groups.key.map((item) => itemRow(route, item)).join("")}</div>
      </div>`;
    }
    if (groups.hidden.length) {
      html += `<div class="item-group">
        <div class="item-group-title hidden">${icon("eyeOff")} Hidden items</div>
        <div class="item-list">${groups.hidden.map((item) => itemRow(route, item)).join("")}</div>
      </div>`;
    }
    if (groups.other.length) {
      html += `<details class="other-items">
        <summary>Other items (${groups.other.length})</summary>
        <div class="item-list">${groups.other.map((item) => itemRow(route, item)).join("")}</div>
      </details>`;
    }
    target.innerHTML = html;
  }

  function updateItemsCount(route) {
    const count = checkedItemCount(route);
    $("#itemsCount").textContent = count.total ? `${count.checked}/${count.total} found` : "";
  }

  function openRoute(routeId) {
    const route = state.routeById[routeId];
    if (!route) return;
    currentRoute = route;
    encFilter = "all";
    encSearch = "";

    const chapter = chapterOf(route);
    $("#sheetKicker").textContent = chapter ? chapter.title : "Route";
    $("#sheetTitle").textContent = route.name;
    const pieces = [];
    if (route.area && route.area !== route.name) pieces.push(route.area);
    pieces.push(`${route.encounterCount} encounter${route.encounterCount === 1 ? "" : "s"}`);
    const itemTotal = route.itemCounts.key + route.itemCounts.hidden;
    if (itemTotal) pieces.push(`${itemTotal} key & hidden item${itemTotal === 1 ? "" : "s"}`);
    if (route.note) pieces.unshift(route.note);
    $("#sheetMeta").textContent = pieces.join(" · ");

    renderSelectedSummary(route);
    const tools = $("#encounterTools");
    tools.hidden = route.encounterCount === 0;
    const search = $("#encSearch");
    search.value = "";
    if (route.encounterCount > 0) {
      renderFilterChips(route);
      renderEncounterGroups(route);
    } else {
      $("#filterChips").innerHTML = "";
      $("#encounterGroups").innerHTML = "";
    }
    renderItems(route);
    $("#sheetBody").scrollTop = 0;
    showSheet($("#routeSheet"), $("#backdrop"), $("#sheetClose"));
  }

  function rerenderOpenRoute() {
    if (!currentRoute || !openSheet || openSheet !== $("#routeSheet")) return;
    renderSelectedSummary(currentRoute);
    const tools = $("#encounterTools");
    tools.hidden = currentRoute.encounterCount === 0;
    if (currentRoute.encounterCount > 0) {
      renderFilterChips(currentRoute);
      renderEncounterGroups(currentRoute);
    }
    renderItems(currentRoute);
  }

  function selectEncounter(routeId, slug) {
    const route = state.routeById[routeId];
    if (!route) return;
    const encounter = route.encounters.find((entry) => entry.slug === slug);
    if (!encounter) return;
    const otherMatch = findOtherRouteForSpecies(slug, routeId);
    if (otherMatch && otherMatch.route && state.dupesClause) {
      const otherName = state.data && state.data.species && state.data.species[otherMatch.slug]
        ? state.data.species[otherMatch.slug].name
        : otherMatch.slug;
      const reason = otherMatch.slug !== slug
        ? `${encounter.name} shares an evolution line with ${otherName} (caught on ${otherMatch.route.name}).`
        : `${encounter.name} is already caught on ${otherMatch.route.name}.`;
      showToast(reason);
      return;
    }
    state.encounters[routeId] = slug;
    saveState();
    renderFeed();
    renderSummary();
    closeSheet();
    const focusCard = document.querySelector(`.route-card[data-route-id="${routeId}"]`);
    if (focusCard) setTimeout(() => focusCard.focus({ preventScroll: true }), 340);
    showToast(`${route.name} → ${encounter.name}`);
  }

  function clearEncounter(routeId) {
    const route = state.routeById[routeId];
    if (!route || !state.encounters[routeId]) return;
    delete state.encounters[routeId];
    saveState();
    renderFeed();
    renderSummary();
    rerenderOpenRoute();
    showToast(`${route.name} cleared.`);
  }

  function toggleItem(routeId, key, row) {
    const route = state.routeById[routeId];
    if (!route) return;
    let map = state.items[routeId];
    if (!map) map = state.items[routeId] = {};
    const nextChecked = !map[key];
    if (nextChecked) map[key] = true;
    else delete map[key];
    if (!Object.keys(map).length) delete state.items[routeId];
    saveState();

    if (row) {
      row.classList.toggle("is-checked", nextChecked);
      row.setAttribute("aria-pressed", String(nextChecked));
    }
    updateItemsCount(route);
    refreshCardItemBadges(routeId);
  }

  function renderCapsFilters() {
    $("#capFilters").innerHTML = CAP_FILTERS.map((filter) => (
      `<button type="button" class="filter-chip${capFilter === filter.id ? " is-active" : ""}" data-cap-filter="${filter.id}">${filter.label}</button>`
    )).join("");
  }

  function renderCapsList() {
    const filter = CAP_FILTERS.find((entry) => entry.id === capFilter);
    const caps = filter && filter.tiers
      ? state.caps.filter((cap) => filter.tiers.includes(cap.tier))
      : state.caps;
    const target = $("#capsList");
    if (!caps.length) {
      target.innerHTML = '<div class="encounter-empty">No checkpoints in this filter.</div>';
      return;
    }
    target.innerHTML = caps.map((cap) => {
      const ace = cap.team.reduce((best, member) => (!best || member.level > best.level ? member : best), null);
      const meta = [];
      if (cap.specialty) meta.push(titleCase(cap.specialty));
      if (ace) meta.push(`Ace ${ace.name} Lv ${ace.level}`);
      const team = cap.team.length
        ? cap.team.map((member) => `<span class="team-chip">${escapeHtml(member.name)} <b>${member.level}</b></span>`).join("")
        : '<span class="team-chip">No team data</span>';
      return `<details class="cap-row">
        <summary>
          <span class="cap-order">${String(cap.order).padStart(2, "0")}</span>
          <span class="cap-boss">
            <span class="cap-boss-name">${escapeHtml(cap.name)} <span class="cap-tier ${escapeHtml(cap.tier)}">${escapeHtml(cap.tierLabel)}</span></span>
            <span class="cap-boss-meta">${escapeHtml(meta.join(" · "))}</span>
          </span>
          <span class="cap-level">Lv ${cap.levelCap}</span>
        </summary>
        <div class="cap-team">${team}</div>
      </details>`;
    }).join("");
  }

  function renderCaps() {
    renderCapsFilters();
    renderCapsList();
  }

  function renderNatures() {
    $("#naturesList").innerHTML = NATURE_STAT_ORDER.map((stat) => {
      const natures = NATURES.filter((nature) => nature.up === stat);
      return `<section class="nature-group">
        <header class="nature-group-head">
          <span class="nature-stat">${escapeHtml(STAT_LABELS[stat])}</span>
          <span class="nature-count">${natures.length} natures</span>
        </header>
        <div class="nature-grid">
          ${natures.map((nature) => `<div class="nature-row">
            <span class="nature-name">${escapeHtml(nature.name)}</span>
            <span class="nature-effect">
              <span class="nature-plus">+${escapeHtml(STAT_LABELS[nature.up])}</span>
              <span class="nature-minus">−${escapeHtml(STAT_LABELS[nature.down])}</span>
            </span>
          </div>`).join("")}
        </div>
      </section>`;
    }).join("");
    $("#neutralNatures").innerHTML = `<div class="neutral-natures-head">Neutral natures · no stat changes</div>
      <div class="neutral-list">${NEUTRAL_NATURES.map((name) => `<span class="neutral-chip">${escapeHtml(name)}</span>`).join("")}</div>`;
  }

  function backdropForSheet(sheet) {
    if (sheet === $("#routeSheet")) return $("#backdrop");
    if (sheet === $("#capsSheet")) return $("#capsBackdrop");
    if (sheet === $("#naturesSheet")) return $("#naturesBackdrop");
    if (sheet === $("#teamSheet")) return $("#teamBackdrop");
    return $("#backdrop");
  }

  function showSheet(sheet, backdrop, focusTarget) {
    const toast = $("#toast");
    if (toast) toast.classList.remove("is-visible");
    if (openSheet) closeSheet(true);
    openSheet = sheet;
    lastFocused = document.activeElement;
    sheet.hidden = false;
    backdrop.hidden = false;
    document.body.classList.add("sheet-open");
    requestAnimationFrame(() => {
      sheet.classList.add("is-open");
      backdrop.classList.add("is-open");
    });
    if (focusTarget) setTimeout(() => focusTarget.focus({ preventScroll: true }), 60);
  }

  function closeSheet(instant = false) {
    if (!openSheet) return;
    const sheet = openSheet;
    const backdrop = backdropForSheet(sheet);
    sheet.classList.remove("is-open");
    backdrop.classList.remove("is-open");
    document.body.classList.remove("sheet-open");
    openSheet = null;
    currentRoute = null;
    const finish = () => {
      if (!sheet.classList.contains("is-open")) sheet.hidden = true;
      backdrop.hidden = true;
    };
    if (instant) finish();
    else setTimeout(finish, 320);
    if (lastFocused && typeof lastFocused.focus === "function") {
      setTimeout(() => lastFocused.focus({ preventScroll: true }), instant ? 0 : 330);
    }
  }

  function openCaps() {
    renderCaps();
    showSheet($("#capsSheet"), $("#capsBackdrop"), $("#capsClose"));
  }

  function openNatures() {
    renderNatures();
    showSheet($("#naturesSheet"), $("#naturesBackdrop"), $("#naturesClose"));
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2300);
  }

  function armReset() {
    const button = $("#resetBtn");
    if (button.dataset.armed === "true") {
      clearTimeout(resetTimer);
      state.encounters = {};
      state.items = {};
      state.dupesClause = true;
      saveState();
      renderFeed();
      renderSummary();
      $("#dupesToggle").checked = true;
      button.dataset.armed = "false";
      button.classList.remove("is-arming");
      button.setAttribute("aria-label", "Reset run");
      if (openSheet) closeSheet(true);
      showToast("Run reset. Fresh save.");
      return;
    }
    button.dataset.armed = "true";
    button.classList.add("is-arming");
    button.setAttribute("aria-label", "Tap again to reset the run");
    showToast("Tap the bin again to reset the whole run.");
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      button.dataset.armed = "false";
      button.classList.remove("is-arming");
      button.setAttribute("aria-label", "Reset run");
    }, 3200);
  }

  function teamGameId() {
    const gameId = state.teamSourceGame || state.gameId;
    return GAME_CONFIGS[gameId] ? gameId : state.gameId;
  }

  async function ensureDataset(gameId) {
    if (datasetCache[gameId]) return datasetCache[gameId];
    const response = await fetch(GAME_CONFIGS[gameId].data, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    datasetCache[gameId] = data;
    return data;
  }

  function runStateFor(gameId) {
    if (gameId === state.gameId) {
      return { encounters: state.encounters, party: state.party };
    }
    try {
      const raw = localStorage.getItem(GAME_CONFIGS[gameId].storageKey);
      const saved = raw ? JSON.parse(raw) : null;
      if (!saved || typeof saved !== "object") return { encounters: {}, party: [] };
      return {
        encounters: saved.encounters && typeof saved.encounters === "object" ? saved.encounters : {},
        party: Array.isArray(saved.party) ? saved.party.filter((slug) => typeof slug === "string") : [],
      };
    } catch (_) {
      return { encounters: {}, party: [] };
    }
  }

  function writePartyFor(gameId, party) {
    const unique = [];
    for (const slug of party) {
      if (typeof slug === "string" && !unique.includes(slug)) unique.push(slug);
    }
    const clean = unique.slice(0, 6);
    if (gameId === state.gameId) {
      state.party = clean;
      saveState();
      return;
    }
    try {
      const key = GAME_CONFIGS[gameId].storageKey;
      let saved = {};
      try {
        const raw = localStorage.getItem(key);
        saved = raw ? JSON.parse(raw) : {};
      } catch (_) {
        saved = {};
      }
      if (!saved || typeof saved !== "object") saved = {};
      saved.v = 1;
      saved.party = clean;
      localStorage.setItem(key, JSON.stringify(saved));
    } catch (_) {
      /* Storage unavailable: team stays in memory for this view. */
    }
  }

  function caughtFor(data, run) {
    const list = [];
    for (const route of data.routes) {
      const slug = run.encounters[route.id];
      if (!slug) continue;
      const encounter = route.encounters.find((entry) => entry.slug === slug);
      const species = data.species[slug];
      if (!encounter || !species) continue;
      list.push({ slug, species, route, encounter });
    }
    return list;
  }

  function validParty(run, caught) {
    const caughtSet = new Set(caught.map((item) => item.slug));
    const party = [];
    for (const slug of run.party) {
      if (caughtSet.has(slug) && !party.includes(slug)) party.push(slug);
    }
    return party.slice(0, 6);
  }

  function setView(view) {
    const next = view === "team" ? "team" : "tracker";
    state.view = next;
    $("#trackerView").hidden = next === "team";
    $("#teamView").hidden = next !== "team";
    $$(".view-tab").forEach((tab) => {
      const active = tab.dataset.view === next;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    if (next === "team") {
      state.teamSourceGame = state.teamSourceGame || state.gameId;
      renderTeamBuilder();
    } else {
      updateActiveChapter();
    }
  }

  function setTeamSource(gameId) {
    if (!GAME_CONFIGS[gameId]) return;
    state.teamSourceGame = gameId;
    state.teamBox = 0;
    renderTeamBuilder();
  }

  async function renderTeamBuilder() {
    const token = ++teamRenderToken;
    const gameId = teamGameId();
    $$(".game-tab[data-team-game]").forEach((tab) => {
      const active = tab.dataset.teamGame === gameId;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-pressed", String(active));
    });

    let data;
    try {
      data = await ensureDataset(gameId);
    } catch (error) {
      console.error(error);
      if (token !== teamRenderToken) return;
      $("#teamCount").textContent = "Could not load";
      return;
    }
    if (token !== teamRenderToken) return;

    const run = runStateFor(gameId);
    const caught = caughtFor(data, run);
    const party = validParty(run, caught);
    const caughtSet = new Set(caught.map((item) => item.slug));
    const config = GAME_CONFIGS[gameId];
    const gameName = config.title.replace(" Nuzlocke", "");

    const boxCount = Math.max(1, Math.ceil(caught.length / 30));
    if (state.teamBox >= boxCount) state.teamBox = boxCount - 1;
    if (state.teamBox < 0) state.teamBox = 0;

    $("#teamCount").textContent = `${caught.length} caught`;
    $("#teamEmpty").hidden = caught.length !== 0;
    $("#teamPC").hidden = caught.length === 0;
    if (!caught.length) {
      $("#teamEmpty").innerHTML = `${icon("info")} No Pokémon caught yet in ${escapeHtml(gameName)}. Pick encounters in the Tracker tab and your catches will appear here.`;
      return;
    }

    const boxStart = state.teamBox * 30;
    const slots = [];
    for (let i = 0; i < 30; i += 1) {
      const item = caught[boxStart + i];
      if (!item) {
        slots.push('<div class="pc-slot is-empty" aria-hidden="true"></div>');
        continue;
      }
      const inParty = party.includes(item.slug);
      slots.push(`<button type="button" class="pc-slot is-filled${inParty ? " is-in-party" : ""}" data-slug="${escapeHtml(item.slug)}" aria-label="${escapeHtml(item.species.name)}">
        <span class="pc-slot-no">${String(boxStart + i + 1).padStart(2, "0")}</span>
        <img class="pc-sprite" src="assets/sprites/${item.species.id}.png" alt="" width="56" height="56" loading="lazy">
        <span class="pc-slot-name">${escapeHtml(item.species.name)}</span>
        ${inParty ? `<span class="pc-party-dot" aria-hidden="true">${icon("check")}</span>` : ""}
      </button>`);
    }
    $("#pcGrid").innerHTML = slots.join("");
    $("#pcBoxTitle").textContent = `Box ${state.teamBox + 1}`;
    $("#pcPage").textContent = `Box ${state.teamBox + 1} / ${boxCount}`;
    $("#pcPrev").disabled = state.teamBox === 0;
    $("#pcNext").disabled = state.teamBox >= boxCount - 1;

    const partySlots = [];
    for (let i = 0; i < 6; i += 1) {
      const item = caught.find((entry) => entry.slug === party[i]);
      if (!item) {
        partySlots.push(`<div class="party-slot is-empty"><span class="party-slot-no">${i + 1}</span></div>`);
        continue;
      }
      partySlots.push(`<button type="button" class="party-slot is-filled" data-slug="${escapeHtml(item.slug)}" aria-label="${escapeHtml(item.species.name)}">
        <img class="party-sprite" src="assets/sprites/${item.species.id}.png" alt="" width="54" height="54" loading="lazy">
        <span class="party-slot-name">${escapeHtml(item.species.name)}</span>
      </button>`);
    }
    $("#partyGrid").innerHTML = partySlots.join("");
    $("#partyCount").textContent = `${party.filter((slug) => caughtSet.has(slug)).length}/6`;
  }

  function moveTeamBox(delta) {
    const gameId = teamGameId();
    const data = datasetCache[gameId];
    if (!data) return;
    const caught = caughtFor(data, runStateFor(gameId));
    const boxCount = Math.max(1, Math.ceil(caught.length / 30));
    const next = Math.min(boxCount - 1, Math.max(0, state.teamBox + delta));
    if (next === state.teamBox) return;
    state.teamBox = next;
    renderTeamBuilder();
  }

  function statRows(species) {
    const stats = species.stats || {};
    const rows = [
      ["hp", "HP"],
      ["atk", "Attack"],
      ["def", "Defense"],
      ["spa", "Sp. Atk"],
      ["spd", "Sp. Def"],
      ["spe", "Speed"],
    ];
    const total = rows.reduce((sum, [key]) => sum + (stats[key] || 0), 0);
    return `<div class="base-stats">
      ${rows.map(([key, label]) => {
        const value = stats[key] || 0;
        const pct = Math.max(3, Math.min(100, Math.round((value / 180) * 100)));
        return `<div class="stat-row">
          <span class="stat-label">${escapeHtml(label)}</span>
          <span class="stat-bar" aria-hidden="true"><span class="stat-fill" style="width:${pct}%"></span></span>
          <span class="stat-value">${value}</span>
        </div>`;
      }).join("")}
      <div class="stat-total"><span>Base stat total</span><strong>${total}</strong></div>
    </div>`;
  }

  function openTeamDetail(slug, caughtSlug = slug, gameId = teamGameId()) {
    teamDetailGame = gameId;
    teamDetailSlug = slug;
    teamDetailCaughtSlug = caughtSlug;
    renderTeamDetail();
    showSheet($("#teamSheet"), $("#teamBackdrop"), $("#teamClose"));
  }

  function renderTeamDetail() {
    const gameId = teamDetailGame || teamGameId();
    const data = datasetCache[gameId];
    if (!data) return;
    const species = data.species[teamDetailSlug];
    const caughtSpecies = data.species[teamDetailCaughtSlug] || species;
    if (!species || !caughtSpecies) return;
    const run = runStateFor(gameId);
    const caught = caughtFor(data, run);
    const caughtEntry = caught.find((item) => item.slug === teamDetailCaughtSlug);
    const party = validParty(run, caught);
    const inParty = party.includes(teamDetailCaughtSlug);
    const full = party.length >= 6 && !inParty;
    const actionLabel = full
      ? "Team full"
      : inParty
        ? `Remove ${caughtSpecies.name} from team`
        : `Add ${caughtSpecies.name} to team`;
    const familySlugs = caughtSpecies.family && caughtSpecies.family.length ? caughtSpecies.family : [teamDetailCaughtSlug];
    const family = familySlugs
      .filter((slug) => data.species[slug])
      .map((slug) => ({ slug, ...data.species[slug] }));
    const stageCards = family.map((member) => {
      const cond = evolutionConditionText(member.evolution) || "Base form";
      return `<button type="button" class="team-evo-stage${member.slug === teamDetailSlug ? " is-active" : ""}" data-evo-slug="${escapeHtml(member.slug)}" aria-pressed="${member.slug === teamDetailSlug}">
        <img src="assets/sprites/${member.id}.png" alt="" width="52" height="52" loading="lazy">
        <span class="team-evo-name">${escapeHtml(member.name)}</span>
        <span class="team-evo-cond">${escapeHtml(cond)}</span>
      </button>`;
    }).join("");

    $("#teamSheetKicker").textContent = caughtEntry ? `Caught on ${caughtEntry.route.name}` : "Caught team";
    $("#teamSheetTitle").textContent = species.name;
    $("#teamSheetMeta").textContent = `${data.game.name}${caughtEntry ? ` · ${caughtEntry.route.name}` : ""}`;
    $("#teamSheetBody").innerHTML = `<div class="team-detail">
      <div class="team-detail-top">
        <div class="team-sprite-frame">
          <img class="team-detail-sprite" src="assets/sprites/${species.id}.png" alt="${escapeHtml(species.name)}" width="120" height="120">
        </div>
        <div class="team-detail-panel">
          <div class="team-detail-row">
            <span class="type-pills">${typePills(species.types)}</span>
            <button type="button" class="team-add-btn${inParty ? " is-added" : ""}" data-team-action="toggle" data-slug="${escapeHtml(teamDetailCaughtSlug)}" ${full ? "disabled" : ""}>${escapeHtml(actionLabel)}</button>
          </div>
          ${statRows(species)}
        </div>
      </div>
      <section class="team-block">
        <p class="eyebrow">Evolution line</p>
        <div class="team-evo-grid">${stageCards}</div>
      </section>
      <section class="team-block">
        <p class="eyebrow">Moves · level-up</p>
        ${renderLearnset(teamDetailSlug, { open: true, singleStage: true, data })}
      </section>
    </div>`;
  }

  function toggleCaughtParty(caughtSlug) {
    const gameId = teamDetailGame || teamGameId();
    const data = datasetCache[gameId];
    if (!data) return;
    const run = runStateFor(gameId);
    const caught = caughtFor(data, run);
    const caughtSet = new Set(caught.map((item) => item.slug));
    if (!caughtSet.has(caughtSlug)) return;
    let party = validParty(run, caught);
    if (party.includes(caughtSlug)) party = party.filter((slug) => slug !== caughtSlug);
    else if (party.length < 6) party.push(caughtSlug);
    writePartyFor(gameId, party);
    renderTeamBuilder();
    renderTeamDetail();
  }

  function bindEvents() {
    $("#gameSwitcher").addEventListener("click", (event) => {
      const tab = event.target.closest(".game-tab");
      if (!tab || tab.dataset.game === state.gameId) return;
      switchGame(tab.dataset.game);
    });

    $("#viewTabs").addEventListener("click", (event) => {
      const tab = event.target.closest(".view-tab");
      if (tab) setView(tab.dataset.view);
    });

    $("#teamSourceSwitch").addEventListener("click", (event) => {
      const tab = event.target.closest(".game-tab");
      if (tab) setTeamSource(tab.dataset.teamGame);
    });

    $("#pcPrev").addEventListener("click", () => moveTeamBox(-1));
    $("#pcNext").addEventListener("click", () => moveTeamBox(1));
    $("#pcGrid").addEventListener("click", (event) => {
      const slot = event.target.closest(".pc-slot.is-filled");
      if (slot) openTeamDetail(slot.dataset.slug, slot.dataset.slug, teamGameId());
    });
    $("#partyGrid").addEventListener("click", (event) => {
      const slot = event.target.closest(".party-slot.is-filled");
      if (slot) openTeamDetail(slot.dataset.slug, slot.dataset.slug, teamGameId());
    });
    $("#teamClose").addEventListener("click", () => closeSheet());
    $("#teamBackdrop").addEventListener("click", () => closeSheet());
    $("#teamSheetBody").addEventListener("click", (event) => {
      const action = event.target.closest("[data-team-action='toggle']");
      if (action) {
        toggleCaughtParty(action.dataset.slug);
        return;
      }
      const evo = event.target.closest(".team-evo-stage");
      if (evo) {
        teamDetailSlug = evo.dataset.evoSlug;
        renderTeamDetail();
      }
    });

    $("#routeFeed").addEventListener("click", (event) => {
      const card = event.target.closest(".route-card");
      if (card) openRoute(card.dataset.routeId);
    });

    $("#chapterNav").addEventListener("click", (event) => {
      const chip = event.target.closest(".chapter-chip");
      if (!chip) return;
      const section = document.getElementById(`chapter-${chip.dataset.chapter}`);
      if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
      $$(".chapter-chip").forEach((item) => item.classList.toggle("is-active", item === chip));
    });

    $("#sheetClose").addEventListener("click", () => closeSheet());
    $("#capsClose").addEventListener("click", () => closeSheet());
    $("#naturesClose").addEventListener("click", () => closeSheet());
    $("#backdrop").addEventListener("click", () => closeSheet());
    $("#capsBackdrop").addEventListener("click", () => closeSheet());
    $("#naturesBackdrop").addEventListener("click", () => closeSheet());
    $("#capsBtn").addEventListener("click", openCaps);
    $("#capsShortcut").addEventListener("click", openCaps);
    $("#naturesBtn").addEventListener("click", openNatures);
    $("#resetBtn").addEventListener("click", armReset);

    $("#dupesToggle").addEventListener("change", (event) => {
      state.dupesClause = event.target.checked;
      saveState();
      if (openSheet === $("#routeSheet") && currentRoute) {
        renderSelectedSummary(currentRoute);
        renderEncounterGroups(currentRoute);
      }
      showToast(state.dupesClause ? "Dupes + evolutions on." : "Dupes + evolutions off.");
    });

    $("#encSearch").addEventListener("input", (event) => {
      encSearch = event.target.value;
      if (currentRoute) renderEncounterGroups(currentRoute);
    });

    $("#filterChips").addEventListener("click", (event) => {
      const chip = event.target.closest(".filter-chip");
      if (!chip || !currentRoute) return;
      encFilter = chip.dataset.filter;
      renderFilterChips(currentRoute);
      renderEncounterGroups(currentRoute);
    });

    $("#encounterGroups").addEventListener("click", (event) => {
      const row = event.target.closest(".encounter-row");
      if (!row) return;
      selectEncounter(row.dataset.route, row.dataset.slug);
    });

    $("#selectedSummary").addEventListener("click", (event) => {
      const button = event.target.closest('[data-action="clear"]');
      if (button) clearEncounter(button.dataset.route);
    });

    $("#itemGroups").addEventListener("click", (event) => {
      const row = event.target.closest(".item-row");
      if (!row) return;
      toggleItem(row.dataset.route, row.dataset.itemKey, row);
    });

    $("#capFilters").addEventListener("click", (event) => {
      const chip = event.target.closest(".filter-chip");
      if (!chip) return;
      capFilter = chip.dataset.capFilter;
      renderCapsFilters();
      renderCapsList();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && openSheet) {
        event.preventDefault();
        closeSheet();
        return;
      }
      if (event.key === "Tab" && openSheet) {
        const focusables = $$('a[href], button:not([disabled]), input, summary, [tabindex]:not([tabindex="-1"])', openSheet)
          .filter((element) => element.getClientRects().length > 0);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const activeInside = openSheet.contains(document.activeElement);
        if (event.shiftKey && (!activeInside || document.activeElement === first)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (!activeInside || document.activeElement === last)) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    window.addEventListener("scroll", () => {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        updateActiveChapter();
      });
    }, { passive: true });
  }

  function preferredGameId() {
    const fromQuery = new URLSearchParams(window.location.search).get("game");
    if (fromQuery && GAME_CONFIGS[fromQuery]) return fromQuery;
    try {
      const stored = localStorage.getItem(GAME_KEY);
      if (stored && GAME_CONFIGS[stored]) return stored;
    } catch (_) {
      /* Storage unavailable. */
    }
    return "emerald";
  }

  function applyGameMeta(gameId) {
    const config = GAME_CONFIGS[gameId] || GAME_CONFIGS.emerald;
    document.documentElement.dataset.game = gameId;
    $("#brandKicker").textContent = config.kicker;
    $("#brandTitle").textContent = config.title;
    document.title = config.title;
    $$(".game-tab").forEach((tab) => {
      const active = tab.dataset.game === gameId;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
  }

  function updateGameUrl(gameId) {
    const url = new URL(window.location.href);
    if (gameId === "emerald") url.searchParams.delete("game");
    else url.searchParams.set("game", gameId);
    window.history.replaceState(null, "", url);
  }

  async function loadGame(gameId) {
    const config = GAME_CONFIGS[gameId] || GAME_CONFIGS.emerald;
    const loading = $("#appLoading");
    $("#loadingLabel").textContent = config.loading;
    loading.hidden = false;
    const response = await fetch(config.data, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    if (state.data) saveState();
    state.gameId = data.game && GAME_CONFIGS[data.game.id] ? data.game.id : gameId;
    state.data = data;
    state.routes = data.routes;
    state.routeById = Object.fromEntries(data.routes.map((route) => [route.id, route]));
    state.chapters = data.chapters;
    state.caps = data.caps;
    datasetCache[state.gameId] = data;
    state.encounters = {};
    state.items = {};
    state.party = [];
    state.teamSourceGame = state.gameId;
    state.teamBox = 0;
    state.dupesClause = true;
    encFilter = "all";
    encSearch = "";
    capFilter = "all";
    currentRoute = null;
    if (openSheet) closeSheet(true);
    $("#encSearch").value = "";

    loadState();
    sanitizeState();
    applyGameMeta(state.gameId);
    $("#dupesToggle").checked = state.dupesClause;
    try {
      localStorage.setItem(GAME_KEY, state.gameId);
    } catch (_) {
      /* Storage unavailable. */
    }
    renderChapterNav();
    renderFeed();
    renderSummary();
    loading.hidden = true;
    if (state.view === "team") renderTeamBuilder();
    else updateActiveChapter();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function switchGame(gameId) {
    if (!GAME_CONFIGS[gameId] || gameId === state.gameId) return;
    try {
      updateGameUrl(gameId);
      await loadGame(gameId);
      showToast(`Switched to ${GAME_CONFIGS[gameId].title.replace(" Nuzlocke", "")}.`);
    } catch (error) {
      console.error(error);
      showToast("Could not load that game.");
    }
  }

  async function init() {
    bindEvents();
    try {
      await loadGame(preferredGameId());
    } catch (error) {
      console.error(error);
      $("#appLoading").innerHTML = "Could not load the field guide. If you opened the file directly, serve the folder over HTTP instead.";
    }
  }

  init();
})();
