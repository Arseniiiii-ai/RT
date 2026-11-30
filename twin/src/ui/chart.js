import { THRESHOLD_C, MODEL_MAE_C, fmt } from "../domain/alerts.js";
import { sourceLabel } from "../domain/time.js";
import { t } from "../i18n.js";

/**
 * Deviation history of one car: measured line (broken at data gaps), the
 * threshold, and the 30-minute forecast drawn separately with its error band.
 */
export function deviationChart(telemetry, position, i) {
  const W = 340;
  const H = 132;
  const L = 30;
  const R = 12;
  const T = 12;
  const B = 22;
  const now = telemetry.frameMinutes(i);
  const windowMin = 360;
  const pts = [];
  let brokeAfter = false;
  for (let j = i; j >= 0; j--) {
    const m = telemetry.frameMinutes(j);
    if (now - m > windowMin) break;
    const r = telemetry.reading(position, j);
    if (!r) {
      // A missing row breaks the line, like a time gap does.
      if (pts.length) pts[0].gapBefore = true;
      brokeAfter = true;
      continue;
    }
    pts.unshift({ m, v: r.absDeviation, gapBefore: telemetry.gapBeforeMinutes(j) > 0 });
  }
  const reading = telemetry.reading(position, i);
  const f = reading.forecastAbsDeviation30m;
  const hasForecast = f != null;
  const maxV = Math.max(3, hasForecast ? f + MODEL_MAE_C : 0, ...pts.map((p) => p.v)) * 1.12;
  const x = (m) => L + ((m - (now - windowMin)) / (windowMin + 30)) * (W - L - R);
  const y = (v) => T + (1 - v / maxV) * (H - T - B);

  let path = "";
  pts.forEach((p, k) => {
    path += `${k === 0 || p.gapBefore ? "M" : "L"}${x(p.m).toFixed(1)} ${y(p.v).toFixed(1)} `;
  });
  const dots = pts
    .map(
      (p) =>
        `<circle cx="${x(p.m).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${p.v >= THRESHOLD_C ? 2.4 : 1.6}" class="${p.v >= THRESHOLD_C ? "c-hot" : "c-dot"}"/>`,
    )
    .join("");
  const firstGap = pts.findIndex((p) => p.gapBefore);
  const gapNote =
    pts.length < 3
      ? `<text x="${L + 6}" y="${T + 14}" class="c-note">${t("chart.gapnote")}</text>`
      : firstGap > 0
        ? `<line x1="${x(pts[firstGap].m) - 3}" x2="${x(pts[firstGap].m) - 3}" y1="${T}" y2="${H - B}" class="c-gap"/><text x="${x(pts[firstGap].m) - 6}" y="${T + 9}" text-anchor="end" class="c-note">${t("chart.gap")}</text>`
        : "";
  const xn = x(now);
  const xf = x(now + 30);
  const yt = y(THRESHOLD_C);
  const ticks = [0, 1, 2, 3, 4, 5, 6]
    .filter((v) => v <= maxV)
    .map((v) => `<text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end" class="c-axis">${v}</text>`)
    .join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("chart.aria")}">
    ${ticks}
    <text x="${L}" y="${H - 6}" class="c-axis">${t("chart.h6")}</text>
    <text x="${xn}" y="${H - 6}" text-anchor="middle" class="c-axis">${sourceLabel(telemetry.frameLabel(i)).split(" ")[1]}</text>
    <text x="${xf}" y="${H - 6}" text-anchor="middle" class="c-axis">+30</text>
    <rect x="${L}" y="${T}" width="${xn - L}" height="${yt - T}" class="c-zone"/>
    <line x1="${L}" x2="${W - R}" y1="${yt}" y2="${yt}" class="c-thr"/>
    <text x="${W - R}" y="${yt - 4}" text-anchor="end" class="c-thr-t">${t("chart.thr", { thr: fmt(THRESHOLD_C) })}</text>
    <line x1="${xn}" x2="${xn}" y1="${T}" y2="${H - B}" class="c-now"/>
    ${gapNote}
    <path d="${path}" class="c-line"/>
    ${dots}
    ${
      hasForecast
        ? `<rect x="${xf - 5}" y="${y(f + MODEL_MAE_C)}" width="10" height="${Math.max(2, y(Math.max(0, f - MODEL_MAE_C)) - y(f + MODEL_MAE_C))}" rx="3" class="c-band"/>
    <line x1="${xn}" y1="${y(reading.absDeviation)}" x2="${xf}" y2="${y(f)}" class="c-fc"/>
    <circle cx="${xf}" cy="${y(f)}" r="3.4" class="c-fdot"/>`
        : `<text x="${xf}" y="${T + 10}" text-anchor="end" class="c-note">${t("chart.noforecast")}</text>`
    }
  </svg>
  <div class="chart-legend"><span><i class="lg-m"></i>${t("chart.measured")}${brokeAfter ? t("chart.breaks") : ""}</span>${
    hasForecast ? `<span><i class="lg-f"></i>${t("chart.forecast", { mae: fmt(MODEL_MAE_C, 2) })}</span>` : ""
  }</div>`;
}
