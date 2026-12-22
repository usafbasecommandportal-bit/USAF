# USAFBC — Full Platform

A static, responsive demonstration site for the **USAFBC (USAF Base Command portal)**. It reconstructs the U.S. Air Force **homepage and About Us** content from the public pages on [af.mil](https://www.af.mil/). The platform has eight pages: the homepage (with the video hero, five paths, careers, benefits, apply, heritage, mission and vision, senior leaders, Latest News, AF Week in Photos, and the mission statement), About Us, Mission &amp; Vision, History, Experience, Senior Leaders, News, and a full AF Week in Photos gallery.

The front page carries the homepage's news and photo sections plus the heritage, mission and vision, senior leaders, and "Engage On" explainer; core values live on About Us. The dedicated pages repeat and expand those stories into a complete internal site: a news hub with 18 stories, a leadership page with three senior profiles and five leader-priorities stories, and a 26-photo gallery.

## Brand

USAFBC stands for **USAF Base Command portal**. The header logo pairs the supplied USAF seal mark with the USAFBC wordmark and a BASE COMMAND subtitle. It uses the same blue/gold palette and clean sans-serif treatment as the reference site at [airforce.com](https://www.airforce.com/). This is a demonstration reconstruction, not an official U.S. Air Force website.

All navigation and in-content links are internal to this site; the template does not redirect visitors to af.mil or other external sites.

No framework or build step is required: the site is plain HTML, CSS, and JavaScript, and can be served from any static host.

## Pages

| File | Purpose |
| --- | --- |
| `index.html` | Home / About Us front page: video hero, five paths to greatness, careers, benefits, apply now, heritage, mission and vision, senior leaders, Latest News with a link to the News page, AF Week in Photos, and Engage On |
| `about.html` | About Us landing: core values, stats, heritage, mission/vision, senior leaders, and the mission statement |
| `mission-vision.html` | Mission, vision, core values, and the five core functions |
| `history.html` | Our heritage overview with an internal link back to the About Us heritage section |
| `experience.html` | Ways to serve: active duty, Air Force Reserve, Air National Guard, civilian service, and the Air Force Auxiliary |
| `leaders.html` | Senior leadership profiles plus five Leader Priorities stories |
| `news.html` | News hub with all 18 stories across Latest, Leader Priorities, MAJCOM, and More headlines |
| `photos.html` | AF Week in Photos: Photo of the Week plus a 26-image gallery |

## Front-page video

The hero itself is the video: a full-bleed background behind the **AIM HIGH** headline, the five-paths statement, and the mission paragraph. There is no play control and no separate band or side player. The video is marked `autoplay muted loop` and plays as soon as the page loads; the one source caption reads **Stream provided by DVIDS. The mission video plays automatically; sound is off by browser policy.** The stream is loaded through a local master playlist, `assets/video/791123-master.m3u8`, and [hls.js](https://github.com/video-dev/hls.js/) (`assets/js/hls.min.js`); the playlist points to public CloudFront rendition playlists. No video segments are bundled.

The video loops in the background without interaction. Browsers block audible autoplay, so the stream starts muted; this template does not add a play or unmute control. If HLS fails, the player retries once and then links to the video's DVIDS page.

To swap the video, edit `VIDEO_SOURCE` in `assets/js/main.js`:

```js
var VIDEO_SOURCE = 'assets/video/791123-master.m3u8';
```

The same value is applied to the hero player. The stream is requested automatically with `autoStartLoad: true` and played muted on manifest parse; no user gesture is required for muted playback.

The local master playlist references public CloudFront rendition playlists; no DVIDS API key is embedded in the project. If HLS fails, the player retries once and then links to the video's DVIDS page.

The hero player script is served as `assets/js/main.js?v=12` and the stylesheet as `assets/css/styles.css?v=22`. The version query prevents a browser from reusing an older script or stylesheet that contains the previous error text. If you change the video, player logic, or front-page styles, bump the `?v=` number in every page's link tags so returning visitors fetch the new files.

## Hosts

- **GitHub Pages (primary/current):** https://usafbasecommandportal-bit.github.io/USAF/
- **Cloudflare Workers (backup):** https://usafbasecommandportal.usafbasecommandportal.workers.dev
- **Cloudflare Pages (alternate/backup):** https://usaf-about-platform.pages.dev

The GitHub Pages build is the current template. The Cloudflare hosts are backups; redeploy them if you need those URLs to include the latest changes.

The Cloudflare Pages project is `usaf-about-platform`. A deployment was uploaded from this directory with `wrangler pages deploy . --project-name usaf-about-platform`; redeploying requires Cloudflare credentials for the account. Build output and CLI state under `.cloudflare/` are local and ignored.

The Workers build is a static-assets Worker named `usafbasecommandportal` on the account's `usafbasecommandportal` workers.dev subdomain, so the full URL repeats the subdomain. The bare `usafbasecommandportal.workers.dev` is the account subdomain, not a Worker route. `worker/deploy.sh` rebuilds and redeploys the Worker from the site files.

Cloudflare account: `f842f53142de75de54359f2e99a1a2dc` (`Usafbasecommandportal@gmail.com's Account`). Dashboard: `https://dash.cloudflare.com/f842f53142de75de54359f2e99a1a2dc`.

## Run locally

From this directory:

```bash
python3 -m http.server 8080
```

Then open <http://127.0.0.1:8080/>. Any static file server works (`npx serve`, `php -S`, S3, GitHub Pages, etc.).

## Project structure

```text
.
├── .gitignore
├── index.html
├── about.html
├── mission-vision.html
├── history.html
├── experience.html
├── leaders.html
├── news.html
├── photos.html
├── assets/
│   ├── css/styles.css
│   ├── js/main.js
│   ├── js/hls.min.js
│   ├── usaf-mark.svg
│   ├── usafbc-logo.svg
│   ├── usafbc-seal.png
├── images/
│   └── official U.S. Air Force photographs from media.defense.gov (news, leader, and gallery images)
├── reference/
│   ├── af-mil-about/          captured About Us page, text, links, and screenshots
│   └── af-mil-home/           homepage review notes, section/photo map, and full-platform mapping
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
- **Nav:** the shared header and footer are duplicated across the eight pages so the site works without a build step. Add a nav item in each page's header/footer and create the target page with the same head/footer. The mobile menu is handled by `assets/js/main.js`.

## Notes

- This is an independent reconstruction for demonstration/reference. It is not an official U.S. Air Force website.
- U.S. Government works and the photographs used here are generally public domain; check each source before commercial use.
- The repository is licensed under AGPL-3.0 (see `LICENSE`).
- The video stream is hosted by DVIDS and may require network access; it is not embedded locally.
