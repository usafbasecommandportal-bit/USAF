# U.S. Air Force — About Us

A static, responsive reconstruction of the U.S. Air Force **About Us** and homepage content, built from the public pages on [af.mil](https://www.af.mil/). The front page includes the homepage's Latest News, Leader Priorities, MAJCOM News, More AF Headlines, and AF Week in Photos sections, plus the About Us core values, heritage, mission and vision, senior leaders, and "Engage On" explainer. Supporting pages cover Mission & Vision, History, and Experience the Air Force.

All navigation and in-content links are internal to this site; the template does not redirect visitors to af.mil or other external sites.

No framework or build step is required: the site is plain HTML, CSS, and JavaScript, and can be served from any static host.

## Pages

| File | Purpose |
| --- | --- |
| `index.html` | About Us front page and homepage news, leader priorities, MAJCOM news, photo feature, and the video section |
| `mission-vision.html` | Mission, vision, core values, and the five core functions |
| `history.html` | Our heritage overview with an internal link back to the About Us heritage section |
| `experience.html` | Ways to serve: active duty, Air Force Reserve, Air National Guard, and civilian service |

## Front-page video

The first screen includes a **Watch the message** call to action, and the video section sits immediately below the hero. The player uses the DVIDS HLS stream and [hls.js](https://github.com/video-dev/hls.js/) (`assets/js/hls.min.js`).

To swap the video, edit `VIDEO_SOURCE` in `assets/js/main.js`:

```js
var VIDEO_SOURCE = 'https://api.dvidshub.net/hls/video/791123.m3u8?api_key=YOUR_DVIDS_KEY';
```

The same value is applied to the player. The browser requires a user gesture before HLS playback will start, which is normal for autoplay policies.

The DVIDS URL includes a public embed key that was present in the original page. The key is required for the manifest; keep it out of screenshots and chat, and rotate it if you redistribute the stream. The project is static, so there is no server-side config for this key.

Browsers without HLS support (and without native HLS) show a fallback message. The stream remains the source of truth; no video file is bundled. If HLS fails, the player retries once and then links to the video's DVIDS page.

## Run locally

From this directory:

```bash
python3 -m http.server 8080
```

Then open <http://127.0.0.1:8080/>. Any static file server works (`npx serve`, `php -S`, S3, GitHub Pages, etc.).

## Project structure

```text
.
├── index.html
├── mission-vision.html
├── history.html
├── experience.html
├── assets/
│   ├── css/styles.css
│   ├── js/main.js
│   ├── js/hls.min.js
│   └── usaf-mark.svg
├── images/
│   └── official U.S. Air Force photographs from media.defense.gov (homepage news, leader, and MAJCOM images)
├── reference/
│   ├── af-mil-about/          captured About Us page, text, links, and screenshots
│   └── af-mil-home/           homepage review notes and section/photo map
└── LICENSE
```

## Source capture

The live page snapshot is preserved in `reference/af-mil-about/`:

- `page.html` — the saved DOM of the About Us page
- `page.txt` — extracted visible text
- `links.json` — 77 links and their destinations
- `page.png` — viewport screenshot (2x)
- `page-full.png` — full-page screenshot (1250x4751)
- `capture-notes.md` — capture context, limitations, and asset notes
- `template-map.md` — source section-to-template mapping
- `image-provenance.md` — photo sources, dimensions, duplicate fixes, and verification
- `local-home.png` — screenshot of the rebuilt front page
- `portal.css`, `af3.css` — attempted CSS fetches (blocked by the site's WAF; not used by the build)

A separate review of the af.mil homepage is preserved in `reference/af-mil-home/`:

- `capture-notes.md` — homepage scope, section inventory, photo list, and limitations
- `homepage-map.md` — source section-to-template mapping and link/photo policy

The browser session used for the About Us capture contained only that tab; the homepage review used a separate live-browser pass.

## Customizing

- **Colors and type:** edit the CSS variables at the top of `assets/css/styles.css` (`--af-blue`, `--af-red`, `--af-gold`, `--ink`, etc.).
- **Content:** edit the HTML directly. The page is semantic and uses a skip link, landmarks, descriptive image alt text, and visible focus styles.
- **Images:** replace files in `images/` and update the `src` attributes. Keep the dimensions in the `width`/`height` attributes where present to limit layout shift.
- **Nav:** update the links in each page's header. The mobile menu is handled by `assets/js/main.js`.

## Notes

- This is an independent reconstruction for demonstration/reference. It is not an official U.S. Air Force website.
- U.S. Government works and the photographs used here are generally public domain; check each source before commercial use.
- The repository is licensed under AGPL-3.0 (see `LICENSE`).
- The video stream is hosted by DVIDS and may require network access; it is not embedded locally.
