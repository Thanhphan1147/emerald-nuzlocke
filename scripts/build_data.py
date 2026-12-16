#!/usr/bin/env python3
"""Build the static data set for the Emerald Nuzlocke tracker.

Sources
-------
* Encounters: PokéAPI location-area endpoints, filtered to Pokémon Emerald.
  https://pokeapi.co
* Level caps + boss teams: berger130706/pokemon-nuzlocke-level-caps
  https://github.com/berger130706/pokemon-nuzlocke-level-caps
* Items: Altissimo1's Ruby / Sapphire / Emerald location guides
  https://github.com/Altissimo1/altissimo1.github.io
* Learnsets, evolution families, and move data: PokéAPI Pokémon, species,
  evolution-chain, and move endpoints, filtered to Emerald level-up moves.
* Sprites: PokéAPI sprites
  https://github.com/PokeAPI/sprites

Run with:  python3 scripts/build_data.py
The generated data/emerald.json and assets/sprites/*.png are committed, so the
site itself has no runtime dependencies.
"""

from __future__ import annotations

import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache"
DATA_PATH = ROOT / "data" / "emerald.json"
SPRITE_DIR = ROOT / "assets" / "sprites"
USER_AGENT = "emerald-nuzlocke-tracker/1.0 (https://github.com/Thanhphan1147)"

POKEAPI = "https://pokeapi.co/api/v2"
CAPS_REPO = "https://raw.githubusercontent.com/berger130706/pokemon-nuzlocke-level-caps/main/data/emerald.json"
ALTISSIMO = "https://raw.githubusercontent.com/Altissimo1/altissimo1.github.io/main/Main-Series/Hoenn-Locations/"
RSE_BASE = "https://raw.githubusercontent.com/Altissimo1/altissimo1.github.io/main/Main-Series/RSE/"

STARTERS = {"treecko", "torchic", "mudkip"}

# National dex #386 is the last Pokémon in Gen III / Emerald. Later evolutions
# such as Ambipom, Magnezone and Gallade do not exist in Emerald.
GEN3_MAX_ID = 386

# PokéAPI uses modern typings; these species gained/changed types after Gen III.
GEN3_TYPES = {
    "azumarill": ["water"],
    "azurill": ["normal"],
    "clefable": ["normal"],
    "clefairy": ["normal"],
    "cleffa": ["normal"],
    "gardevoir": ["psychic"],
    "granbull": ["normal"],
    "igglybuff": ["normal"],
    "jigglypuff": ["normal"],
    "kirlia": ["psychic"],
    "marill": ["water"],
    "mawile": ["steel"],
    "mr-mime": ["psychic"],
    "ralts": ["psychic"],
    "snubbull": ["normal"],
    "togepi": ["normal"],
    "togetic": ["normal"],
    "wigglytuff": ["normal"],
}


def fetch(url: str, cache_key: str, binary: bool = False):
    """Fetch a URL with a small disk cache so rebuilds are quick and kind."""
    path = CACHE / cache_key
    if path.exists():
        return path.read_bytes() if binary else path.read_text(encoding="utf-8")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=45) as res:
                payload = res.read()
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(payload)
            return payload if binary else payload.decode("utf-8")
        except Exception as exc:  # noqa: BLE001 - retry network hiccups
            if attempt == 3:
                raise
            time.sleep(0.75 * (attempt + 1))
    raise RuntimeError("unreachable")


def get_json(url: str, cache_key: str) -> dict:
    return json.loads(fetch(url, cache_key + ".json"))


def pokeapi(path: str) -> dict:
    slug = path.strip("/").replace("/", "__")
    return get_json(f"{POKEAPI}/{path}", f"pokeapi/{slug}")


def plain(text: str) -> str:
    return " ".join(html.unescape(text).split())


# ---------------------------------------------------------------------------
# Story order. This is the spine of the tracker: every location below appears
# in the order a normal Emerald playthrough reaches it. Optional locations are
# kept in a separate final chapter so the main route stays clean.
# ---------------------------------------------------------------------------

CHAPTERS = [
    {
        "id": "ch1",
        "navLabel": "Start",
        "kicker": "Chapter 01",
        "title": "Littleroot → Rustboro",
        "blurb": "Pick a partner, meet May, and earn your first badge.",
        "caps": ["may-r1", "roxanne-1"],
    },
    {
        "id": "ch2",
        "navLabel": "Dewford",
        "kicker": "Chapter 02",
        "title": "Dewford → Slateport",
        "blurb": "The sea, Granite Cave, and Brawly's fighting crew.",
        "caps": ["brawly-2"],
    },
    {
        "id": "ch3",
        "navLabel": "Mauville",
        "kicker": "Chapter 03",
        "title": "Mauville → Fallarbor",
        "blurb": "Wattson, the bike, and the road to the volcano.",
        "caps": ["may-r3", "wattson-3"],
    },
    {
        "id": "ch4",
        "navLabel": "Lavaridge",
        "kicker": "Chapter 04",
        "title": "Lavaridge → Petalburg",
        "blurb": "Team Magma, Flannery's fire, and the long walk back.",
        "caps": ["tabitha-mt1", "flannery-4", "norman-5"],
    },
    {
        "id": "ch5",
        "navLabel": "Fortree",
        "kicker": "Chapter 05",
        "title": "Fortree & the Weather Institute",
        "blurb": "Surf east, cross Route 119, and climb to Winona.",
        "caps": ["may-r4", "winona-6"],
    },
    {
        "id": "ch6",
        "navLabel": "Lilycove",
        "kicker": "Chapter 06",
        "title": "Lilycove → Mossdeep",
        "blurb": "Mt. Pyre, both hideouts, and the twins' psychic gym.",
        "caps": ["maxie-mtmax", "tate-liza-7"],
    },
    {
        "id": "ch7",
        "navLabel": "Sootopolis",
        "kicker": "Chapter 07",
        "title": "Seafloor → Sootopolis",
        "blurb": "Dive, the legendary crisis, and Juan's Water gym.",
        "caps": ["maxie-tabitha-mtmaxt", "archie-aqarc", "juan-8"],
    },
    {
        "id": "ch8",
        "navLabel": "Ever Grande",
        "kicker": "Chapter 08",
        "title": "Ever Grande",
        "blurb": "Wally, Victory Road, and the Elite Four.",
        "caps": ["wally-w2", "sidney-e1", "phoebe-e2", "glacia-e3", "drake-e4", "wallace-c1"],
    },
    {
        "id": "ch9",
        "navLabel": "Post-game",
        "kicker": "Post-game",
        "title": "Optional & post-game",
        "blurb": "Detours and rematches after the credits.",
        "caps": ["steven-c2"],
    },
]


def route(
    rid: str,
    name: str,
    area: str,
    chapter: str,
    *,
    areas: list[str],
    alt: str | None,
    note: str = "",
    optional: bool = False,
    filter_kind: str | None = None,
) -> dict:
    return {
        "id": rid,
        "name": name,
        "area": area,
        "chapter": chapter,
        "areas": areas,
        "alt": alt,
        "note": note,
        "optional": optional,
        "filter": filter_kind,
    }


ROUTES = [
    route("starter", "Starter", "Littleroot Town", "ch1", areas=["hoenn-route-101-area"], alt=None,
          note="Gift starter", filter_kind="starter"),
    route("route-101", "Route 101", "Route 101", "ch1", areas=["hoenn-route-101-area"], alt="route-101.html"),
    route("route-103", "Route 103", "Route 103", "ch1", areas=["hoenn-route-103-area"], alt="route-103.html"),
    route("route-102", "Route 102", "Route 102", "ch1", areas=["hoenn-route-102-area"], alt="route-102.html"),
    route("petalburg-city", "Petalburg City", "Petalburg City", "ch1", areas=["petalburg-city-area"], alt="petalburg-city.html",
          note="Norman's gym · Lv 31, later"),
    route("route-104", "Route 104", "Route 104", "ch1", areas=["hoenn-route-104-area"], alt="route-104.html"),
    route("petalburg-woods", "Petalburg Woods", "Petalburg Woods", "ch1", areas=["petalburg-woods-area"], alt="petalburg-woods.html"),
    route("rustboro-city", "Rustboro City", "Rustboro City", "ch1", areas=["rustboro-city-area"], alt="rustboro-city.html",
          note="Roxanne · Lv 15"),
    route("route-116", "Route 116", "Route 116", "ch1", areas=["hoenn-route-116-area"], alt="route-116.html"),
    route("rusturf-tunnel", "Rusturf Tunnel", "Rusturf Tunnel", "ch1", areas=["rusturf-tunnel-area"], alt="rusturf-tunnel.html"),

    route("dewford-town", "Dewford Town", "Dewford Town", "ch2", areas=["dewford-town-area"], alt="dewford-town.html",
          note="Brawly · Lv 19"),
    route("route-106", "Route 106", "Route 106", "ch2", areas=["hoenn-route-106-area"], alt="route-106.html"),
    route("granite-cave", "Granite Cave", "Granite Cave", "ch2",
          areas=["granite-cave-1f", "granite-cave-b1f", "granite-cave-b2f", "granite-cave-1fsmall-room"],
          alt="granite-cave.html"),
    route("route-107", "Route 107", "Route 107", "ch2", areas=["hoenn-route-107-area"], alt="route-107.html"),
    route("route-108", "Route 108", "Route 108", "ch2", areas=["hoenn-route-108-area"], alt="route-108.html"),
    route("route-109", "Route 109", "Route 109", "ch2", areas=["hoenn-route-109-area"], alt="route-109.html"),
    route("slateport-city", "Slateport City", "Slateport City", "ch2", areas=["slateport-city-area"], alt="slateport-city.html"),

    route("route-110", "Route 110", "Route 110", "ch3", areas=["hoenn-route-110-area"], alt="route-110.html",
          note="May · Lv 20"),
    route("mauville-city", "Mauville City", "Mauville City", "ch3", areas=[], alt="mauville-city.html",
          note="Wattson · Lv 24"),
    route("route-117", "Route 117", "Route 117", "ch3", areas=["hoenn-route-117-area"], alt="route-117.html"),
    route("new-mauville", "New Mauville", "New Mauville", "ch3",
          areas=["new-mauville-entrance", "new-mauville-area"], alt="new-mauville.html",
          note="Optional · needs Basement Key", optional=True),
    route("route-111", "Route 111", "Route 111", "ch3", areas=["hoenn-route-111-area"], alt="route-111.html"),
    route("route-112", "Route 112", "Route 112", "ch3", areas=["hoenn-route-112-area"], alt="route-112.html"),
    route("fiery-path", "Fiery Path", "Fiery Path", "ch3", areas=["fiery-path-area"], alt="fiery-path.html"),
    route("route-113", "Route 113", "Route 113", "ch3", areas=["hoenn-route-113-area"], alt="route-113.html"),
    route("route-114", "Route 114", "Route 114", "ch3", areas=["hoenn-route-114-area"], alt="route-114.html"),
    route("meteor-falls", "Meteor Falls", "Meteor Falls", "ch3",
          areas=["meteor-falls-area", "meteor-falls-back", "meteor-falls-b1f", "meteor-falls-backsmall-room"],
          alt="meteor-falls.html"),

    route("jagged-pass", "Jagged Pass", "Jagged Pass", "ch4", areas=["jagged-pass-area"], alt="jagged-pass.html"),
    route("lavaridge-town", "Lavaridge Town", "Lavaridge Town", "ch4", areas=["lavaridge-town-area"], alt="lavaridge-town.html",
          note="Flannery · Lv 29"),
    route("mirage-tower", "Mirage Tower", "Mirage Tower", "ch4", areas=["mirage-tower-area"], alt="mirage-tower.html",
          note="Optional · desert, needs Go-Goggles", optional=True),
    route("route-105", "Route 105", "Route 105", "ch4", areas=["hoenn-route-105-area"], alt="route-105.html",
          note="Optional · needs Surf", optional=True),
    route("route-115", "Route 115", "Route 115", "ch4", areas=["hoenn-route-115-area"], alt="route-115.html",
          note="Optional · needs Surf", optional=True),
    route("abandoned-ship", "Abandoned Ship", "Abandoned Ship", "ch4", areas=["abandoned-ship-area"], alt="abandoned-ship.html",
          note="Optional · needs Surf & Dive", optional=True),

    route("route-118", "Route 118", "Route 118", "ch5", areas=["hoenn-route-118-area"], alt="route-118.html"),
    route("route-119", "Route 119", "Route 119", "ch5",
          areas=["hoenn-route-119-area", "hoenn-route-119-weather-institute"], alt="route-119.html",
          note="May · Lv 34"),
    route("fortree-city", "Fortree City", "Fortree City", "ch5", areas=["fortree-city-area"], alt="fortree-city.html",
          note="Winona · Lv 33"),
    route("route-120", "Route 120", "Route 120", "ch5", areas=["hoenn-route-120-area"], alt="route-120.html"),
    route("route-121", "Route 121", "Route 121", "ch5", areas=["hoenn-route-121-area"], alt="route-121.html"),
    route("safari-zone", "Safari Zone", "Safari Zone", "ch5",
          areas=[
              "hoenn-safari-zone-nwmach-bike-area", "hoenn-safari-zone-neacro-bike-area",
              "hoenn-safari-zone-sw", "hoenn-safari-zone-se",
              "hoenn-safari-zone-expansion-south", "hoenn-safari-zone-expansion-north",
          ], alt="safari-zone.html",
          note="Expansion areas are post-game"),
    route("route-122", "Route 122", "Route 122", "ch5", areas=["hoenn-route-122-area"], alt="route-122.html"),
    route("mt-pyre", "Mt. Pyre", "Mt. Pyre", "ch5",
          areas=["mt-pyre-1f", "mt-pyre-2f", "mt-pyre-3f", "mt-pyre-4f", "mt-pyre-5f", "mt-pyre-6f",
                 "mt-pyre-outside", "mt-pyre-summit"], alt="mt-pyre.html"),
    route("route-123", "Route 123", "Route 123", "ch5", areas=["hoenn-route-123-area"], alt="route-123.html"),

    route("magma-hideout", "Magma Hideout", "Jagged Pass", "ch6", areas=["magma-hideout-area"], alt="magma-hideout.html",
          note="Needs Magma Emblem"),
    route("lilycove-city", "Lilycove City", "Lilycove City", "ch6", areas=["lilycove-city-area"], alt="lilycove-city.html"),
    route("team-aqua-hideout", "Team Aqua Hideout", "Lilycove City", "ch6", areas=["team-magma-hideout-area"],
          alt="team-magma-aqua-hideout.html", note="Master Ball is here"),
    route("route-124", "Route 124", "Route 124", "ch6",
          areas=["hoenn-route-124-area", "hoenn-route-124-underwater"], alt="route-124.html"),
    route("mossdeep-city", "Mossdeep City", "Mossdeep City", "ch6",
          areas=["mossdeep-city-area", "mossdeep-city-stevens-house"], alt="mossdeep-city.html",
          note="Tate & Liza · Lv 42"),

    route("route-125", "Route 125", "Route 125", "ch7", areas=["hoenn-route-125-area"], alt="route-125.html"),
    route("shoal-cave", "Shoal Cave", "Shoal Cave", "ch7",
          areas=["shoal-cave-high-tide", "shoal-cave-b1f", "shoal-cave-low-tide", "shoal-cave-b2f", "shoal-cave-b3f"],
          alt="shoal-cave.html"),
    route("route-127", "Route 127", "Route 127", "ch7", areas=["hoenn-route-127-area"], alt="route-127.html"),
    route("route-128", "Route 128", "Route 128", "ch7", areas=["hoenn-route-128-area"], alt="route-128.html"),
    route("seafloor-cavern", "Seafloor Cavern", "Seafloor Cavern", "ch7", areas=["seafloor-cavern-area"],
          alt="seafloor-cavern.html", note="Archie · Lv 43"),
    route("route-126", "Route 126", "Route 126", "ch7",
          areas=["hoenn-route-126-area", "hoenn-route-126-underwater"], alt="route-126.html"),
    route("sootopolis-city", "Sootopolis City", "Sootopolis City", "ch7", areas=["sootopolis-city-area"],
          alt="sootopolis-city.html", note="Juan's gym · Lv 46"),
    route("cave-of-origin", "Cave of Origin", "Cave of Origin", "ch7",
          areas=["cave-of-origin-entrance", "cave-of-origin-1f", "cave-of-origin-b1f", "cave-of-origin-b2f",
                 "cave-of-origin-b3f", "cave-of-origin-b4f"], alt="cave-of-origin.html"),
    route("route-129", "Route 129", "Route 129", "ch7", areas=["hoenn-route-129-area"], alt="route-129.html"),
    route("route-130", "Route 130", "Route 130", "ch7", areas=["hoenn-route-130-area"], alt="route-130.html"),
    route("route-131", "Route 131", "Route 131", "ch7", areas=["hoenn-route-131-area"], alt="route-131.html"),
    route("pacifidlog-town", "Pacifidlog Town", "Pacifidlog Town", "ch7", areas=["pacifidlog-town-area"],
          alt="pacifidlog-town.html"),
    route("sky-pillar", "Sky Pillar", "Sky Pillar", "ch7",
          areas=["sky-pillar-1f", "sky-pillar-3f", "sky-pillar-5f", "sky-pillar-apex"], alt="sky-pillar.html"),

    route("route-132", "Route 132", "Route 132", "ch8", areas=["hoenn-route-132-area"], alt="route-132.html"),
    route("route-133", "Route 133", "Route 133", "ch8", areas=["hoenn-route-133-area"], alt="route-133.html"),
    route("route-134", "Route 134", "Route 134", "ch8", areas=["hoenn-route-134-area"], alt="route-134.html"),
    route("ever-grande-city", "Ever Grande City", "Ever Grande City", "ch8", areas=["ever-grande-city-area"],
          alt="ever-grande-city.html"),
    route("victory-road", "Victory Road", "Victory Road", "ch8",
          areas=["hoenn-victory-road-1f", "hoenn-victory-road-b1f", "hoenn-victory-road-b2f"],
          alt="victory-road.html"),

    route("altering-cave", "Altering Cave", "Altering Cave", "ch9", areas=["hoenn-altering-cave-area"],
          alt="../Kanto-Locations/altering-cave.html?rse", note="Optional · post-game", optional=True),
    route("desert-underpass", "Desert Underpass", "Desert Underpass", "ch9", areas=["desert-underpass-area"],
          alt="desert-underpass.html", note="Optional · post-game", optional=True),
    route("artisan-cave", "Artisan Cave", "Battle Frontier", "ch9", areas=["artisan-cave-area"], alt="artisan-cave.html",
          note="Optional · post-game", optional=True),
    route("mirage-island", "Mirage Island", "Route 130", "ch9", areas=["mirage-island-area"], alt="mirage-island.html",
          note="Optional · random appearance", optional=True),
]


# ---------------------------------------------------------------------------
# Encounters
# ---------------------------------------------------------------------------

METHOD_LABELS = {
    "walk": "Walking",
    "surf": "Surf",
    "old-rod": "Old Rod",
    "good-rod": "Good Rod",
    "super-rod": "Super Rod",
    "seaweed": "Underwater",
    "rock-smash": "Rock Smash",
    "gift": "Gift",
    "gift-egg": "Gift egg",
    "npc-trade": "In-game trade",
    "static": "Static",
}

CATEGORY_ORDER = ["walk", "surf", "fishing", "seaweed", "special"]


def category_for(method: str) -> str:
    if method == "walk":
        return "walk"
    if method == "surf":
        return "surf"
    if method in {"old-rod", "good-rod", "super-rod"}:
        return "fishing"
    if method == "seaweed":
        return "seaweed"
    return "special"


CATEGORY_PRIORITY = {"special": 0, "walk": 1, "surf": 2, "seaweed": 3, "fishing": 4}


def pretty_species(slug: str) -> str:
    special = {
        "mr-mime": "Mr. Mime",
        "farfetchd": "Farfetch'd",
        "ho-oh": "Ho-Oh",
        "porygon2": "Porygon2",
        "nidoran-f": "Nidoran♀",
        "nidoran-m": "Nidoran♂",
        "deoxys-normal": "Deoxys",
    }
    if slug in special:
        return special[slug]
    return " ".join(piece.capitalize() for piece in slug.split("-"))


def species_id(url: str) -> int:
    return int(url.rstrip("/").split("/")[-1])


def build_encounters(routes: list[dict]) -> tuple[dict, dict]:
    route_map: dict[str, list[dict]] = {r["id"]: [] for r in routes}
    pokemon: dict[int, dict] = {}

    for r in routes:
        if not r["areas"]:
            continue
        merged: dict[str, dict] = {}
        for area in r["areas"]:
            data = pokeapi(f"location-area/{area}")
            for entry in data.get("pokemon_encounters", []):
                emerald = [v for v in entry.get("version_details", []) if v["version"]["name"] == "emerald"]
                if not emerald:
                    continue
                slug = entry["pokemon"]["name"]
                if r["filter"] == "starter" and slug not in STARTERS:
                    continue
                details = []
                for v in emerald:
                    details.extend(v.get("encounter_details", []))
                if r["filter"] == "starter":
                    details = [d for d in details if d["method"]["name"] in {"gift", "gift-egg"}]
                if r["filter"] == "starter" and not details:
                    continue
                if r["id"] == "route-101":
                    details = [d for d in details if d["method"]["name"] != "gift"]
                if r["id"] == "route-130" and slug == "wynaut":
                    # PokéAPI folds Mirage Island into Route 130's area; it has
                    # its own entry in the optional chapter.
                    continue
                if not details:
                    continue
                item = merged.setdefault(slug, {
                    "slug": slug,
                    "name": pretty_species(slug),
                    "id": species_id(entry["pokemon"]["url"]),
                    "methods": set(),
                    "levels": [],
                    "chance": 0,
                    "notes": set(),
                })
                item["chance"] = max(item["chance"], max(d.get("max_chance", 0) for d in emerald))
                for detail in details:
                    method = detail["method"]["name"]
                    item["methods"].add(method)
                    item["levels"].append((detail["min_level"], detail["max_level"]))
                    for condition in detail.get("condition_values", []):
                        item["notes"].add(condition["name"].replace("-", " "))
        encounters = []
        for item in merged.values():
            methods = sorted(item["methods"])
            cats = {category_for(m) for m in methods}
            primary = min(cats, key=lambda c: CATEGORY_PRIORITY[c])
            lo = min(x[0] for x in item["levels"])
            hi = max(x[1] for x in item["levels"])
            chance = min(100, int(item["chance"]))
            encounters.append({
                "slug": item["slug"],
                "name": item["name"],
                "id": item["id"],
                "sprite": f"assets/sprites/{item['id']}.png",
                "methods": methods,
                "methodLabels": [METHOD_LABELS.get(m, m.replace("-", " ").title()) for m in methods],
                "categories": sorted(cats, key=lambda c: CATEGORY_PRIORITY[c]),
                "category": primary,
                "levelMin": lo,
                "levelMax": hi,
                "chance": chance,
                "notes": sorted(item["notes"]),
            })
        encounters.sort(key=lambda e: (CATEGORY_PRIORITY[e["category"]], -e["chance"], e["name"]))
        route_map[r["id"]] = encounters
        for e in encounters:
            pokemon[e["id"]] = {"id": e["id"], "slug": e["slug"], "name": e["name"]}
    return route_map, pokemon


GEN3_MOVE_TYPES = {
    "charm": "normal",
    "moonlight": "normal",
    "sweet-kiss": "normal",
}

MOVE_NAME_FIXES = {
    "u-turn": "U-turn",
    "x-scissor": "X-Scissor",
    "will-o-wisp": "Will-O-Wisp",
    "double-edge": "Double-Edge",
    "self-destruct": "Self-Destruct",
    "soft-boiled": "Soft-Boiled",
    "mud-slap": "Mud-Slap",
    "lock-on": "Lock-On",
    "vice-grip": "Vice Grip",
    "bubble-beam": "Bubble Beam",
    "thunder-shock": "Thunder Shock",
}


def pretty_move(slug: str) -> str:
    if slug in MOVE_NAME_FIXES:
        return MOVE_NAME_FIXES[slug]
    return " ".join(part.capitalize() for part in slug.split("-"))


def parallel_map(func, items, workers: int = 6):
    items = list(items)
    if not items:
        return []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        return list(pool.map(func, items))


GEN3_VERSION_GROUPS = {"ruby-sapphire", "emerald"}


def pick_gen3_evolution_detail(details: list[dict]) -> dict:
    """Emerald uses Gen III evolution mechanics; prefer a Gen III entry."""
    if not details:
        return {}
    for detail in details:
        if (detail.get("version_group") or {}).get("name") in GEN3_VERSION_GROUPS:
            return detail
    for detail in details:
        if detail.get("is_default"):
            return detail
    return details[0]


def walk_evolution_chain(
    node: dict,
    names: list[str],
    members: dict[str, int],
    edges: dict[str, dict],
    parent: str | None = None,
) -> None:
    slug = node["species"]["name"]
    names.append(slug)
    members[slug] = species_id(node["species"]["url"])
    if parent:
        edges[slug] = {
            "from": parent,
            "detail": pick_gen3_evolution_detail(node.get("evolution_details") or []),
        }
    for child in node.get("evolves_to", []):
        walk_evolution_chain(child, names, members, edges, slug)


def object_name(value) -> str | None:
    if isinstance(value, dict):
        return value.get("name")
    return value


def build_evolution_payload(edge: dict) -> dict:
    detail = edge["detail"]
    trigger = object_name(detail.get("trigger"))
    payload = {"from": edge["from"], "trigger": trigger}
    fields = {
        "minLevel": detail.get("min_level"),
        "minHappiness": detail.get("min_happiness"),
        "minBeauty": detail.get("min_beauty"),
        "minAffection": detail.get("min_affection"),
        "item": object_name(detail.get("item")),
        "heldItem": object_name(detail.get("held_item")),
        "timeOfDay": object_name(detail.get("time_of_day")),
        "knownMove": object_name(detail.get("known_move")),
        "knownMoveType": object_name(detail.get("known_move_type")),
        "location": object_name(detail.get("location")),
        "tradeSpecies": object_name(detail.get("trade_species")),
        "gender": detail.get("gender"),
        "needsOverworldRain": detail.get("needs_overworld_rain"),
        "turnUpsideDown": detail.get("turn_upside_down"),
    }
    payload.update({key: value for key, value in fields.items() if value not in (None, False, "", [])})
    return payload


def collect_learnset(data: dict) -> list[tuple[int, str]]:
    level_moves = set()
    for entry in data.get("moves", []):
        for detail in entry.get("version_group_details", []):
            if (detail["version_group"]["name"] == "emerald"
                    and detail["move_learn_method"]["name"] == "level-up"):
                level_moves.add((int(detail["level_learned_at"]), entry["move"]["name"]))
    return sorted(level_moves, key=lambda item: (item[0], item[1]))


def fetch_pokemon_meta(pokemon: dict[int, dict]) -> tuple[dict, dict]:
    def load_species_data(pid: int, slug: str, name: str | None = None) -> dict:
        data = pokeapi(f"pokemon/{pid}")
        sprite_path = SPRITE_DIR / f"{pid}.png"
        if not sprite_path.exists():
            raw = fetch(data["sprites"]["front_default"], f"sprites/{pid}.png", binary=True)
            sprite_path.write_bytes(raw)
        return {
            "id": pid,
            "slug": slug,
            "name": name or pretty_species(slug),
            "types": GEN3_TYPES.get(slug, [t["type"]["name"] for t in data.get("types", [])]),
            "speciesId": species_id(data["species"]["url"]),
            "learnset": collect_learnset(data),
        }

    all_info: dict[str, dict] = {}
    for pid, info in pokemon.items():
        all_info[info["slug"]] = load_species_data(pid, info["slug"], info["name"])

    species_ids = sorted({info["speciesId"] for info in all_info.values() if info.get("speciesId")})

    def load_species(sid: int):
        return sid, pokeapi(f"pokemon-species/{sid}")

    species_by_id = dict(parallel_map(load_species, species_ids))
    chain_ids = sorted({
        species_id(species_data["evolution_chain"]["url"])
        for species_data in species_by_id.values()
        if species_data.get("evolution_chain")
    })

    def load_chain(cid: int):
        data = pokeapi(f"evolution-chain/{cid}")
        names: list[str] = []
        members: dict[str, int] = {}
        edges: dict[str, dict] = {}
        walk_evolution_chain(data["chain"], names, members, edges)
        return cid, names, members, edges

    chain_data = dict(
        (cid, (names, members, edges))
        for cid, names, members, edges in parallel_map(load_chain, chain_ids)
    )

    # Evolutions and pre-evolutions are not wild encounters, but their Emerald
    # learnsets are needed in the UI. Gen III ends at national dex #386; later
    # evolutions (Ambipom, Magnezone, Gallade…) do not exist in Emerald.
    extra_ids: dict[int, str] = {}
    for info in list(all_info.values()):
        species_data = species_by_id.get(info["speciesId"], {})
        chain_url = (species_data.get("evolution_chain") or {}).get("url")
        chain_id = species_id(chain_url) if chain_url else None
        if not chain_id or chain_id not in chain_data:
            continue
        for slug, pid in chain_data[chain_id][1].items():
            if pid <= GEN3_MAX_ID and slug not in all_info and pid not in extra_ids:
                extra_ids[pid] = slug

    if extra_ids:
        print(f"Fetching {len(extra_ids)} evolution-line species…", file=sys.stderr)
        extra_species_ids = sorted(set(extra_ids))
        new_species = dict(parallel_map(
            lambda pid: (pid, pokeapi(f"pokemon-species/{pid}")),
            [pid for pid in extra_species_ids if pid not in species_by_id],
        ))
        species_by_id.update(new_species)
        extra_info = parallel_map(
            lambda item: load_species_data(item[0], item[1], pretty_species(item[1])),
            sorted(extra_ids.items()),
        )
        for info in extra_info:
            all_info[info["slug"]] = info

    move_names = sorted({move for info in all_info.values() for _, move in info["learnset"]})

    def load_move(name: str) -> dict:
        data = pokeapi(f"move/{name}")
        return {
            "name": pretty_move(name),
            "type": GEN3_MOVE_TYPES.get(name, data["type"]["name"]),
            "power": data.get("power"),
            "accuracy": data.get("accuracy"),
            "pp": data.get("pp"),
            "damageClass": (data.get("damage_class") or {}).get("name"),
        }

    moves_payload = dict(zip(move_names, parallel_map(load_move, move_names)))

    species_payload = {}
    for info in all_info.values():
        species_data = species_by_id.get(info["speciesId"], {})
        chain_url = (species_data.get("evolution_chain") or {}).get("url")
        chain_id = species_id(chain_url) if chain_url else None
        chain_names = chain_data[chain_id][0] if chain_id in chain_data else [info["slug"]]
        chain_edges = chain_data[chain_id][2] if chain_id in chain_data else {}
        edge = chain_edges.get(info["slug"])
        entry = {
            "id": info["id"],
            "name": info["name"],
            "types": info["types"],
            "familyId": chain_id or info["speciesId"],
            "family": [name for name in chain_names if name in all_info],
            "learnset": [{"level": level, "move": move} for level, move in info["learnset"]],
        }
        if edge and edge["from"] in all_info:
            entry["evolution"] = build_evolution_payload(edge)
        species_payload[info["slug"]] = entry
    return moves_payload, dict(sorted(species_payload.items()))


# ---------------------------------------------------------------------------
# Items
# ---------------------------------------------------------------------------

KEY_ITEMS = {
    "Acro Bike", "Aurora Ticket", "Basement Key", "Bike", "Claw Fossil", "Coin Case",
    "Contest Pass", "Devon Goods", "Devon Scope", "Eon Ticket", "Go-Goggles", "Good Rod",
    "Itemfinder", "Letter", "Mach Bike", "Magma Emblem", "Magma Symbol", "Meteorite",
    "Mystic Ticket", "Old Rod", "Old Sea Chart", "Pokéblock Case", "Powder Jar",
    "Root Fossil", "Scanner", "Soot Sack", "S.S. Ticket", "Storage Key", "Super Rod",
    "Wailmer Pail", "Rm. 1 Key", "Rm. 2 Key", "Rm. 4 Key", "Rm. 6 Key", "Room 1 Key",
    "Room 2 Key", "Room 4 Key", "Room 6 Key", "Shoal Shell", "Shoal Salt", "Master Ball", "Exp. Share",
}

ITEM_NAME_FIXES = {
    "Parlyz Heal": "Paralyze Heal",
    "Tinymushroom": "Tiny Mushroom",
    "Big Mushroom": "Big Mushroom",
    "Blackglasses": "Black Glasses",
    "Energypowder": "Energy Powder",
    "Energy Root": "Energy Root",
    "Pokéball": "Poké Ball",
    "Poké Ball (item)": "Poké Ball",
    "Solarbeam": "Solar Beam",
    "Thunderbolt": "Thunderbolt",
    "Black Belt": "Black Belt",
}


def clean_item_name(raw: str) -> tuple[str, int]:
    name = plain(raw)
    qty = 1
    match = re.search(r"\((\d+)\s*x\)", name, re.I)
    if match:
        qty = int(match.group(1))
        name = re.sub(r"\((\d+)\s*x\)", "", name, flags=re.I).strip()
    match = re.match(r"^(\d+)\s*x\s+(.*)$", name, re.I)
    if match:
        qty = int(match.group(1))
        name = match.group(2).strip()
    name = re.sub(r"\s+", " ", name)
    name = ITEM_NAME_FIXES.get(name, name)
    return name, qty


def base_item_name(raw: str) -> str:
    name, _ = clean_item_name(raw)
    name = re.sub(r"\s*\((?:Emerald|Ruby|Sapphire|R/S|E)\)\s*$", "", name, flags=re.I).strip()
    return name


def table_headers(table) -> list[str]:
    row = table.find("tr")
    if not row:
        return []
    headers = []
    for th in row.find_all("th"):
        label = plain(th.get_text(" ", strip=True)).lower()
        try:
            span = int(th.get("colspan", 1))
        except (TypeError, ValueError):
            span = 1
        headers.extend([label] * span)
    return headers


def parse_item_tables(html_text: str) -> list[dict]:
    soup = BeautifulSoup(html_text, "html.parser")
    rows: list[dict] = []
    for caption in soup.find_all("caption"):
        cap = plain(caption.get_text(" ", strip=True))
        if "Emerald" not in cap:
            continue
        if "Omega" in cap or "ORAS" in cap:
            continue
        if "Item" not in cap:
            continue
        table = caption.find_parent("table")
        if not table:
            continue
        headers = table_headers(table)
        if "item" not in headers or "location" not in headers:
            continue
        loc_idx = headers.index("location")
        notes_idx = headers.index("notes") if "notes" in headers else None
        game_indexes = [i for i, h in enumerate(headers) if "game" in h]
        for tr in table.find_all("tr"):
            cells = tr.find_all("td")
            if not cells:
                continue
            values = [plain(c.get_text(" ", strip=True)) for c in cells]
            if len(values) <= loc_idx:
                continue
            raw_name = values[0]
            if not raw_name or raw_name.lower() == "item":
                continue
            if game_indexes:
                game_values = [values[i] for i in game_indexes if i < len(values)]
                if not any("E" in v.upper() for v in game_values):
                    continue
            location = values[loc_idx]
            notes = values[notes_idx] if notes_idx is not None and notes_idx < len(values) else ""
            rows.append({
                "rawName": raw_name,
                "location": location,
                "notes": notes,
                "hidden": "hidden" in notes.lower(),
            })
    return rows


def build_hidden_set() -> list[dict]:
    html_text = fetch(
        RSE_BASE + "hidden-items.html",
        "altissimo/hidden-items.html",
    )
    soup = BeautifulSoup(html_text, "html.parser")
    hidden: list[dict] = []
    for table in soup.find_all("table"):
        headers = table_headers(table)
        if "item" not in headers or "area" not in headers:
            continue
        item_idx = headers.index("item")
        area_idx = headers.index("area")
        loc_idx = headers.index("location") if "location" in headers else None
        notes_idx = headers.index("notes") if "notes" in headers else None
        for tr in table.find_all("tr"):
            cells = tr.find_all("td")
            if not cells:
                continue
            values = [plain(c.get_text(" ", strip=True)) for c in cells]
            if len(values) <= max(item_idx, area_idx):
                continue
            item = base_item_name(values[item_idx])
            area = values[area_idx]
            desc = values[loc_idx] if loc_idx is not None and loc_idx < len(values) else ""
            extra = values[notes_idx] if notes_idx is not None and notes_idx < len(values) else ""
            if extra:
                desc = f"{desc} · {extra}" if desc else extra
            hidden.append({"item": item, "area": area, "desc": desc})
    return hidden


def hidden_notes_for(item_name: str, area: str, hidden: list[dict]) -> list[str]:
    found = []
    for entry in hidden:
        if entry["item"] != item_name:
            continue
        hidden_area = entry["area"]
        if hidden_area == area or hidden_area.startswith(area + " "):
            if entry["desc"] and entry["desc"] not in found:
                found.append(entry["desc"])
    return found


def build_items(routes: list[dict], hidden_set: list[dict]) -> dict:
    out: dict[str, dict] = {}
    for r in routes:
        if not r.get("alt"):
            out[r["id"]] = {"key": [], "hidden": [], "other": []}
            continue
        url = ALTISSIMO + r["alt"]
        cache_key = "altissimo/" + re.sub(r"[^a-zA-Z0-9]+", "_", r["alt"]).strip("_") + ".html"
        html_text = fetch(url, cache_key)
        rows = parse_item_tables(html_text)
        groups: dict[tuple[str, bool], dict] = {}
        for row in rows:
            name, qty = clean_item_name(row["rawName"])
            if not name:
                continue
            if re.search(r"\bDoll$|\bCoins?$|Ribbon|\bScarf$", name, re.I):
                continue
            matched_hidden = hidden_notes_for(base_item_name(name), r["area"], hidden_set)
            hidden = row["hidden"] or bool(matched_hidden)
            key = name in KEY_ITEMS or name.startswith("HM")
            entry = groups.setdefault((name, hidden), {
                "name": name,
                "qty": 0,
                "count": 0,
                "hidden": hidden,
                "key": key,
                "locations": [],
            })
            entry["qty"] += qty
            entry["count"] += 1
            note = row["notes"]
            if note:
                note = re.sub(r"\s*Hidden\.?\s*", "", note, flags=re.I)
                note = " ".join(note.split()).replace(" .", ".").strip()
            candidates = matched_hidden if matched_hidden else [row["location"]]
            if note:
                candidates = [f"{loc} · {note}" if loc else note for loc in candidates]
            for candidate in candidates:
                candidate = " ".join(candidate.split()).replace(" .", ".").strip()
                parts = []
                seen_parts = set()
                for part in candidate.split(" · "):
                    part = part.strip()
                    key_part = part.lower().rstrip(".")
                    if part and key_part not in seen_parts:
                        seen_parts.add(key_part)
                        parts.append(part)
                candidate = " · ".join(parts)
                if candidate and candidate not in entry["locations"]:
                    entry["locations"].append(candidate)
        key_rows, hidden_rows, other_rows = [], [], []
        for entry in groups.values():
            entry["qty"] = max(entry["qty"], 1)
            bucket = hidden_rows if entry["hidden"] else (key_rows if entry["key"] else other_rows)
            bucket.append(entry)
        for bucket in (key_rows, hidden_rows, other_rows):
            bucket.sort(key=lambda x: (not x["key"], x["name"]))
        out[r["id"]] = {"key": key_rows, "hidden": hidden_rows, "other": other_rows}
    return out


# ---------------------------------------------------------------------------
# Caps
# ---------------------------------------------------------------------------

TIER_LABELS = {
    "gym": "Gym",
    "rival": "Rival",
    "villain": "Villain",
    "elite_four": "Elite Four",
    "champion": "Champion",
    "postgame": "Post-game",
}


def build_caps() -> list[dict]:
    data = get_json(CAPS_REPO, "caps/emerald")
    caps = []
    for boss in data["bosses"]:
        caps.append({
            "id": boss["id"],
            "order": boss["order"],
            "name": boss["name"],
            "tier": boss["tier"],
            "tierLabel": TIER_LABELS.get(boss["tier"], boss["tier"].title()),
            "specialty": boss.get("specialty"),
            "levelCap": boss["levelCap"],
            "team": [
                {
                    "name": member["displayName"],
                    "level": member["level"],
                    "types": member.get("types", []),
                }
                for member in boss.get("team", [])
            ],
        })
    return caps


def main() -> None:
    SPRITE_DIR.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(exist_ok=True)
    caps = build_caps()
    caps_by_id = {c["id"]: c for c in caps}
    chapters = []
    for chapter in CHAPTERS:
        chapters.append({
            **chapter,
            "caps": [caps_by_id[cid] for cid in chapter["caps"] if cid in caps_by_id],
            "routeIds": [r["id"] for r in ROUTES if r["chapter"] == chapter["id"]],
        })

    print("Fetching encounters…", file=sys.stderr)
    encounters, pokemon = build_encounters(ROUTES)
    print(f"Fetching sprites, learnsets and evolutions for {len(pokemon)} species…", file=sys.stderr)
    moves_payload, species_payload = fetch_pokemon_meta(pokemon)
    print("Parsing items…", file=sys.stderr)
    hidden_set = build_hidden_set()
    items = build_items(ROUTES, hidden_set)

    routes = []
    for r in ROUTES:
        enc = encounters.get(r["id"], [])
        for e in enc:
            meta = pokemon.get(e["id"], {})
            e["types"] = meta.get("types", [])
        route_items = items.get(r["id"], {"key": [], "hidden": [], "other": []})
        routes.append({
            **r,
            "encounters": enc,
            "items": route_items,
            "itemCounts": {
                "key": len(route_items["key"]),
                "hidden": len(route_items["hidden"]),
                "other": len(route_items["other"]),
                "total": sum(len(route_items[k]) for k in ("key", "hidden", "other")),
            },
            "encounterCount": len(enc),
            "typeCounts": sorted({t for e in enc for t in e.get("types", [])}),
        })

    data = {
        "game": {
            "id": "emerald",
            "name": "Pokémon Emerald",
            "region": "Hoenn",
            "generation": 3,
        },
        "chapters": chapters,
        "routes": routes,
        "caps": caps,
        "species": species_payload,
        "moves": moves_payload,
        "sources": [
            {"label": "Encounters", "name": "PokéAPI", "url": "https://pokeapi.co/"},
            {"label": "Level caps", "name": "pokemon-nuzlocke-level-caps", "url": "https://github.com/berger130706/pokemon-nuzlocke-level-caps"},
            {"label": "Items", "name": "Altissimo1 RSE location guides", "url": "https://github.com/Altissimo1/altissimo1.github.io"},
            {"label": "Sprites", "name": "PokéAPI sprites", "url": "https://github.com/PokeAPI/sprites"},
        ],
        "generatedAt": time.strftime("%Y-%m-%d"),
    }
    DATA_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    total_enc = sum(r["encounterCount"] for r in routes)
    total_items = sum(r["itemCounts"]["total"] for r in routes)
    print(f"Wrote {DATA_PATH.relative_to(ROOT)}: {len(routes)} locations, "
          f"{total_enc} encounter entries, {total_items} item entries, "
          f"{len(species_payload)} species / {len(moves_payload)} moves", file=sys.stderr)


if __name__ == "__main__":
    main()
