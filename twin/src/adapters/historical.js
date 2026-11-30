import { parseSourceTime } from "../domain/time.js";

/**
 * TelemetrySource backed by the open NN4MSP dataset (Hitachi Rail STS).
 * Six real coaches of Train_3 are bound to six interface positions. Every
 * other position returns null, so RT never fills missing sensors with numbers.
 */
export function createHistoricalTelemetry(operations) {
  const frames = operations.frames;
  const scenario = operations.scenario;
  const positionToCoach = new Map(
    Object.entries(scenario.source_coach_to_position).map(([coach, position]) => [Number(position), Number(coach)]),
  );
  const minutes = frames.map((frame) => parseSourceTime(frame.time));
  const STEP = 10;

  // Readings are immutable history, so build each one once (213 frames x 6 coaches).
  const readings = new Map();
  for (const [position, coach] of positionToCoach) {
    readings.set(
      position,
      frames.map((frame) => {
        const row = frame.coaches[coach - 1];
        return Object.freeze({
          interior: row.interior,
          setpoint: row.setpoint,
          outdoor: row.outdoor,
          supply: row.supply,
          deviation: row.signed_error,
          absDeviation: row.abs_error,
          forecastAbsDeviation30m: row.forecast_abs_error_30m,
          measuredAt: frame.time,
        });
      }),
    );
  }
  const reading = (position, i) => readings.get(position)?.[i] ?? null;

  return {
    meta: {
      kind: "historical-replay",
      name: "NN4MSP · Hitachi Rail STS",
      sourceUrl: scenario.telemetry_source,
      isKtz: false,
      stepMinutes: STEP,
      yearHidden: true,
    },
    frameCount: frames.length,
    frameLabel: (i) => frames[i].time,
    frameMinutes: (i) => minutes[i],
    gapBeforeMinutes: (i) => (i > 0 ? Math.max(0, minutes[i] - minutes[i - 1] - STEP) : 0),
    instrumentedPositions: [...positionToCoach.keys()].sort((a, b) => a - b),
    binding: (position) =>
      positionToCoach.has(position)
        ? { source: "NN4MSP", vehicle: "Train_3", coach: positionToCoach.get(position) }
        : null,
    reading,
  };
}

/** PositionSource: accelerated replay along a schematic line. Not GPS. */
export function createScenarioPosition({ departure = "13:10", durationMinutes = 19 * 60 + 20 } = {}) {
  const [h, m] = departure.split(":").map(Number);
  const start = h * 60 + m;
  return {
    meta: { kind: "scenario-replay", isGps: false, label: "Схема движения · ускоренный replay · не GPS" },
    at(progress) {
      const total = start + Math.max(0, Math.min(1, progress)) * durationMinutes;
      const dayOffset = Math.floor(total / 1440);
      const inDay = total % 1440;
      const clock = `${String(Math.floor(inDay / 60)).padStart(2, "0")}:${String(Math.floor(inDay % 60)).padStart(2, "0")}`;
      return { progress, clock, dayOffset };
    },
  };
}

/** ConsistSource: 24 positions chosen for the interface, not a verified consist. */
export function createScenarioConsist(count = 24) {
  return {
    meta: {
      kind: "interface-scenario",
      verified: false,
      label: `Состав из ${count} позиций: сценарий интерфейса, не подтверждённая составность`,
    },
    cars: () => Array.from({ length: count }, (_, i) => ({ position: i + 1, label: String(i + 1).padStart(2, "0") })),
  };
}
