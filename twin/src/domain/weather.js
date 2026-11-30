import { parseLocal } from "../adapters/historical.js";
import { fmt } from "./alerts.js";
import { t } from "../i18n.js";

/**
 * Weather from Open-Meteo, hourly per station (Asia/Almaty time).
 * Two sources are bundled: the forecast retrieved at build time and the
 * ERA5 archive for the March 2026 blizzard, overlaid on the same timetable.
 */
export const WEATHER_MODES = {
  now: {
    get label() {
      return t("wxmode.now");
    },
    get long() {
      return t("wxmode.now.long");
    },
    dayShift: 0,
  },
  blizzard_2026_03: {
    get label() {
      return t("wxmode.blizzard.tab");
    },
    get long() {
      return t("wxmode.blizzard.long");
    },
    dayShift: Math.round((parseLocal("2026-03-10T00:00") - parseLocal("2026-11-30T00:00")) / 86400000),
    source:
      "https://rail-news.kz/ru/passenger-transportation/23182-qtz-tas-zoldardyn-zabyluyna-bailanysty-390-zolausyny-poiyzben-zetkizdi.html",
  },
};

/**
 * Interface rules, not KTZ standards. Gust 20 m/s follows the wind limit
 * reported for the Dostyk / Alashankou crossing, heat follows KTZ statements
 * about speed limits in hot weather.
 */
export const WEATHER_RULES = [
  {
    id: "storm",
    level: 2,
    test: (w) => w.gust >= 20,
    text: (w) => t("rule.gusts", { g: fmt(w.gust, 0) }),
  },
  {
    id: "blizzard",
    level: 2,
    test: (w) => w.snow >= 0.3 && w.gust >= 12,
    text: (w) => `${fmt(w.snow, 1)} ${t("unit.cmh")}, ${t("rule.gusts", { g: fmt(w.gust, 0) })}`,
  },
  {
    id: "frost",
    level: 1,
    test: (w) => w.t <= -25,
    text: (w) => `${fmt(w.t, 0)} °C`,
  },
  {
    id: "heat",
    level: 2,
    test: (w) => w.t >= 35,
    text: (w) => `${fmt(w.t, 0)} °C`,
  },
  {
    id: "snow",
    level: 1,
    test: (w) => w.snow >= 0.1 && w.gust < 12,
    text: (w) => `${fmt(w.snow, 1)} ${t("unit.cmh")}`,
  },
  {
    id: "wind",
    level: 1,
    test: (w) => w.gust >= 15 && w.gust < 20,
    text: (w) => t("rule.gusts", { g: fmt(w.gust, 0) }),
  },
];

export function createWeather(network) {
  const sets = network.weather;
  const byId = new Map(network.stations.map((s) => [s.id, s]));

  function at(mode, stationId, ms) {
    const set = sets[mode];
    const series = set?.stations[stationId];
    if (!series) return null;
    const shifted = ms + WEATHER_MODES[mode].dayShift * 86400000;
    const first = parseLocal(set.times[0]);
    const i = Math.round((shifted - first) / 3600000);
    if (i < 0 || i >= set.times.length || series.t[i] == null) return null;
    return {
      station: byId.get(stationId),
      time: set.times[i],
      t: series.t[i],
      wind: series.wind[i] ?? 0,
      gust: series.gust[i] ?? 0,
      snow: series.snow[i] ?? 0,
      code: series.code[i],
    };
  }

  function risks(w) {
    if (!w) return [];
    return WEATHER_RULES.filter((rule) => rule.test(w)).map((rule) => ({
      id: rule.id,
      level: rule.level,
      label: t(`rule.${rule.id}`),
      text: rule.text(w),
    }));
  }

  /** Worst weather along a whole route for the given time (each station at that hour). */
  function along(mode, route, ms) {
    const points = route.stations.map((s) => ({ s, w: at(mode, s.id, ms) })).filter((x) => x.w);
    const flagged = points.map((p) => ({ ...p, risks: risks(p.w) })).filter((p) => p.risks.length);
    return flagged.sort((a, b) => Math.max(...b.risks.map((r) => r.level)) - Math.max(...a.risks.map((r) => r.level)));
  }

  return {
    modes: WEATHER_MODES,
    retrieved: sets.now?.retrieved_utc,
    at,
    risks,
    along,
    stations: network.stations,
  };
}
