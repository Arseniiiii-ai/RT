import { durationLabel, sourceLabel } from "./time.js";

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
  alert: { label: "Измерено превышение", icon: "!", rank: 3, color: "#ff5a5c", flagged: true },
  forecast: { label: "Прогноз превышения", icon: "↗", rank: 2, color: "#ffb02e", flagged: true },
  ok: { label: "В пределах порога", icon: "✓", rank: 1, color: "#3ddbc4", flagged: false },
  nodata: { label: "Нет телеметрии", icon: "∅", rank: 0, color: "#56646b", flagged: false },
};

export function statusOf(reading) {
  if (!reading) return "nodata";
  if (reading.absDeviation >= THRESHOLD_C) return "alert";
  if (reading.forecastAbsDeviation30m != null && reading.forecastAbsDeviation30m >= THRESHOLD_C) return "forecast";
  return "ok";
}

export const fmt = (value, digits = 1) =>
  value == null || Number.isNaN(value) ? "—" : Number(value).toFixed(digits).replace(".", ",");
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
      headline: "В этом шаге нет измерения",
      facts: [
        {
          kind: "gap",
          text: "Датчик за этой позицией закреплён, но в источнике нет строки на этот момент. RT показывает пропуск, а не последнее известное значение.",
        },
      ],
      hypotheses: [],
      action: { title: "Дождаться следующего измерения", text: "Если пропуски повторяются, проверить канал связи и бортовой регистратор." },
    };
  }
  if (!reading) {
    return {
      status,
      headline: "Датчики этой позиции не подключены",
      facts: [
        { kind: "gap", text: "Нет ни одного измерения. RT не подставляет значения и не строит прогноз без данных." },
      ],
      hypotheses: [],
      action: {
        title: "Подключить источник данных",
        text: "Нужен идентификатор вагона и поток климатической телеметрии. До этого позиция видна в составе, но не контролируется.",
      },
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
  const dir = warmer ? "теплее" : "холоднее";
  const facts = [];
  const hypotheses = [];

  facts.push({
    kind: "measured",
    text: `Салон ${fmtC(reading.interior)} при уставке ${fmtC(reading.setpoint)}: на ${fmtC(reading.absDeviation)} ${dir}. Порог интерфейса ${fmtC(THRESHOLD_C)}.`,
  });

  const supplyIsWarm = warmer && reading.supply >= reading.interior - 0.5;
  const supplyAbovePeers = reading.supply - peerSupply;
  if (supplyIsWarm) {
    facts.push({
      kind: "measured",
      text: `Подача воздуха ${fmtC(reading.supply)}, не холоднее салона. У ${peers.length} других вагонов с датчиками подача ${fmt(supplyMin)}…${fmtC(supplyMax)}.`,
    });
  } else if (Math.abs(supplyAbovePeers) >= 1.5) {
    facts.push({
      kind: "measured",
      text: `Подача воздуха ${fmtC(reading.supply)}, на ${fmtC(Math.abs(supplyAbovePeers))} ${supplyAbovePeers > 0 ? "теплее" : "холоднее"} медианы других вагонов (${fmtC(peerSupply)}).`,
    });
  } else {
    facts.push({
      kind: "measured",
      text: `Подача воздуха ${fmtC(reading.supply)}, близко к другим вагонам (медиана ${fmtC(peerSupply)}).`,
    });
  }

  const localOnly = peerAbs < THRESHOLD_C * 0.5;
  facts.push({
    kind: "measured",
    text: localOnly
      ? `У других вагонов медианное отклонение ${fmtC(peerAbs)}: отклонение локальное, общая погода его не объясняет.`
      : `У других вагонов медианное отклонение тоже заметное (${fmtC(peerAbs)}): возможен общий фактор.`,
  });
  facts.push({ kind: "measured", text: `Снаружи ${fmtC(reading.outdoor)}.` });

  if (status === "alert") {
    const run = currentRunMinutes(telemetry, position, i);
    facts.push({
      kind: "measured",
      text:
        run.minutes > telemetry.meta.stepMinutes
          ? `Превышение держится ${durationLabel(run.minutes)} подряд, с ${sourceLabel(run.startedAt)}${run.clippedByGap ? " (до этого пропуск в данных)" : ""}.`
          : `Единичный ${telemetry.meta.stepMinutes}-минутный интервал превышения.`,
    });
  }

  if (STATUS[status].flagged) {
    if (supplyIsWarm) {
      hypotheses.push("Охлаждение не выдаёт холодный воздух: проверить компрессор и конденсатор кондиционера.");
      hypotheses.push("Проверить датчик температуры подачи и положение заслонок.");
    } else if (!warmer) {
      hypotheses.push("Проверить регулирование: уставка, работа подогрева, клапаны наружного воздуха.");
      hypotheses.push("Проверить датчик температуры салона: единичное отклонение может быть ошибкой измерения.");
    } else {
      hypotheses.push("Проверить нагрузку и герметичность салона: двери, окна, число пассажиров.");
    }
  }

  const forecast = reading.forecastAbsDeviation30m;

  let headline;
  let action;
  if (status === "alert") {
    headline = supplyIsWarm
      ? `Салон ${signed(reading.deviation)} °C к уставке, подаётся тёплый воздух`
      : `Салон ${signed(reading.deviation)} °C к уставке`;
    action = {
      title: "Поручить проверку климатической установки",
      text: "Диспетчер фиксирует событие. Инженер подтверждает или отклоняет причину, результат идёт в историю ТОиР.",
    };
  } else if (status === "forecast") {
    headline = `Через 30 минут ожидается отклонение ${fmtC(forecast)}`;
    action = {
      title: "Усилить наблюдение",
      text: "Сравнить следующие измерения с прогнозом. Это ещё не подтверждённая неисправность.",
    };
  } else {
    headline = `Отклонение ${fmtC(reading.absDeviation)}, ниже порога`;
    action = { title: "Продолжать мониторинг", text: "Измеренное и прогнозное отклонение ниже выбранного порога." };
  }

  return {
    status,
    headline,
    facts,
    hypotheses,
    action,
  };
}
