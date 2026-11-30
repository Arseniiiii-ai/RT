import { THRESHOLD_C, statusOf } from "./alerts.js";

/**
 * Fleet layer for case 1.2: state of every car, risk ranking by node and a
 * plan for the next block of new cars.
 *
 * Only one input is measured: the air-conditioning index of cars that carry a
 * NN4MSP replay stream. Everything else (build year, mileage, heating, bogie,
 * doors, detachments, load, revenue) is a seeded scenario and is labelled so
 * in the interface. A KTZ pilot replaces the scenario with the car registry,
 * repair and detachment history and route revenue.
 */
export const NODES = ["hvac", "heating", "bogie", "doors"];
export const NODE_ICON = { hvac: "❄", heating: "♨", bogie: "⚙", doors: "⇿" };
export const BLOCK = 16;
export const RISK_HIGH = 70;
export const RISK_MID = 45;

/** Build years by rolling stock: Stadler and RWS are new (2024 to 2026), Talgo is older. Scenario. */
const YEARS = { charme: [2024, 2026], rws: [2025, 2026], talgo: [2013, 2019] };
const SCENARIO_YEAR = 2026.9;

/** Small deterministic generator so the scenario is the same on every machine. */
function seeded(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
export const riskLevel = (v) => (v >= RISK_HIGH ? "high" : v >= RISK_MID ? "mid" : "low");

/** Window of the replay used for the measured air-conditioning index: last 3 hours of the source. */
const WINDOW = 18;

function measuredHvac(tel, position, frame) {
  let worst = 0;
  let hot = 0;
  let seen = 0;
  for (let i = Math.max(0, frame - WINDOW + 1); i <= frame; i++) {
    const r = tel.reading(position, i);
    if (!r) continue;
    seen += 1;
    worst = Math.max(worst, r.absDeviation, r.forecastAbsDeviation30m ?? 0);
    if (statusOf(r) === "alert") hot += 1;
  }
  if (!seen) return null;
  let value = 30 * (worst / THRESHOLD_C) + 40 * (hot / seen);
  // A measured exceedance right now always outranks scenario indices.
  const now = tel.reading(position, frame);
  const st = statusOf(now);
  if (st === "alert") value = Math.max(value, 80 + 8 * (now.absDeviation - THRESHOLD_C));
  else if (st === "forecast") value = Math.max(value, 62);
  return Math.round(clamp(value));
}

export function createFleet(trains) {
  const cars = [];
  const routes = new Map();
  for (const t of trains) {
    const rand = seeded(`train-${t.id}`);
    const [y0, y1] = YEARS[t.spec.stock] ?? [2018, 2024];
    // Daily mileage from the published timetable: route length times frequency.
    // It assumes one trainset per direction in rotation, which is not published.
    const kmPerDay = Math.round(t.route.km * (t.spec.frequency === "daily" ? 1 : 0.5));
    const pair = t.spec.pair ?? t.spec.number;
    if (!routes.has(pair))
      routes.set(pair, {
        pair,
        trains: [],
        stock: t.spec.stock,
        km: t.route.km,
        frequency: t.spec.frequency,
        cars: [],
      });
    routes.get(pair).trains.push(t);
    for (const car of t.consist.cars()) {
      const r = seeded(`car-${t.id}-${car.position}`);
      const year = Math.round(y0 + (y1 - y0) * r());
      const age = Math.max(0.3, SCENARIO_YEAR - year - r() * 0.5);
      const mileage = Math.round(age * 365 * kmPerDay * (0.78 + 0.2 * r()));
      const wear = clamp(age / 14, 0, 1);
      const heavy = clamp(mileage / 2.4e6, 0, 1);
      const scenario = {
        hvac: Math.round(clamp(8 + 36 * wear + 26 * r() * r())),
        heating: Math.round(clamp(12 + 36 * wear + 10 * heavy + 34 * r() * r() * r())),
        bogie: Math.round(clamp(8 + 44 * heavy + 30 * r() * r() * r())),
        doors: Math.round(clamp(6 + 26 * wear + 40 * r() * r() * r())),
      };
      if (car.type === "generator") scenario.hvac = Math.round(scenario.hvac * 0.5);
      const entry = {
        key: `${t.id}-${car.position}`,
        trainId: t.id,
        number: t.spec.number,
        pair,
        stock: t.spec.stock,
        position: car.position,
        label: car.label,
        type: car.type,
        year,
        age,
        mileage,
        kmPerDay,
        scenario,
        detachments12m: Math.floor(r() * r() * (1 + 3 * wear)),
        measured: t.telemetry.binding(car.position) != null,
        tel: t.telemetry,
      };
      cars.push(entry);
      routes.get(pair).cars.push(entry);
    }
    // Scenario route economics: load factor and revenue index per car-km (0..1).
    const route = routes.get(pair);
    route.load ??= Math.round(68 + 28 * rand());
    route.revenue ??= Math.round(40 + 60 * rand()) / 100;
  }

  /** Node indices of one car at a replay frame: hvac is measured where a stream exists. */
  function nodesOf(car, frame) {
    const hvac = car.measured ? measuredHvac(car.tel, car.position, frame) : null;
    return {
      hvac: { value: hvac ?? car.scenario.hvac, measured: hvac != null },
      heating: { value: car.scenario.heating, measured: false },
      bogie: { value: car.scenario.bogie, measured: false },
      doors: { value: car.scenario.doors, measured: false },
    };
  }

  function snapshot(frame) {
    return cars.map((car) => {
      const nodes = nodesOf(car, frame);
      const top = NODES.reduce((a, b) => (nodes[b].value > nodes[a].value ? b : a), "hvac");
      return { ...car, nodes, top, risk: nodes[top].value };
    });
  }

  function ranking(frame, node = "all") {
    const list = snapshot(frame);
    const score = (c) => (node === "all" ? c.risk : c.nodes[node].value);
    return list.sort(
      (a, b) => score(b) - score(a) || (b.nodes.hvac.measured ? 1 : 0) - (a.nodes.hvac.measured ? 1 : 0),
    );
  }

  /** Fleet KPIs. Readiness counts cars above the high-risk line as candidates for detachment. */
  function kpis(frame) {
    const list = snapshot(frame);
    const high = list.filter((c) => c.risk >= RISK_HIGH).length;
    const measured = list.filter((c) => c.measured).length;
    return {
      total: list.length,
      high,
      readiness: (100 * (list.length - high)) / list.length,
      detachments: list.reduce((s, c) => s + c.detachments12m, 0),
      kmPerDay: Math.round(list.reduce((s, c) => s + c.kmPerDay, 0) / list.length),
      measured,
    };
  }

  /**
   * Plan for new cars: each route gets a priority score from fleet age, current
   * risk and demand times revenue. Blocks of 16 cars go to the best routes, at
   * most one block per route per delivery. Weights are shown in the interface.
   */
  const WEIGHTS = { age: 0.35, risk: 0.35, demand: 0.3 };
  function plan(frame, newCars) {
    const snap = new Map(snapshot(frame).map((c) => [c.key, c]));
    const rows = [...routes.values()].map((route) => {
      const list = route.cars.map((c) => snap.get(c.key));
      const age = list.reduce((s, c) => s + c.age, 0) / list.length;
      const risk = list.reduce((s, c) => s + c.risk, 0) / list.length;
      const high = list.filter((c) => c.risk >= RISK_HIGH).length;
      const demand = (route.load / 100) * route.revenue;
      const parts = {
        age: clamp(age / 12, 0, 1),
        risk: clamp(risk / 80, 0, 1),
        demand: clamp(demand / 0.9, 0, 1),
      };
      const score = Math.round(
        100 * (WEIGHTS.age * parts.age + WEIGHTS.risk * parts.risk + WEIGHTS.demand * parts.demand),
      );
      return { ...route, age, risk, high, demand, parts, score, carsInService: list.length, blocks: 0 };
    });
    rows.sort((a, b) => b.score - a.score);
    let left = Math.floor(newCars / BLOCK);
    for (const row of rows) {
      if (!left) break;
      row.blocks = 1;
      left -= 1;
    }
    return { rows, weights: WEIGHTS, leftover: left };
  }

  return { cars, routes: [...routes.values()], snapshot, ranking, kpis, plan, nodesOf };
}

/** Economics with explicit assumptions: nothing here is a KTZ figure. */
export function economics({ detachments, share, cost, rtCost }) {
  const prevented = detachments * (share / 100);
  const saved = prevented * cost;
  return {
    prevented,
    saved,
    net: saved - rtCost,
    breakEven: cost > 0 ? rtCost / cost : Infinity,
  };
}
