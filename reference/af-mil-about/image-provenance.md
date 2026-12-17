# Image provenance and duplicate audit

All local photos were captured from the live `af.mil` About Us page. The source page has 18 images: 5 logos/symbols (kept remote/SVG), 13 photographs, and 1 DVIDS video thumbnail.

## Local photographs

| Local file | Source image | Size | Used on |
|---|---|---|---|
| `f22-demo-team.jpg` | F-22 Demo Team, `210911-Z-DY403-9158` | 1874x1249 | index hero; history figure |
| `sec-troy-meink.jpg` | Sec. Troy E. Meink, `250527-F-AB123-1001` | 960x1200 | index/mission leader cards |
| `csaf-kenneth-wilsbach.jpg` | Gen. Kenneth S. Wilsbach, `251112-F-AF000-1001` | 857x1200 | index/mission leader cards |
| `cmsaf-david-wolfe.jpg` | Senior Airman/military member portrait, `260202-F-DQ193-1001` | 960x1200 | index/mission leader cards |
| `north-sea-ops.jpg` | North Sea Ops, `200717-F-QP712-9052` | 722x1200 | index heritage; mission/history hero |
| `csaf-eglin-visit.jpg` | CSAF Eglin visit, `261208-F-NV708-5004` | 1200x831 | index news card; video poster |
| `f15ex-yfq44a.jpg` | F-15EX/YFQ-44A, `261209-F-GA295-5020` | 1200x857 | index news card; experience hero |
| `cadet-of-the-year.jpg` | Lamontagne/Pruitt-Kennett, `261204-F-LE393-1113` | 1200x960 | index news card |
| `yfq42-live-fire.jpg` | YFQ-42 live fire, `261130-F-F3227-8514` | 1200x732 | index news card |
| `thunderbirds.jpg` | Thunderbirds, `261112-F-AW481-9044` | 1200x800 | index photo strip |
| `cro-candidates.jpg` | CRO candidates, `261028-F-AD704-9298` | 1200x800 | index photo strip |
| `ndi-journeyman.jpg` | NDI journeyman, `261029-F-EM067-9748` | 1200x800 | index photo strip |
| `casey-hawkins.jpg` | Casey Hawkins, `261126-F-MU566-9020` | 1200x807 | index photo strip |

## Duplicate fixes

- `cro-candidates.jpg`, `ndi-journeyman.jpg`, and `thunderbirds.jpg` were byte-identical (a shared placeholder). They were re-downloaded from their distinct source URLs and now have different hashes.
- `sec-troy-meink.jpg` and `cmsaf-david-wolfe.jpg` were byte-identical. They were re-downloaded from their distinct source URLs.
- Added `f22-demo-team.jpg` from the source page hero. The index hero switched from `f15ex-yfq44a.jpg` to the F-22 image.
- The DVIDS poster CDN returns `AccessDenied` to the browser, so the player uses a designed 1280x720 poster (`mission-statement-poster.png`) with the mission statement. The HLS stream still comes from DVIDS.

## Verification

- 13 local photographs, all with distinct SHA-256 hashes.
- No page repeats the same local image twice: index 14 references (13 photos + designed poster), mission 4, history 2, experience 1.
- All images load in Chrome; no broken image elements at 1440px or 390px.
- Cross-page reuse is intentional template consistency: `north-sea-ops.jpg` appears as a hero on three pages, `f15ex-yfq44a.jpg` on two, and `f22-demo-team.jpg` on two. No page shows the same photo twice.
