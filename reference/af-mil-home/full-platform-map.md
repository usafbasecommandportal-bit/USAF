# af.mil Homepage — Full Platform Map

Source: <https://www.af.mil/>

Review date: December 17, 2026.

This note maps the public af.mil homepage sections to the rebuilt eight-page platform in the repository root.

## Homepage sections

| af.mil homepage section | Platform location | Build note |
| --- | --- | --- |
| Hero / top story and latest news | `index.html` hero, `#latest`, `news.html` `#latest` | The homepage hero remains on the front page; the news hub repeats the same three latest stories. |
| AF Week in Photos (feature + photos) | `index.html` `#photos`, `photos.html` `#feature` / `#gallery` | The front page keeps the Photo of the Week and four-photo strip; the dedicated page carries the full 26-photo gallery. |
| More AF Headlines | `index.html` `#more-headlines`, `news.html` `#more` | All five headlines are present in both places. |
| Leader Priorities | `index.html` `#leaders` (profiles) and the Leader Priorities block, `leaders.html` `#team` / `#priorities` | The front page carries the three senior-leader portraits; the leaders page carries the five priority stories. |
| MAJCOM News | `index.html` `#majcom`, `news.html` `#majcom` | All five MAJCOM stories are present. |
| About Us / core values / heritage / mission and vision | `index.html` `#values`, `#heritage`, `#mission`, `#engage`, `about.html` | The front page remains the combined home/About Us view; `about.html` is the dedicated About Us landing. |
| Senior Leadership | `index.html` `#leaders`, `leaders.html` `#team` | Three leader profiles (Secretary Meink, CSAF Wilsbach, CMSAF Wolfe) are shared. |
| Mission and Vision detail | `mission-vision.html` | Dedicated page with the five core functions. |
| History | `history.html` | Dedicated heritage page with an internal link back to the About Us heritage section. |
| Experience / careers | `experience.html` | Dedicated ways-to-serve page. |

## Platform structure

- `index.html` — front page: hero, video, core values, stats, heritage, mission/vision, senior leaders, Latest News, Leader Priorities, MAJCOM News, More AF Headlines, AF Week in Photos, and Engage On.
- `about.html` — About Us landing: values, stats, heritage, mission/vision, senior leaders, and the mission statement.
- `mission-vision.html` — mission, vision, core values, and the five core functions.
- `history.html` — heritage overview.
- `experience.html` — ways to serve.
- `leaders.html` — three senior profiles plus five Leader Priorities stories.
- `news.html` — 18 stories across Latest, Leader Priorities, MAJCOM, and More headlines.
- `photos.html` — Photo of the Week plus a 26-image gallery.

## Link policy

All navigation and in-content links are internal. The site does not redirect visitors to af.mil or other external sites. External source links were removed from the rebuilt pages; the only external reference is the README's source citation for the af.mil review.

## Verification

- Eight HTML pages parse with no duplicate IDs, missing local images, missing local pages/anchors, or external links.
- `news.html`: 18 news cards, 20 images, no broken assets.
- `leaders.html`: 3 leader cards plus 5 priority cards, 10 images.
- `photos.html`: 26 photo cards plus the Photo of the Week, 29 images.
- `about.html`: 3 leader cards, 6 images.
- Desktop and 390 px mobile checks show no horizontal overflow; the mobile nav toggles with `aria-expanded`.
- The front-page video loads the DVIDS HLS manifest (5 levels) and plays after a trusted click; a failed HLS path links to the DVIDS page.

The `reference/af-mil-about/` folder remains the captured About Us page evidence; this folder is the homepage/platform mapping.