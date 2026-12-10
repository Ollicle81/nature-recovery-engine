# Nature Recovery Opportunity Engine

Pick a place in England and a habitat (woodland, grassland, wetland, or heath and bog). The engine maps the habitat that is already there, finds the gaps that keep it apart, and spends a small land budget where new habitat joins it up most. It then writes a one-page design brief.

**Version 2** adds soils, geology, SSSI condition and Section 41 priority species: [Ollicle81/nature-recovery-engine-v2](https://github.com/Ollicle81/nature-recovery-engine-v2).

It turns Lawton's "more, bigger, better and joined" into a connectivity model, and is aimed at client conversations and Local Nature Recovery Strategy work.

## Run it

Static site, no build step. Serve the folder and open `index.html`:

    python3 -m http.server 8000

On GitHub Pages it can map anywhere in England, because the browser fetches open data directly from Natural England and the Environment Agency. Without network access it runs on the four saved examples in `presets/`.

## Files

- `index.html`: the page and the brief writer
- `engine.js`: the model (rasterising, least-cost spread, joining routes, scoring, before and after). Runs in the browser and in Node.
- `d3-contour.js`: d3-array and d3-contour 4.0.2 (ISC licence), used to draw smooth map outlines
- `presets/`: four example areas, saved from live data in December 2026

## Basemap

The plan can sit on OpenStreetMap streets or Esri World Imagery aerial photography. Tiles load straight from those services in the browser, so they need a network connection and are shown with their attribution. They do not load in sandboxed previews, where the page falls back to no basemap. Please respect the tile usage policies of both services if you deploy this widely.

## Data

- Living England 2022-23, Natural England
- Priority Habitats Inventory (England), Natural England
- SSSIs, National and Local Nature Reserves, Ancient Woodland Inventory, Natural England
- Flood Map for Planning, flood zones 2 and 3, Environment Agency
- Place search: postcodes.io
- Basemaps: © OpenStreetMap contributors; Imagery © Esri, Maxar, Earthstar Geographics

Contains Natural England and Environment Agency data © Crown copyright and database right 2026, used under the Open Government Licence v3.0. Contains Ordnance Survey data © Crown copyright and database right 2026.

## Limits

Living England is modelled from satellite imagery and is wrong in places. The model has no soils, ownership, heritage, access or species records. It is a first look for discussion, not a survey or a plan.
