# af.mil homepage review

- **URL:** https://www.af.mil/
- **Review date:** December 2026
- **Method:** real browser (Chrome) load of the live homepage, followed by a structured DOM inventory of images, headings, and links.

## What the review found

- Page title: "The Official Home Page of the U.S. Air Force"
- 109 rendered images and 279 links on the live homepage at review time.
- Primary editorial sections: Latest News, AF Week in Photos, More AF Headlines, Leader Priorities, and MAJCOM News, with a hero/CSAF message area and the standard site footer.
- The homepage is a news-led layout: a small set of large lead images, repeated card grids, and a photo feature. It is not a single static template; content and images change as new stories publish.

## Photos used in the rebuild

The project uses the following homepage photographs (local files under `images/`):

| Project file | Source URL (homepage image) | Notes |
| --- | --- | --- |
| `sentinel-icbm.jpg` | `260914-F-AF000-1003.JPG` | 300x200 homepage thumbnail |
| `f15ex-yfq44a.jpg` | `261209-F-GA295-5020.JPG` | F-15EX / YFQ-44A Emerald Flag |
| `thunderbirds.jpg` | `261112-F-AW481-9044.JPG` | Thunderbirds friends-and-family show |
| `ocd-26.jpg` | `261208-F-XU271-1114.JPG` | OCD image from the homepage |
| `whiteman-b2.jpg` | `250621-F-IY934-1008.JPG` | B-2 / Operation Midnight Hammer |
| `goodfellow-aetc.jpg` | `261130-F-CK819-1370.JPG` | AETC commander All Call |
| `afgsc-sentinel.jpg` | `261105-X-DY416-1003.JPG` | AFGSC Sentinel facility |
| `b1-training.jpg` | `261102-F-BO786-1060.JPG` | B-1 / BSTAR training |
| `aetc-3-pillars.jpg` | `261027-F-QL317-1115.JPG` | AETC commander / 3 pillars |
| `aetc-symposium.jpg` | `261014-F-YD772-1223.JPG` | AETC Senior RST Symposium |
| `employee-survey.jpg` | `261215-D-IJ948-9001.JPG` | DAF civilian employee survey |
| `cannon-air-commando.jpg` | `261030-F-F3033-2012.JPG` | Cannon AFB Air Commando course |
| `t7a-red-hawk.jpg` | `231108-F-JF922-1067.JPG` | First T-7A Red Hawk |
| `useafe-northern-viking.jpg` | `260826-F-XR528-1003.JPG` | Exercise Northern Viking 26 |
| `fitness-app.jpg` | `260811-F-TU760-1200.JPG` | Military fitness app |
| `high-altitude-care.jpg` | `261205-F-KM531-9646.JPG` | HC-130J / Steel Knight photo of the week |

Some source assets are small thumbnails (for example, the Sentinel image is 300x200 and the T-7A is 700x394); the rebuild uses those assets rather than substituting unrelated imagery.

## Limitations

- The homepage is dynamic; this is a point-in-time review, not a frozen template.
- The full DOM was inventoried, but the capture notes do not claim a complete static archive of every lazy-loaded or dynamic element.
- All images and links in the rebuilt site are local/internal; the review was used for content and photography, not as a live redirect target.