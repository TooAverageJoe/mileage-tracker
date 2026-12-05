# Mileage Tracker

A phone web app for logging a day's route between storage sites and getting the day's driving miles.

## Use

1. On first launch, set **Home** in Settings, either by using your current location while you're at home or by typing your address. The app works out the miles from Home to every site and back once, then stores them on the phone.
2. Type site numbers in the order you drive to them. Each leg is rounded up to a whole mile, and the total shows at the top.
3. Use ‹ › or tap the date to see other days. Use ↑ ↓ ✕ to fix the order or remove a stop.
4. Add the app to your home screen. It works offline after the first visit.

Trips live only on the phone. Use **Settings → Save backup file** now and then.

## Files

- `app/`: the whole app as static files. Serve this folder.
- `data/sites.csv`: the 49 sites.
- `data/distances.json`: driving miles between every pair of sites, unrounded.
- `tools/build-distances.mjs`: rebuilds `data/distances.json` and `app/sites.js` from `sites.csv`. Run it after changing sites: `node tools/build-distances.mjs`. Behind a proxy, add `NODE_USE_ENV_PROXY=1`.

## Outside services

These are free and need no keys. Only the phone calls them, and only when Home is set:
- `router.project-osrm.org`: driving distances from Home. It receives Home's coordinates.
- `nominatim.openstreetmap.org`: address lookup, used only if you type your address. It receives the address.
