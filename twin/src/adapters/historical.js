import { parseSourceTime } from "../domain/time.js";
import { t, L } from "../i18n.js";

const STEP = 10;

/**
 * TelemetrySource backed by the open NN4MSP dataset (Hitachi Rail STS).
 * Six real coaches of one NN4MSP vehicle are bound to six interface positions.
 * Other positions return null, so RT never fills missing sensors with numbers.
 * A bound position also returns null in steps where the source has no row.
 *
 * spec.positions maps source coach to interface position, e.g. {"1": 3}.
 * spec.forecast is true only for Train_3, the held-out test vehicle.
 */
export function createHistoricalTelemetry(operations, spec) {
  // A train either replays the held-out Train_3 test window (with forecast) or its own
  // real window of one NN4MSP vehicle (measurements only).
  const window = spec.window ? operations.windows[spec.window] : null;
  const frames = window ? window.frames : operations.frames;
  const vehicle = spec.vehicle;
  const positionToCoach = new Map(
    Object.entries(spec.positions).map(([coach, position]) => [Number(position), Number(coach)]),
  );
  const minutes = frames.map((frame) => parseSourceTime(frame.time));
  const rowAt = (i, coach) =>
    window || vehicle === "Train_3"
      ? frames[i].coaches[coach - 1]
      : (operations.other_vehicles?.[vehicle]?.[i]?.[coach - 1] ?? null);
  // Readings are immutable history, so build each one once.
  const readings = new Map();
  for (const [position, coach] of positionToCoach) {
    readings.set(
      position,
      frames.map((frame, i) => {
        const row = rowAt(i, coach);
        if (!row) return null;
        return Object.freeze({
          interior: row.interior,
          setpoint: row.setpoint,
          outdoor: row.outdoor,
          supply: row.supply,
          deviation: row.signed_error,
          absDeviation: row.abs_error,
          forecastAbsDeviation30m: spec.forecast ? (row.forecast_abs_error_30m ?? null) : null,
          measuredAt: frame.time,
        });
      }),
    );
  }

  return {
    meta: {
      kind: "historical-replay",
      name: "NN4MSP · Hitachi Rail STS",
      vehicle,
      window: spec.window ?? null,
      sourceUrl: operations.scenario.telemetry_source,
      isKtz: false,
      stepMinutes: STEP,
      yearHidden: true,
      forecast: Boolean(spec.forecast),
      get forecastNote() {
        if (spec.forecast) return t("forecast.train3");
        return spec.window ? t("forecast.window") : t("forecast.hidden", { vehicle });
      },
    },
    frameCount: frames.length,
    frameLabel: (i) => frames[i].time,
    frameMinutes: (i) => minutes[i],
    gapBeforeMinutes: (i) => (i > 0 ? Math.max(0, minutes[i] - minutes[i - 1] - STEP) : 0),
    instrumentedPositions: [...positionToCoach.keys()].sort((a, b) => a - b),
    binding: (position) =>
      positionToCoach.has(position) ? { source: "NN4MSP", vehicle, coach: positionToCoach.get(position) } : null,
    reading: (position, i) => readings.get(position)?.[i] ?? null,
  };
}

/** TelemetrySource for a train with no sensor stream: same replay steps, every reading null. */
export function createNoTelemetry(base) {
  return {
    meta: {
      ...base.meta,
      kind: "none",
      get name() {
        return t("telemetry.none");
      },
      vehicle: null,
      forecast: false,
      forecastNote: "",
    },
    frameCount: base.frameCount,
    frameLabel: base.frameLabel,
    frameMinutes: base.frameMinutes,
    gapBeforeMinutes: base.gapBeforeMinutes,
    instrumentedPositions: [],
    binding: () => null,
    reading: () => null,
  };
}

/** Local-time helpers: "YYYY-MM-DDTHH:MM" strings are treated as Asia/Almaty wall time. */
export const parseLocal = (s) =>
  Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16));
export function formatLocal(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return {
    date: `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}`,
    clock: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`,
    iso: d.toISOString().slice(0, 16),
  };
}

/**
 * PositionSource for one scheduled run: progress from timetable, not GPS.
 * at(ms) returns {state: before|running|arrived, progress}.
 */
export function createScheduledPosition({ depart, arrive }) {
  const t0 = parseLocal(depart);
  const t1 = parseLocal(arrive);
  return {
    meta: {
      kind: "timetable",
      isGps: false,
      label: "Позиция по расписанию · не GPS",
      depart,
      arrive,
      minutes: (t1 - t0) / 60000,
    },
    at(ms) {
      if (ms < t0) return { state: "before", progress: 0 };
      if (ms > t1) return { state: "arrived", progress: 1 };
      return { state: "running", progress: (ms - t0) / (t1 - t0) };
    },
  };
}

/**
 * ConsistSource from the train spec. Published types are used when known,
 * otherwise positions are a labelled interface scenario.
 */
export function createConsist(spec) {
  const c = spec.consist;
  const types = c.types ?? Array.from({ length: c.count }, () => "scenario");
  return {
    meta: {
      kind: c.kind,
      verified: c.kind !== "scenario",
      get label() {
        return L(c.note);
      },
      source: c.source ?? null,
    },
    cars: () =>
      types.map((type, i) => ({
        position: i + 1,
        label: String(i + 1).padStart(2, "0"),
        type,
        women: c.women_car === i + 1,
      })),
  };
}
