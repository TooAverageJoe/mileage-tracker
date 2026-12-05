// Driving miles between points, from free OpenStreetMap routers (no keys).
// Joe: "for every trip we want to utilize the route that is the most mileage"
// -> each leg is measured three ways and the longest is kept:
//    Valhalla preferring side streets, Valhalla preferring freeways, OSRM fastest.
// Joe chose "b": legs over 50 miles (by the fastest route) skip the side-street
// option, which otherwise finds ~200-mile back-road detours to Arizona.
export const LONG_LEG_MILES = 50;
// Shared by the app (Home legs) and tools/build-distances.mjs (site legs).

const VALHALLA = 'https://valhalla1.openstreetmap.de';
const OSRM = 'https://router.project-osrm.org';
const M_PER_MILE = 1609.344;
const round3 = x => Math.round(x * 1000) / 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const loc = p => ({ lat: p.lat, lon: p.lon });
function km(a, b) { // straight-line distance
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

async function getJson(url, init) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, init);
    if (res.status === 429 && attempt < 5) { await sleep(2000 * (attempt + 1)); continue; }
    const data = await res.json();
    if (!res.ok || data.error || (data.code && data.code !== 'Ok')) {
      throw new Error(data.error || data.message || data.code || `HTTP ${res.status}`);
    }
    return data;
  }
}
const postValhalla = (path, body) => getJson(`${VALHALLA}/${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const costing = useHighways => ({ costing: 'auto', costing_options: { auto: { use_highways: useHighways } }, units: 'miles' });

// Valhalla, one leg. Used for legs too long for the bulk lookup.
export async function valhallaRoute(a, b, useHighways) {
  const d = await postValhalla('route', { locations: [loc(a), loc(b)], ...costing(useHighways) });
  return round3(d.trip.summary.length);
}

// Valhalla, every source to every target, result[i][j].
async function valhallaMatrix(sources, targets, useHighways, log) {
  // Many sources to one target (sites -> Home): batch the other way round.
  if (targets.length < sources.length) {
    const t = await valhallaMatrixT(sources, targets, useHighways, log);
    return sources.map((_, i) => targets.map((_, j) => t[j][i]));
  }
  return valhallaRows(sources, targets, useHighways, log);
}
async function valhallaMatrixT(sources, targets, useHighways, log) {
  const out = [];
  for (let j = 0; j < targets.length; j++) {
    const col = sources.map(() => null);
    const near = sources.map((s, i) => i).filter(i => km(sources[i], targets[j]) < 120);
    if (near.length) {
      await sleep(1100);
      const d = await postValhalla('sources_to_targets', {
        sources: near.map(i => loc(sources[i])), targets: [loc(targets[j])], ...costing(useHighways),
      });
      d.sources_to_targets.forEach((r, k) => { if (r[0].distance != null) col[near[k]] = round3(r[0].distance); });
    }
    for (let i = 0; i < sources.length; i++) {
      if (col[i] != null) continue;
      if (sources[i] === targets[j]) { col[i] = 0; continue; }
      await sleep(1100);
      col[i] = await valhallaRoute(sources[i], targets[j], useHighways);
    }
    out.push(col);
    log(`valhalla use_highways=${useHighways}: column ${j + 1} of ${targets.length}`);
  }
  return out;
}
async function valhallaRows(sources, targets, useHighways, log) {
  const out = [];
  for (let i = 0; i < sources.length; i++) {
    const row = targets.map(() => null);
    // The public bulk lookup only takes points under 150 km apart.
    const near = targets.map((t, j) => j).filter(j => km(sources[i], targets[j]) < 120);
    if (near.length) {
      await sleep(1100); // public server asks for about 1 request per second
      const d = await postValhalla('sources_to_targets', {
        sources: [loc(sources[i])], targets: near.map(j => loc(targets[j])), ...costing(useHighways),
      });
      d.sources_to_targets[0].forEach((c, k) => { if (c.distance != null) row[near[k]] = round3(c.distance); });
    }
    for (let j = 0; j < targets.length; j++) {
      if (row[j] != null) continue;
      if (sources[i] === targets[j]) { row[j] = 0; continue; }
      await sleep(1100);
      row[j] = await valhallaRoute(sources[i], targets[j], useHighways);
    }
    out.push(row);
    log(`valhalla use_highways=${useHighways}: row ${i + 1} of ${sources.length}`);
  }
  return out;
}

// OSRM fastest route, every source to every target, one request.
async function osrmMatrix(sources, targets) {
  const pts = [...sources, ...targets];
  const coords = pts.map(p => `${p.lon},${p.lat}`).join(';');
  const src = sources.map((_, i) => i).join(';');
  const dst = targets.map((_, j) => sources.length + j).join(';');
  const d = await getJson(`${OSRM}/table/v1/driving/${coords}?annotations=distance&sources=${src}&destinations=${dst}`);
  return d.distances.map(row => row.map(m => (m == null ? null : round3(m / M_PER_MILE))));
}

// Longest of the three routes for every source -> target leg.
export async function longestMatrix(sources, targets, log = () => {}) {
  const fastest = await osrmMatrix(sources, targets);
  const sideStreets = await valhallaMatrix(sources, targets, 0, log);
  const freeways = await valhallaMatrix(sources, targets, 1, log);
  return sources.map((_, i) => targets.map((_, j) => {
    const long = fastest[i][j] != null && fastest[i][j] > LONG_LEG_MILES;
    const vals = [fastest[i][j], freeways[i][j], long ? null : sideStreets[i][j]].filter(v => v != null);
    return vals.length ? Math.max(...vals) : null;
  }));
}
