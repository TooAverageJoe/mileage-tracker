# Decisions

Joe's choices, in his own words where possible. Newest at the bottom.

## 2026-12-05

**What the app is for**
> "The app will be used to input the property numbers in the order that I am driving to them in a given day. That way I can see the exact amount of miles I drove that day."

The main screen is one day's route: type site numbers in driving order, see the day's total.

**Sites**
- Each site has a unique 5-digit number tied to one address. List: `data/sites.csv` (49 sites).
- > "78005 is the 260 address" (260 W Owens Ave, North Las Vegas).

**Answers to the setup questions**

| # | Question | Joe | What it means in the app |
|---|----------|-----|---------------------------|
| 1 | How to work out driving miles | "B" | Site-to-site miles are worked out ahead of time (OSRM driving distance) and built into the app. Home legs are looked up once on the phone and saved there. |
| 2 | Does each day start and/or end at Home | "yes" | Each day starts **and** ends at Home (Joe confirmed this reading: "yes"). Both are on by default, with a per-day switch to turn either off. |
| 3 | Same site twice in one day | "yes" | Allowed. |
| 4 | Edit or reorder stops afterward | "yes" | Each stop can be moved up, moved down or removed. |
| 5 | Weekly/monthly sums, export, reimbursement or taxes | "N/A" | Not built. The app shows the daily total only. |
| 6 | One vehicle or several | "N/A" | No vehicle tracking. |

**Rounding**
> "Also between each property, round up to the nearest mile when calculating."

Each leg is rounded **up** to a whole mile, and the day's total is the sum of the rounded legs. Example: 9.04 mi counts as 10. A leg from a site to the same site counts as 0. The same rounding is applied to legs to and from Home (Joe confirmed: "yes").

**Carried over from the project brief (not asked again)**
- Phone first: a web app added to the home screen, works offline, plain static files.
- Home address is never committed. The app asks for it on first launch and keeps it on the phone only.
- Data stays on the phone. A backup file can be saved and restored from Settings.

**Hosting**
> "3 a": make the repo public and host on GitHub Pages.

The repo holds only the business site addresses, never Home. The app is deployed from `app/` by `.github/workflows/pages.yml`.

**Route type**
> "For mileage, I want the most miles as possible. This means we might need to use side streets instead of freeways for the legs"
> "Yes continue with Valhalla. Yes I use side streets"
> "This is strictly for number purposes, so for every trip we want to utilize the route that is the most mileage"

Each leg is measured three ways, and the **longest** is kept:
1. Valhalla, preferring side streets (`use_highways=0`)
2. Valhalla, preferring freeways (`use_highways=1`)
3. OSRM fastest route

Exception, Joe chose "b": legs over 50 miles (by the fastest route) skip option 1. Without this, the side-street router sends Vegas ↔ Arizona legs on ~200-mile back-road detours instead of ~93 miles on US-95.

Then the leg is rounded up to a whole mile. "Most mileage" is capped to routes a router would actually suggest; there is no true "longest" route, since any route can be made longer with detours. The app labels the total "route miles (longest route)". These numbers may not match the route actually driven.

Answer 1 ("B") still holds: site-to-site miles are built into the app, and Home legs are looked up once on the phone using the same three-way method.
