import { durationLabel, sourceLabel } from "./time.js";
import { t, decimal } from "../i18n.js";

/**
 * Alert rules shown in the interface. The 2 °C threshold is an illustrative
 * comfort rule, not a KTZ standard and not a failure label.
 */
export const THRESHOLD_C = 2.0;
/** Held-out MAE of the 30-minute forecast (third train, 1 278 points). */
export const MODEL_MAE_C = 0.3404;
export const BASELINE_MAE_C = 0.3837;

/** One definition of each status: label, icon, priority and colour (3D, canvas and CSS use the same hex). */
export const STATUS = {
  alert: { icon: "!", rank: 3, color: "#ff5a5c", flagged: true, get label() { return t("status.alert"); } },
  forecast: { icon: "↗", rank: 2, color: "#ffb02e", flagged: true, get label() { return t("status.forecast"); } },
  ok: { icon: "✓", rank: 1, color: "#3ddbc4", flagged: false, get label() { return t("status.ok"); } },
  estimate: { icon: "≈", rank: 0, color: "#6fb3c2", flagged: false, get label() { return t("status.estimate"); } },
  nodata: { icon: "∅", rank: 0, color: "#56646b", flagged: false, get label() { return t("status.nodata"); } },
};

export function statusOf(reading) {
  if (!reading) return "nodata";
  if (reading.absDeviation >= THRESHOLD_C) return "alert";
  if (reading.forecastAbsDeviation30m != null && reading.forecastAbsDeviation30m >= THRESHOLD_C) return "forecast";
  return "ok";
}

export const fmt = (value, digits = 1) =>
  value == null || Number.isNaN(value) ? "—" : Number(value).toFixed(digits).replace(".", decimal());
export const fmtC = (value, digits = 1) => `${fmt(value, digits)} °C`;
export const signed = (value, digits = 1) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${fmt(Math.abs(value), digits)}`;

const median = (values) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/** All frames where this position had a measured exceedance. */
function exceedanceFrames(telemetry, position) {
  if (!telemetry.binding(position)) return [];
  const out = [];
  for (let i = 0; i < telemetry.frameCount; i++) {
    if ((telemetry.reading(position, i)?.absDeviation ?? 0) >= THRESHOLD_C) out.push(i);
  }
  return out;
}

/** Duration covered by frames start..end, using the source step. */
const spanMinutes = (telemetry, start, end) =>
  telemetry.frameMinutes(end) - telemetry.frameMinutes(start) + telemetry.meta.stepMinutes;

/** Group exceedance frames into runs of contiguous measurements. */
export function exceedanceRuns(telemetry, position) {
  const frames = exceedanceFrames(telemetry, position);
  const runs = [];
  for (const i of frames) {
    const last = runs[runs.length - 1];
    if (last && last.end === i - 1 && telemetry.gapBeforeMinutes(i) === 0) last.end = i;
    else runs.push({ start: i, end: i });
  }
  return runs.map((run) => {
    let peak = run.start;
    for (let i = run.start; i <= run.end; i++) {
      if (telemetry.reading(position, i).absDeviation > telemetry.reading(position, peak).absDeviation) peak = i;
    }
    return { ...run, peak, minutes: spanMinutes(telemetry, run.start, run.end), peakReading: telemetry.reading(position, peak) };
  });
}

/** How long the current exceedance has lasted, counting only contiguous measurements. */
function currentRunMinutes(telemetry, position, i) {
  let start = i;
  while (
    start > 0 &&
    telemetry.gapBeforeMinutes(start) === 0 &&
    (telemetry.reading(position, start - 1)?.absDeviation ?? 0) >= THRESHOLD_C
  )
    start -= 1;
  return {
    minutes: spanMinutes(telemetry, start, i),
    startedAt: telemetry.frameLabel(start),
    clippedByGap: start > 0 && telemetry.gapBeforeMinutes(start) > 0,
  };
}

/**
 * Explain why a car has its status, using only measured values and the model
 * output. Facts are measurements. Hypotheses are labelled as such and are for
 * the engineer to confirm or reject.
 */
export function explain(telemetry, position, i) {
  const reading = telemetry.reading(position, i);
  const status = statusOf(reading);
  if (!reading && telemetry.binding(position)) {
    return {
      status,
      headline: t("ex.gap.head"),
      facts: [{ kind: "gap", text: t("ex.gap.fact") }],
      hypotheses: [],
      action: { title: t("ex.gap.action"), text: t("ex.gap.action.text") },
    };
  }
  if (!reading) {
    return {
      status,
      headline: t("ex.none.head"),
      facts: [{ kind: "gap", text: t("ex.none.fact") }],
      hypotheses: [],
      action: { title: t("ex.none.action"), text: t("ex.none.action.text") },
    };
  }

  const peers = telemetry.instrumentedPositions
    .filter((p) => p !== position)
    .map((p) => telemetry.reading(p, i))
    .filter(Boolean);
  const peerSupply = median(peers.map((p) => p.supply));
  const peerAbs = median(peers.map((p) => p.absDeviation));
  const supplyMin = Math.min(...peers.map((p) => p.supply));
  const supplyMax = Math.max(...peers.map((p) => p.supply));
  const warmer = reading.deviation > 0;
  const dir = warmer ? t("ex.warmer") : t("ex.colder");
  const facts = [];
  const hypotheses = [];

  facts.push({
    kind: "measured",
    text: t("ex.cabin", {
      interior: fmtC(reading.interior),
      setpoint: fmtC(reading.setpoint),
      abs: fmtC(reading.absDeviation),
      dir,
      thr: fmtC(THRESHOLD_C),
    }),
  });

  const supplyIsWarm = warmer && reading.supply >= reading.interior - 0.5;
  const supplyAbovePeers = reading.supply - peerSupply;
  if (supplyIsWarm) {
    facts.push({
      kind: "measured",
      text: t("ex.supply.warm", { supply: fmtC(reading.supply), n: peers.length, min: fmt(supplyMin), max: fmtC(supplyMax) }),
    });
  } else if (Math.abs(supplyAbovePeers) >= 1.5) {
    facts.push({
      kind: "measured",
      text: t("ex.supply.peer", {
        supply: fmtC(reading.supply),
        d: fmtC(Math.abs(supplyAbovePeers)),
        dir: supplyAbovePeers > 0 ? t("ex.warmer") : t("ex.colder"),
        peer: fmtC(peerSupply),
      }),
    });
  } else {
    facts.push({
      kind: "measured",
      text: t("ex.supply.near", { supply: fmtC(reading.supply), peer: fmtC(peerSupply) }),
    });
  }

  const localOnly = peerAbs < THRESHOLD_C * 0.5;
  facts.push({
    kind: "measured",
    text: t(localOnly ? "ex.local" : "ex.common", { peer: fmtC(peerAbs) }),
  });
  facts.push({ kind: "measured", text: t("ex.outdoor", { t: fmtC(reading.outdoor) }) });

  if (status === "alert") {
    const run = currentRunMinutes(telemetry, position, i);
    facts.push({
      kind: "measured",
      text:
        run.minutes > telemetry.meta.stepMinutes
          ? t("ex.run", {
              dur: durationLabel(run.minutes),
              start: sourceLabel(run.startedAt),
              clip: run.clippedByGap ? t("ex.run.clip") : "",
            })
          : t("ex.single", { step: telemetry.meta.stepMinutes }),
    });
  }

  if (STATUS[status].flagged) {
    if (supplyIsWarm) {
      hypotheses.push(t("ex.hyp.cooling"));
      hypotheses.push(t("ex.hyp.dampers"));
    } else if (!warmer) {
      hypotheses.push(t("ex.hyp.control"));
      hypotheses.push(t("ex.hyp.sensor"));
    } else {
      hypotheses.push(t("ex.hyp.load"));
    }
  }

  const forecast = reading.forecastAbsDeviation30m;

  let headline;
  let action;
  if (status === "alert") {
    headline = t(supplyIsWarm ? "ex.head.alert.warm" : "ex.head.alert", { dev: signed(reading.deviation) });
    action = { title: t("ex.act.alert"), text: t("ex.act.alert.text") };
  } else if (status === "forecast") {
    headline = t("ex.head.forecast", { f: fmtC(forecast) });
    action = { title: t("ex.act.forecast"), text: t("ex.act.forecast.text") };
  } else {
    headline = t("ex.head.ok", { abs: fmtC(reading.absDeviation) });
    action = { title: t("ex.act.ok"), text: t("ex.act.ok.text") };
  }

  return {
    status,
    headline,
    facts,
    hypotheses,
    action,
  };
}
