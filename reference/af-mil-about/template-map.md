# Template map — af.mil About Us

Captured 2026-12-17 from `https://www.af.mil/About-Us/`.

| Source template | Local implementation |
|---|---|
| Hero: F-22 Demo Team parallax, "About Us" | `index.html` hero (`f22-demo-team.jpg`) |
| Core Values row | `index.html` hero values list |
| Our Heritage + paragraph + history link | `index.html` `#heritage` |
| Mission and Vision + mission statement + vision + link | `index.html` `#mission`; detail on `mission-vision.html` |
| Air Force Senior Leaders (Meink, Wilsbach, Wolfe) | `index.html` `#leaders` |
| AF Biographies link | utility navigation and Featured Links |
| Leadership News (4 cards) | `index.html` leadership news grid |
| AF Week in Photos (4 images) | `index.html` photo strip |
| Featured Links / Air Force Sites | `index.html` links grid |
| Engage On + DVIDS mission video | `index.html` `#video` and `#engage` |
| Quick Links / Careers / Connect | footer on all pages |
| Derived: Mission & Vision detail | `mission-vision.html` |
| Derived: History | `history.html` |
| Derived: Experience | `experience.html` |

The source page's hero is the F-22 Demo Team image. The local index hero now uses it. The DVIDS poster CDN returns `AccessDenied`, so the player uses a designed 1280x720 poster with the mission statement; the HLS stream itself still comes from DVIDS.
