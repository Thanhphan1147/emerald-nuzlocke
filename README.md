# Emerald & Platinum Nuzlocke

A minimal, mobile-first Pokémon Nuzlocke tracker for Emerald (Gen III) and Platinum (Gen IV).

**Live:** https://thanhphan1147.github.io/emerald-nuzlocke/

## What it does

- Game switcher in the header for Emerald (Hoenn) and Platinum (Sinnoh), each with its own saved run.
- Story-ordered route list, split into chapters from the starter to the Elite Four and post-game.
- Tap a route to pick one of its Emerald encounters.
- Dupes clause is on by default and includes evolution lines: if you caught a Poochyena, later Mightyena encounters are greyed out too. Toggle it off if you play without the clause.
- Key items and hidden items for every location, with optional check-offs.
- Level-up learnsets for every caught Pokémon, plus the learnsets of its evolutions and pre-evolutions (e.g. catch a Poochyena and see Mightyena’s moves too).
- Evolution conditions on each stage: level-up levels, stones, friendship, beauty, trade, held-item trades, location and move requirements, and gender-only evolutions.
- A full 25-nature chart for planning stat changes.
- Hardcore level caps for every rival, villain, gym leader, Elite Four member, and the champion.
- Team builder tab: load the caught team from either game into a PC-style box (30 slots per box), pick a 6-slot party, and tap any sprite for base stats, evolution conditions, and the level-up learnset of the selected evolution stage (click an evolution to switch it).
- Everything is saved locally in your browser. No account, no backend.
- Optional routes and post-game areas are kept separate so the main story stays clean.

## Data sources

- **Encounters:** [PokéAPI](https://pokeapi.co/) location-area data, filtered to Emerald or Platinum.
- **Learnsets, evolution lines, and move data:** [PokéAPI](https://pokeapi.co/) Pokémon, species, evolution-chain, and move endpoints, filtered to each game's level-up moves and evolution mechanics.
- **Level caps and boss teams:** [berger130706/pokemon-nuzlocke-level-caps](https://github.com/berger130706/pokemon-nuzlocke-level-caps).
- **Items:** [Altissimo1's RSE and Sinnoh location guides](https://github.com/Altissimo1/altissimo1.github.io).
- **Sprites:** [PokéAPI sprites](https://github.com/PokeAPI/sprites).
- Story order and chapter grouping were assembled for this tracker from normal playthroughs of each game.

The generated `data/emerald.json` and `data/platinum.json` are committed, so the site has no runtime API dependency. Sprites are stored in `assets/sprites/`.

## Run locally

Any static file server works:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Do not open `index.html` with the `file://` protocol; the data fetch needs HTTP.

## Rebuild the data

```bash
pip install beautifulsoup4
python3 scripts/build_data.py                 # build both games
python3 scripts/build_data.py --game platinum # rebuild one game
```

Fetches are cached in `.cache/` to keep rebuilds quick and polite. Delete that folder to force fresh source data.

## Docker

```bash
docker compose up --build
# open http://localhost:8080
```

Or without Compose:

```bash
docker build -t emerald-nuzlocke .
docker run --rm -p 8080:80 emerald-nuzlocke
```

## Deploy to GitHub Pages

The workflow in `.github/workflows/deploy.yml` publishes the repository root to GitHub Pages on every push to `main`.

1. Create a repository and push this folder to `main`.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The first workflow run will publish the site.

## Notes

This is an unofficial fan project. Pokémon and all related names are trademarks of Nintendo, Game Freak, and The Pokémon Company. No game ROMs or copyrighted game assets are included; sprites are fetched from the public PokéAPI sprite repository.
