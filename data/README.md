# Campus data

Initiated by Firm Impulse · FIBO FRAB11. Code and geodata use separate licenses.

| File | Role |
| --- | --- |
| `buildings.json` | 35 canonical codes, 20 approximate references, explicit unknown/review reasons and separate name/height/entrance evidence |
| `building-footprint-candidates.geojson` | 18 named OSM candidates, unaccepted; N4 is a partial complex |
| `building-footprints.geojson` | Accepted associations only; empty |
| `buildings-geocoded.geojson`, `mapping-status.csv`, `coverage-report.json` | Generated point/queue/coverage views |
| `building-rendering.json` | Generated candidate editor estimates, never physical measured height |
| `height-overrides.json` | Accepted provenance-aware rendering overrides; empty |
| `building-appearance.json` | Building appearance from public photos and stated facts, with references and optional visualization heights |
| `places.geojson` | 73 approximate OSM campus/nearby service records; three stale source schedules |
| `pedestrian-graph-candidates.json`, `walkway-candidates.geojson` | 112 topology-review path segments; never used for public routing |
| `pedestrian-graph.json`, `walkways.geojson` | Accepted routes; empty |
| `evidence/osm-campus-snapshot.json` | Minimal licensed source geometry/tags/version/date without contributor identity fields |
| `evidence/source-review.json` | Investigation outcomes; retrieval and field verification stay distinct |

README documents acquisition/import/generation/validation commands. Read DATA-MODEL.md, MAPPING-METHODOLOGY.md, NAVIGATION-METHODOLOGY.md and DATA-LICENSES.md before importing or promoting records. Unknown values must remain unknown, and rejected/outdated submissions remain in review history rather than public collections.

An appearance record uses the catalog `id` and only the fields supported by its references. These can include approximate display colors (`facade`, `roof`, `accent` as `#RRGGBB`), `facade_material`, a short single-line `sign_text`, or a `distinctive_features` list. Each active record has a nonempty `source` array of public URLs, `checked_on` (YYYY-MM-DD), `confidence` (`high`, `medium`, `low`) and `method` (`photo_estimate` or `stated_in_source`). The method describes the basis for floors when recorded. Any colors read from public photos are display estimates, including on records with a stated floor count. A null source keeps an entry inactive.

When `floors` is supported, `estimated_height_m` is `floors × 3.6` and `height_source` is `photo_estimate`. The map uses those floors for the window rows and the height for rendering unless a measured catalog height is available. Appearance records affect 3D only when the existing footprint evidence identifies a unique campus building part. Signs display their documented text on a representative wall from zoom 18. Source links also appear in the building card. The catalog remains the authority for location tiers and surveyed facts.
