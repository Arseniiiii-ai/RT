/**
 * Virtual sensors: an estimate of cabin climate for cars without sensors, from
 * the measured cars of the same train at the same moment. Nearer cars weigh
 * more (inverse distance along the consist). The estimate never raises an
 * alert and is always labelled as an estimate in the interface.
 *
 * Its accuracy is checked honestly: each measured car is hidden in turn, its
 * cabin temperature is estimated from the other five and compared with the
 * real value (leave-one-out). The baseline is "cabin equals setpoint".
 */
const SHRINK = 0.7;

const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function estimateFrom(peers, position) {
  if (!peers.length) return null;
  let wSum = 0;
  let dev = 0;
  let supply = 0;
  for (const { p, r } of peers) {
    const w = 1 / Math.max(1, Math.abs(p - position)) ** 1.5;
    wSum += w;
    dev += w * r.deviation;
    supply += w * r.supply;
  }
  dev /= wSum;
  const setpoint = median(peers.map((x) => x.r.setpoint));
  const interior = setpoint + SHRINK * dev;
  const spread = Math.sqrt(peers.reduce((s, x) => s + (x.r.deviation - dev) ** 2, 0) / peers.length);
  return Object.freeze({
    interior,
    setpoint,
    outdoor: median(peers.map((x) => x.r.outdoor)),
    supply: supply / wSum,
    deviation: interior - setpoint,
    absDeviation: Math.abs(interior - setpoint),
    band: Math.max(0.3, spread),
    from: peers.length,
    estimated: true,
  });
}

export function createVirtualSensors(tel, cars) {
  const measured = tel.instrumentedPositions;
  const eligible = new Set(
    cars.filter((c) => c.type !== "generator" && !measured.includes(c.position)).map((c) => c.position),
  );
  const cache = new Map();
  const peersAt = (i, skip) =>
    measured
      .filter((q) => q !== skip)
      .map((q) => ({ p: q, r: tel.reading(q, i) }))
      .filter((x) => x.r);

  function estimate(position, i) {
    if (!eligible.has(position)) return null;
    const key = `${position}:${i}`;
    if (!cache.has(key)) cache.set(key, estimateFrom(peersAt(i), position));
    return cache.get(key);
  }

  let check = null;
  function accuracy() {
    if (check) return check;
    let err = 0;
    let base = 0;
    let n = 0;
    for (let i = 0; i < tel.frameCount; i++) {
      for (const q of measured) {
        const truth = tel.reading(q, i);
        if (!truth) continue;
        const peers = peersAt(i, q);
        if (peers.length < 3) continue;
        const e = estimateFrom(peers, q);
        err += Math.abs(e.interior - truth.interior);
        base += Math.abs(e.setpoint - truth.interior);
        n += 1;
      }
    }
    check = n ? { mae: err / n, baseline: base / n, n } : null;
    return check;
  }

  return { estimate, accuracy, covers: (p) => eligible.has(p) };
}
