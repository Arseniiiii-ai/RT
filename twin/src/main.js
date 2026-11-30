import { createSources } from "./config.js";
import { formatLocal } from "./adapters/historical.js";
import {
  STATUS,
  THRESHOLD_C,
  MODEL_MAE_C,
  BASELINE_MAE_C,
  statusOf,
  explain,
  exceedanceRuns,
  fmt,
  fmtC,
  signed,
} from "./domain/alerts.js";
import { sourceLabel, durationLabel } from "./domain/time.js";
import { WEATHER_MODES } from "./domain/weather.js";
import { deviationChart } from "./ui/chart.js";

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const pad = (n) => String(n).padStart(2, "0");
const PLURAL_RU = new Intl.PluralRules("ru");
const plural = (n, one, few, many) => ({ one, few, many })[PLURAL_RU.select(n)] ?? many;

const data = JSON.parse($("rt-data").textContent);
const sources = createSources(data);
const { trains: TRAINS, clock, maintenance, weather } = sources;
const TRAIN = new Map(TRAINS.map((t) => [t.id, t]));
const N = sources.primary.telemetry.frameCount;
const DEBUG = new URLSearchParams(location.search).has("debug");
const STEP_SECONDS = 1.4;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const TYPE_LABEL = {
  kupe: "купе · 40 мест",
  platskart: "плацкарт · 56–58 мест",
  staff: "штабной",
  generator: "вагон-электростанция",
  restaurant: "вагон-ресторан",
  prm: "для маломобильных · 18 мест",
  scenario: "тип не опубликован",
};
const SUN = { now: [8.8, 16.9], blizzard_2026_03: [7.4, 19.0] };

/** Per-train derived data, built once per train on first use. */
const ctxCache = new Map();
function ctx(id) {
  if (ctxCache.has(id)) return ctxCache.get(id);
  const t = TRAIN.get(id);
  const tel = t.telemetry;
  const cars = t.consist.cars();
  const c = {
    t,
    tel,
    cars,
    positions: cars.map((x) => x.position),
    label: new Map(cars.map((x) => [x.position, x.label])),
    car: new Map(cars.map((x) => [x.position, x])),
    runs: new Map(),
    worstAt: Array.from({ length: N }, (_, i) =>
      tel.instrumentedPositions
        .map((p) => statusOf(tel.reading(p, i)))
        .reduce((worst, st) => (STATUS[st].rank > STATUS[worst].rank ? st : worst), "ok"),
    ),
  };
  ctxCache.set(id, c);
  return c;
}
const telemetryTrains = TRAINS.filter((t) => t.telemetry.instrumentedPositions.length);

const state = {
  t: 14,
  frame: -1,
  playing: true,
  speed: 1,
  trainId: sources.primary.id,
  selected: 3,
  view: "network",
  tab: "trains",
  weatherMode: "now",
  userCamera: false,
  hourKey: "",
};
const C = () => ctx(state.trainId);
const NOT_SENT = maintenance.meta.sendsToKtz ? "" : " В демо не передаётся.";

let explainCache = new Map();
const explainAt = (id, p, i) => {
  const key = `${id}:${p}`;
  if (!explainCache.has(key)) explainCache.set(key, explain(ctx(id).tel, p, i));
  return explainCache.get(key);
};
const runsOf = (id, p) => {
  const c = ctx(id);
  if (!c.runs.has(p)) c.runs.set(p, exceedanceRuns(c.tel, p));
  return c.runs.get(p);
};
const statusesAt = (id, i) => {
  const c = ctx(id);
  return new Map(c.positions.map((p) => [p, statusOf(c.tel.reading(p, i))]));
};
const flaggedAt = (id, i, statuses = statusesAt(id, i)) => {
  const c = ctx(id);
  return c.positions
    .filter((p) => STATUS[statuses.get(p)].flagged)
    .map((p) => ({ id, p, st: statuses.get(p), r: c.tel.reading(p, i) }))
    .sort((a, b) => STATUS[b.st].rank - STATUS[a.st].rank || b.r.absDeviation - a.r.absDeviation);
};

// ---------- time, runs and weather ----------
const nowMs = () => clock.at(state.t / (N - 1));
function runOf(id, ms = nowMs()) {
  const t = TRAIN.get(id);
  return { ...t.position.at(ms), meta: t.position.meta };
}
/** Station of this train's route closest to its current position, for weather. */
function stationAtTrain(id, ms = nowMs()) {
  const t = TRAIN.get(id);
  const km = runOf(id, ms).progress * t.route.km;
  let best = 0;
  t.route.via_km.forEach((v, k) => {
    if (Math.abs(v - km) < Math.abs(t.route.via_km[best] - km)) best = k;
  });
  return weather.stations.find((s) => s.id === t.spec.via[best]);
}
function weatherAtTrain(id, ms = nowMs()) {
  const station = stationAtTrain(id, ms);
  const w = station ? weather.at(state.weatherMode, station.id, ms) : null;
  return { station, w, risks: weather.risks(w) };
}
function daylight(ms) {
  const d = new Date(ms + WEATHER_MODES[state.weatherMode].dayShift * 86400000);
  const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  const [rise, set] = SUN[state.weatherMode];
  const s = (a, b, v) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  return s(rise - 0.8, rise + 0.8, h) * (1 - s(set - 0.8, set + 0.8, h));
}

// ---------- 3D stage ----------
let stage = null;
function trainTag(id) {
  const t = TRAIN.get(id);
  const run = runOf(id);
  const alerts = telemetryTrains.includes(t) ? flaggedAt(id, state.frame).filter((f) => f.st === "alert").length : 0;
  const wx = weatherAtTrain(id).risks;
  const badges = `${alerts ? `<em class="tg-alert">! ${alerts}</em>` : ""}${wx.length ? `<em class="tg-wx">${wx[0].label}</em>` : ""}`;
  return {
    html: `<b>${t.spec.number}</b><span>${esc(t.stock.label)}${run.state !== "running" ? " · стоит" : ""}</span>${badges}`,
    className: `train-tag${id === state.trainId ? " sel" : ""}${alerts ? " has-alert" : ""}`,
  };
}

async function bootStage() {
  try {
    const { createStage } = await import("./scene/stage.js");
    // Let the HUD paint before the terrain is generated (timeout covers background tabs).
    await new Promise((resolve) => {
      requestAnimationFrame(resolve);
      setTimeout(resolve, 60);
    });
    stage = createStage({
      canvas: $("scene"),
      labelsEl: $("labels"),
      network: sources.network,
      trains: TRAINS.map((t) => ({
        id: t.id,
        coords: t.route.coords,
        via: t.spec.via,
        cars: ctx(t.id).cars,
        style: t.spec.stock,
        hasTelemetry: t.telemetry.instrumentedPositions.length > 0,
        tag: `<b>${t.spec.number}</b>`,
      })),
      reducedMotion,
      debug: DEBUG,
      onPick: (id, p) => {
        if (id !== state.trainId) selectTrain(id, { fly: p == null });
        if (p != null) selectCar(p, { fly: true });
      },
      onUserCamera: () => {
        state.userCamera = true;
      },
    });
    stage.selectTrain(state.trainId);
    stage.select(state.selected);
    stage.setView("network", { instant: true });
    updatePositions(true);
    stage.start();
    updateInsets();
    window.addEventListener("resize", updateInsets);
    renderFrame(true);
    document.body.classList.add("has-3d");
    if (!reducedMotion) {
      setTimeout(() => {
        if (!state.userCamera && state.view === "network") setView("train");
      }, 2600);
    }
  } catch (error) {
    console.error(error);
    $("fallback").hidden = false;
  }
}

function updateInsets() {
  if (!stage) return;
  const desktop = window.innerWidth > 900;
  const open = document.body.classList.contains("car-open");
  const left = desktop ? document.querySelector(".alerts").offsetWidth + 16 : 0;
  stage.setInsets(left, desktop ? (open ? $("carPanel").offsetWidth + 12 : 52) : 0);
}

/** Train positions from the timetable at the scenario time. Runs every animation frame. */
function updatePositions(force = false) {
  if (!stage) return;
  const ms = nowMs();
  for (const t of TRAINS) {
    const run = runOf(t.id, ms);
    stage.setTrainState(t.id, { progress: run.progress, running: run.state === "running" || t.id === state.trainId });
  }
  const hourKey = `${state.weatherMode}|${Math.floor(ms / 3600000)}`;
  if (hourKey !== state.hourKey || force) {
    state.hourKey = hourKey;
    renderWeather(ms);
  }
}

// ---------- rendering ----------
function renderFrame(force = false) {
  const i = Math.min(N - 1, Math.floor(state.t));
  if (i === state.frame && !force) return;
  state.frame = i;
  explainCache = new Map();

  // Network-wide alarm count (trains with telemetry only).
  const all = telemetryTrains.flatMap((t) => flaggedAt(t.id, i));
  const alerts = all.filter((f) => f.st === "alert").length;
  const forecasts = all.filter((f) => f.st === "forecast").length;
  $("alarmCount").textContent = alerts;
  $("alarmWord").textContent = plural(alerts, "тревога", "тревоги", "тревог");
  $("alarmSub").textContent = forecasts
    ? `+ ${forecasts} ${plural(forecasts, "прогноз", "прогноза", "прогнозов")}`
    : "в сети";
  $("alarmPill").classList.toggle("calm", alerts === 0);

  if (stage) {
    for (const t of telemetryTrains) {
      const c = ctx(t.id);
      const statuses = statusesAt(t.id, i);
      for (const p of c.positions) {
        const st = statuses.get(p);
        stage.setStatus(t.id, p, st);
        const r = c.tel.reading(p, i);
        stage.setAlertLabel(
          t.id,
          p,
          st === "alert"
            ? `<b>! ${t.spec.number} · ${c.label.get(p)}</b><span>${signed(r.deviation)} °C к уставке</span>`
            : st === "forecast"
              ? `<b>↗ ${t.spec.number} · ${c.label.get(p)}</b><span>прогноз ${fmt(r.forecastAbsDeviation30m)} °C</span>`
              : "",
        );
      }
    }
    for (const t of TRAINS) {
      if (!t.telemetry.instrumentedPositions.length)
        for (const p of ctx(t.id).positions) stage.setStatus(t.id, p, "nodata");
      const tag = trainTag(t.id);
      stage.setTrainTag(t.id, tag.html, tag.className);
    }
  }
  renderLeft();
  renderConsist();
  renderCar();
  renderDock(i);
}

function renderLeft() {
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === state.tab)));
  $("tabTrains").hidden = state.tab !== "trains";
  $("tabAlerts").hidden = state.tab !== "alerts";
  $("tabWeather").hidden = state.tab !== "weather";
  if (state.tab === "trains") renderTrains();
  if (state.tab === "alerts") renderAlerts();
}

function renderTrains() {
  const ms = nowMs();
  $("trainsList").innerHTML = TRAINS.map((t) => {
    const run = runOf(t.id, ms);
    const c = ctx(t.id);
    const flagged = telemetryTrains.includes(t) ? flaggedAt(t.id, state.frame) : [];
    const alerts = flagged.filter((f) => f.st === "alert");
    const wx = weatherAtTrain(t.id, ms);
    const stateText =
      run.state === "running"
        ? `в пути · ${Math.round(run.progress * 100)}% · ${t.route.km} км`
        : run.state === "before"
          ? `отпр. ${formatLocal(Date.parse(run.meta.depart + ":00Z")).date} ${run.meta.depart.slice(11)}`
          : "прибыл";
    const tel = t.telemetry.instrumentedPositions.length
      ? `<span class="tr-chip tel">датчики: ${t.telemetry.instrumentedPositions.length} из ${c.cars.length}</span>`
      : '<span class="tr-chip none">нет телеметрии</span>';
    return `<li><button type="button" class="train-item${t.id === state.trainId ? " sel" : ""}${alerts.length ? " alert" : ""}" data-train="${t.id}">
      <span class="tr-no">${esc(t.spec.number)}</span>
      <span class="tr-main"><b>${esc(t.spec.name)}</b>
        <small>${esc(t.stock.label)} · ${c.cars.length} ваг. · ${stateText}</small>
        <span class="tr-chips">${tel}${alerts.length ? `<span class="tr-chip alert">! вагон ${alerts.map((a) => c.label.get(a.p)).join(", ")}</span>` : ""}${
          wx.risks.length ? `<span class="tr-chip wx">${esc(wx.risks[0].label)} · ${esc(wx.station.name)}</span>` : ""
        }</span>
      </span></button></li>`;
  }).join("");
}

function renderAlerts() {
  const i = state.frame;
  const items = telemetryTrains.flatMap((t) =>
    flaggedAt(t.id, i).map(({ id, p, st }) => {
      const c = ctx(id);
      const ex = explainAt(id, p, i);
      return `<li><button type="button" class="alert-item ${st}${id === state.trainId && p === state.selected ? " sel" : ""}" data-train="${id}" data-car="${p}">
      <span class="ai-ico" aria-hidden="true">${STATUS[st].icon}</span>
      <span class="ai-main"><b>${esc(t.spec.number)} · вагон ${c.label.get(p)} · ${STATUS[st].label.toLowerCase()}</b><span>${esc(ex.headline)}</span>
      <small>Измерено ${sourceLabel(c.tel.frameLabel(i))} · ${esc(c.tel.meta.name)} ${esc(c.tel.meta.vehicle)}</small></span><span class="ai-go" aria-hidden="true">→</span></button></li>`;
    }),
  );
  if (!items.length) items.push('<li class="alert-empty">✓ У вагонов с датчиками превышений нет</li>');
  const silent = TRAINS.filter((t) => !t.telemetry.instrumentedPositions.length).length;
  $("alertsList").innerHTML =
    items.join("") +
    `<li class="alert-nodata"><span class="ai-ico" aria-hidden="true">∅</span><span>${silent} ${plural(silent, "поезд", "поезда", "поездов")} без потока телеметрии. Тревоги для них не строятся.</span></li>`;
}

function renderWeather(ms) {
  const mode = WEATHER_MODES[state.weatherMode];
  document
    .querySelectorAll("[data-wxmode]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wxmode === state.weatherMode)));
  $("wxSource").textContent = `${mode.long}. Получено ${weather.retrieved?.slice(0, 16).replace("T", " ")} UTC.`;
  const rows = TRAINS.map((t) => ({ t, ...weatherAtTrain(t.id, ms) })).filter((x) => x.w);
  $("wxList").innerHTML = rows
    .map(({ t, station, w, risks }) => {
      const level = risks.length ? Math.max(...risks.map((r) => r.level)) : 0;
      return `<li class="wx-row lvl${level}"><button type="button" data-train="${t.id}"><b>${esc(t.spec.number)}</b><span>${esc(station.name)}</span>
        <span class="wx-val">${fmt(w.t, 0)}°</span><span class="wx-val">${fmt(w.gust, 0)} м/с</span><span class="wx-val">${w.snow ? `${fmt(w.snow, 1)} см/ч` : "—"}</span>
        <small>${risks.length ? risks.map((r) => `${esc(r.label)}: ${esc(r.text)}`).join(" · ") : "погодных рисков по правилам нет"}</small></button></li>`;
    })
    .join("");
  if (stage) {
    for (const s of weather.stations) {
      const w = weather.at(state.weatherMode, s.id, ms);
      const risks = weather.risks(w);
      const level = risks.length ? Math.max(...risks.map((r) => r.level)) : 0;
      stage.setStationWeather(
        s.id,
        w ? `${fmt(w.t, 0)}° · ${fmt(w.gust, 0)} м/с${w.snow >= 0.1 ? " · снег" : ""}` : "",
        `station${s.major ? " terminal" : ""} wx${level}`,
      );
    }
    const here = weatherAtTrain(state.trainId, ms);
    stage.setWeatherFx(here.w);
    stage.setDaylight(daylight(ms));
  }
  if (state.tab === "trains") renderTrains();
  renderTrainHeader();
}

let stripCells = null;
let stripTrain = null;
function renderConsist() {
  const c = C();
  const strip = $("consist");
  if (stripTrain !== state.trainId) {
    strip.innerHTML =
      `<div class="cs-loco" aria-hidden="true"><span>${esc(c.t.spec.number)}</span></div>` +
      c.cars
        .map(
          (x) =>
            `<button type="button" class="cs-car t-${x.type}" data-car="${x.position}" aria-pressed="false"><span class="cs-num">${x.label}${x.women ? " ♀" : ""}</span><span class="cs-ico" aria-hidden="true"></span><span class="cs-val"></span></button>`,
        )
        .join("");
    stripCells = [...strip.querySelectorAll(".cs-car")].map((btn) => ({
      btn,
      p: Number(btn.dataset.car),
      ico: btn.querySelector(".cs-ico"),
      val: btn.querySelector(".cs-val"),
      key: "",
    }));
    stripTrain = state.trainId;
    document.querySelector(".legend-note").textContent = c.t.consist.meta.label;
  }
  const statuses = statusesAt(state.trainId, state.frame);
  for (const cell of stripCells) {
    const st = statuses.get(cell.p);
    const r = c.tel.reading(cell.p, state.frame);
    const selected = cell.p === state.selected;
    const type = c.car.get(cell.p).type;
    const value = r ? `${fmt(r.interior)}°` : type === "generator" ? "генератор" : "нет данных";
    const key = `${st}|${selected}|${value}`;
    if (key === cell.key) continue;
    cell.key = key;
    cell.btn.className = `cs-car t-${type} ${st}${selected ? " sel" : ""}`;
    cell.btn.setAttribute("aria-pressed", String(selected));
    cell.ico.textContent = STATUS[st].icon;
    cell.val.textContent = value;
    cell.btn.setAttribute(
      "aria-label",
      `Вагон ${c.label.get(cell.p)} (${TYPE_LABEL[type]}): ${STATUS[st].label}${r ? `, салон ${fmtC(r.interior)}` : ""}`,
    );
  }
}

function sensorCell(label, value, tag, kind = "measured") {
  return `<div class="sensor ${kind}"><span>${label}</span><b>${value}</b><small>${tag}</small></div>`;
}

/** Measured channels: one list feeds the panel cells and the 3D sensor pins. */
const SENSORS = [
  { key: "interior", label: "Салон", pin: "Салон" },
  { key: "setpoint", label: "Уставка", pin: "Уставка" },
  { key: "outdoor", label: "Снаружи (датчик)", pin: "Снаружи" },
  { key: "supply", label: "Подача воздуха", pin: "Подача" },
];

/** Train-level header in the car panel: run, consist provenance, weather on the section. */
function renderTrainHeader() {
  const c = C();
  const t = c.t;
  const ms = nowMs();
  const run = runOf(t.id, ms);
  const here = weatherAtTrain(t.id, ms);
  const stateText =
    run.state === "running"
      ? `в пути, ${Math.round(run.progress * 100)}% маршрута`
      : run.state === "before"
        ? `ещё не отправился (отпр. ${run.meta.depart.slice(11)})`
        : "прибыл";
  const wx = here.w
    ? `<div class="tw-wx lvl${here.risks.length ? Math.max(...here.risks.map((r) => r.level)) : 0}">
        <span>Погода у ${esc(here.station.name)} · ${esc(WEATHER_MODES[state.weatherMode].label)}</span>
        <b>${fmt(here.w.t, 0)} °C · порывы ${fmt(here.w.gust, 0)} м/с${here.w.snow ? ` · снег ${fmt(here.w.snow, 1)} см/ч` : ""}</b>
        ${here.risks.length ? `<small>${here.risks.map((r) => `${esc(r.label)}: ${esc(r.text)}`).join(" · ")}</small>` : "<small>погодных рисков по правилам интерфейса нет</small>"}
      </div>`
    : "";
  $("trainHead").innerHTML =
    `<div class="th-top"><b>${esc(t.spec.number)} ${esc(t.spec.name)}</b><span>${esc(t.stock.label)} · ${t.spec.frequency} · ${stateText}</span></div>
    <p class="th-note">${esc(t.consist.meta.label)}${t.consist.meta.source ? ` <a href="${esc(t.consist.meta.source)}" target="_blank" rel="noopener">источник ↗</a>` : ""} Позиция по расписанию <a href="${esc(t.spec.schedule_source)}" target="_blank" rel="noopener">↗</a>, не GPS.${t.spec.parity_note ? ` ${esc(t.spec.parity_note)}` : ""}</p>
    ${wx}`;
  $("tripNo").textContent = `Рейс ${t.spec.number}`;
  $("tripRoute").textContent = t.spec.name;
}

function renderCar() {
  const c = C();
  const tel = c.tel;
  const p = state.selected;
  const i = state.frame;
  const r = tel.reading(p, i);
  const st = statusOf(r);
  const ex = explainAt(state.trainId, p, i);
  const car = c.car.get(p);
  $("carTitle").textContent = `Вагон ${c.label.get(p)}`;
  const badge = $("carBadge");
  badge.className = `badge ${st}`;
  const binding = tel.binding(p);
  badge.innerHTML = `<span aria-hidden="true">${STATUS[st].icon}</span> ${binding && !r ? "Нет измерения" : STATUS[st].label}`;
  const typeNote = `<p class="car-type">${esc(TYPE_LABEL[car.type])}${car.women ? " · женский вагон (опубликовано)" : ""}${c.t.consist.meta.kind === "published_types" ? " · состав по публикации, порядок не подтверждён" : ""}</p>`;
  const provenance = binding
    ? `Источник: ${esc(tel.meta.name)}, ${binding.vehicle}, вагон ${binding.coach} → условно на позиции ${c.label.get(p)}.${r ? ` Измерено ${sourceLabel(r.measuredAt)}${tel.meta.yearHidden ? " (год скрыт)" : ""}, шаг ${tel.meta.stepMinutes} мин.` : ""}`
    : `Позиция ${c.label.get(p)}: датчики не подключены.`;
  const gap = tel.gapBeforeMinutes(i);
  let html =
    typeNote +
    `<p class="prov"><span class="dot ${binding ? "replay" : "none"}" aria-hidden="true"></span>${provenance}${binding && gap ? ` <em>Перед этим шагом пропуск ${durationLabel(gap)}.</em>` : ""}</p>`;

  if (!r) {
    const nearest = nearestInstrumented(p);
    html += `<div class="nodata-card"><div class="nd-big" aria-hidden="true">∅</div><div><b>${binding ? "Нет измерения в этом шаге" : "Нет телеметрии"}</b><p>${esc(ex.facts[0].text)}</p></div></div>
      <div class="sensors">${SENSORS.map((s) => sensorCell(s.label, "—", "нет сигнала", "empty")).join("")}${sensorCell("Прогноз +30 мин", "—", "не строится без данных", "empty")}</div>
      <div class="action"><small>Что нужно</small><b>${ex.action.title}</b><p>${ex.action.text}</p></div>
      ${nearest != null ? `<button type="button" class="btn ghost" data-car="${nearest}">К ближайшему вагону с данными: ${c.label.get(nearest)} →</button>` : ""}`;
  } else {
    const here = weatherAtTrain(state.trainId);
    const mismatch = here.w
      ? `<p class="mismatch"><b>Сверка с погодой:</b> датчик «снаружи» ${fmtC(r.outdoor)} (NN4MSP, Италия, август), а на участке у ${esc(here.station.name)} сейчас ${fmtC(here.w.t, 0)} (Open-Meteo). Это данные из разных мест и сезонов: replay показывает механику, не климат Казахстана.</p>`
      : "";
    html += `<section class="why ${st}"><h3>${st === "alert" ? "Почему тревога" : st === "forecast" ? "Почему внимание" : "Состояние"}</h3><p class="why-head">${esc(ex.headline)}</p>
      <ul class="facts">${ex.facts.map((f) => `<li>${esc(f.text)}</li>`).join("")}</ul>
      ${ex.hypotheses.length ? `<div class="hyp"><small>Гипотезы для инженера · не диагноз</small><ul>${ex.hypotheses.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}</section>
      <div class="sensors">
        ${SENSORS.map((s) => sensorCell(s.label, fmtC(r[s.key]), "измерено")).join("")}
        ${sensorCell("Отклонение", `${signed(r.deviation)} °C`, "расчёт: салон − уставка", "derived")}
        ${
          r.forecastAbsDeviation30m != null
            ? sensorCell(
                "Прогноз +30 мин",
                fmtC(r.forecastAbsDeviation30m),
                `модель · MAE ±${fmt(MODEL_MAE_C, 2)}`,
                "forecast",
              )
            : sensorCell("Прогноз +30 мин", "—", "не показывается", "empty")
        }
      </div>
      ${r.forecastAbsDeviation30m == null ? `<p class="muted small">${esc(tel.meta.forecastNote)}</p>` : ""}
      ${mismatch}
      <div class="chart-wrap">${deviationChart(tel, p, i)}</div>
      ${exceedanceBlock(p, i)}
      <div class="action ${st}"><small>Рекомендуемое действие</small><b>${ex.action.title}</b><p>${ex.action.text}</p>
      ${STATUS[st].flagged ? `<button type="button" class="btn primary" id="fixCheck">Зафиксировать проверку</button><small class="demo-note">${esc(maintenance.meta.label)}</small>` : ""}</div>`;
  }
  const records = maintenance.list().filter((rec) => (rec.train ?? "3") === state.trainId && rec.position === p);
  if (records.length)
    html += `<div class="car-records"><small>Записи по вагону в журнале</small>${records.slice(0, 3).map(recordHtml).join("")}</div>`;
  $("carBody").innerHTML = html;
  if (stage) {
    stage.setInterior(r, st);
    for (const s of SENSORS) {
      const value = r ? `<b>${fmtC(r[s.key])}</b><small>измерено</small>` : "<b>нет сигнала</b>";
      stage.setLabel(`pin-${s.key}`, `<span>${s.pin}</span>${value}`, `pin pin-${s.key} ${r ? st : "nodata"}`);
    }
  }
}

function exceedanceBlock(p, i) {
  const runs = runsOf(state.trainId, p);
  const tel = C().tel;
  if (!runs.length)
    return `<div class="exc"><small>Измеренные превышения в источнике</small><p>За все ${N} шагов replay превышений порога ${fmt(THRESHOLD_C)} °C не измерено.</p></div>`;
  const next = runs.find((run) => run.start > i) || runs[0];
  const inRun = runs.find((run) => i >= run.start && i <= run.end);
  const list = runs
    .slice(0, 4)
    .map(
      (run) => `<li><button type="button" class="exc-jump${inRun === run ? " here" : ""}" data-frame="${run.peak}">
      <span>${sourceLabel(tel.frameLabel(run.start))}</span><b>${signed(run.peakReading.deviation, 2)} °C</b><small>${durationLabel(run.minutes)}</small></button></li>`,
    )
    .join("");
  return `<div class="exc"><small>Измеренные превышения в источнике · ${runs.length} ${plural(runs.length, "эпизод", "эпизода", "эпизодов")}</small>
    <ul>${list}</ul>${runs.length > 4 ? `<p class="muted">и ещё ${runs.length - 4}</p>` : ""}
    ${inRun ? '<p class="exc-now">Сейчас показан момент измеренного превышения.</p>' : `<button type="button" class="btn ghost" data-frame="${next.peak}">Перейти к измеренному превышению ${sourceLabel(tel.frameLabel(next.peak))} →</button>`}</div>`;
}

function nearestInstrumented(p) {
  const list = C().tel.instrumentedPositions;
  if (!list.length) return null;
  return list.reduce((best, q) => (Math.abs(q - p) < Math.abs(best - p) ? q : best), list[0]);
}

const VERDICTS = {
  confirmed_hvac: { button: "Неисправность кондиционера", text: "подтвердил неисправность климатической установки" },
  sensor: { button: "Неисправность датчика", text: "подтвердил неисправность датчика" },
  not_confirmed: { button: "Не подтверждено", text: "не подтвердил причину, наблюдение продолжается" },
};

function recordHtml(rec) {
  const created = new Date(rec.createdAt);
  const wall = `${pad(created.getHours())}:${pad(created.getMinutes())}`;
  const train = TRAIN.get(rec.train ?? "3");
  const verdict = rec.engineerVerdict
    ? `<p class="rec-verdict">Инженер ${esc(VERDICTS[rec.engineerVerdict].text)}.<br><span>Готово к передаче в историю ТОиР.${NOT_SENT}</span></p>`
    : `<div class="rec-actions"><small>Решение инженера:</small>${Object.entries(VERDICTS)
        .map(
          ([k, v]) =>
            `<button type="button" class="btn tiny" data-verdict="${k}" data-rec="${rec.id}">${esc(v.button)}</button>`,
        )
        .join("")}</div>`;
  return `<article class="rec ${rec.status}"><header><b>${rec.id}</b><span>${esc(train?.spec.number ?? "")} · вагон ${pad(rec.position)} · ${esc(rec.sourceTime)}</span></header>
    <p>${esc(rec.summary)}</p><p class="rec-meta">Салон ${fmtC(rec.snapshot.interior)} · уставка ${fmtC(rec.snapshot.setpoint)} · подача ${fmtC(rec.snapshot.supply)} · прогноз ${fmtC(rec.snapshot.forecast)}${
      rec.weather ? `<br>Погода на участке: ${esc(rec.weather)}` : ""
    }<br>Создано диспетчером в ${wall} · ${rec.engineerVerdict ? "проверено" : "ожидает инженера"}</p>${verdict}</article>`;
}

function renderJournal() {
  const list = maintenance.list();
  $("journalCount").textContent = list.length;
  $("journalList").innerHTML = list.length
    ? list.map(recordHtml).join("")
    : '<p class="muted">Пока нет записей. Откройте вагон с тревогой и нажмите «Зафиксировать проверку».</p>';
}

// ---------- dock ----------
function renderDock(i) {
  const tel = C().tel;
  const time = formatLocal(nowMs());
  $("timeline").value = String(i);
  $("timeline").setAttribute("aria-valuetext", `Шаг ${i + 1} из ${N}, ${time.date} ${time.clock}`);
  $("srcClock").textContent = sourceLabel(tel.frameLabel(i));
  $("stepLabel").textContent = `шаг ${i + 1} / ${N}`;
  const gap = tel.gapBeforeMinutes(i);
  $("gapChip").hidden = !gap;
  if (gap) $("gapChip").textContent = `пропуск в источнике перед шагом: ${durationLabel(gap)}`;
}

let marksTrain = null;
function drawTimelineMarks() {
  const canvas = $("timelineMarks");
  const c = C();
  marksTrain = state.trainId;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const ctx2d = canvas.getContext("2d");
  ctx2d.scale(ratio, ratio);
  ctx2d.clearRect(0, 0, w, h);
  const x = (i) => 8 + (i / (N - 1)) * (w - 16);
  const has = c.tel.instrumentedPositions.length > 0;
  for (let i = 0; i < N; i++) {
    const worst = has ? c.worstAt[i] : "nodata";
    ctx2d.globalAlpha = worst === "ok" || worst === "nodata" ? 0.35 : 1;
    ctx2d.fillStyle = STATUS[worst].color;
    const bar = worst === "ok" || worst === "nodata" ? 4 : 10;
    ctx2d.fillRect(x(i) - 1, h - bar, 2, bar);
    if (c.tel.gapBeforeMinutes(i) > 0) {
      ctx2d.globalAlpha = 1;
      ctx2d.fillStyle = "#c9d6db";
      ctx2d.fillRect(x(i - 0.5) - 0.5, 0, 1, h);
    }
  }
}

// ---------- actions ----------
function setPlaying(on) {
  state.playing = on;
  $("playBtn").setAttribute("aria-label", on ? "Пауза" : "Воспроизвести");
  $("playBtn").innerHTML = on
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>';
  document.body.classList.toggle("paused", !on);
}

function setSpeed(speed) {
  state.speed = speed;
  document
    .querySelectorAll("[data-speed]")
    .forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.speed) === speed)));
}

function seek(frame, { pause = true } = {}) {
  state.t = Math.max(0, Math.min(N - 1, frame));
  if (pause) setPlaying(false);
  updatePositions();
  renderFrame(true);
}

function setView(view) {
  state.view = view;
  document
    .querySelectorAll("[data-view]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
  document.body.dataset.view = view;
  stage?.setView(view);
}

function selectTrain(id, { fly = true } = {}) {
  if (!TRAIN.has(id)) return;
  state.trainId = id;
  const c = C();
  // Open the most serious car first, otherwise the first car with sensors.
  state.selected = flaggedAt(id, state.frame)[0]?.p ?? c.tel.instrumentedPositions[0] ?? c.positions[0];
  stage?.selectTrain(id);
  stage?.select(state.selected);
  updatePositions(true);
  drawTimelineMarks();
  renderFrame(true);
  if (fly) setView("train");
  announce(`Выбран ${c.t.spec.number} ${c.t.spec.name}`);
}

function selectCar(p, { fly = false, pause = true } = {}) {
  state.selected = p;
  stage?.select(p);
  if (pause && state.playing) setPlaying(false);
  renderFrame(true);
  document.body.classList.add("car-open");
  updateInsets();
  if (fly) setView("car");
  const btn = document.querySelector(`.cs-car[data-car="${p}"]`);
  btn?.scrollIntoView({ block: "nearest", inline: "center", behavior: reducedMotion ? "auto" : "smooth" });
  announce(`Вагон ${C().label.get(p)}: ${STATUS[statusOf(C().tel.reading(p, state.frame))].label}`);
}

function toast(html) {
  const el = $("toast");
  el.innerHTML = html;
  el.classList.add("on");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("on"), 4200);
}

function announce(text) {
  $("live").textContent = text;
}

function createRecord() {
  const c = C();
  const p = state.selected;
  const i = state.frame;
  const r = c.tel.reading(p, i);
  if (!r) return;
  const st = statusOf(r);
  const ex = explainAt(state.trainId, p, i);
  const here = weatherAtTrain(state.trainId);
  const rec = maintenance.create({
    train: state.trainId,
    position: p,
    status: st,
    sourceTime: sourceLabel(c.tel.frameLabel(i)),
    summary: ex.headline,
    snapshot: {
      interior: r.interior,
      setpoint: r.setpoint,
      outdoor: r.outdoor,
      supply: r.supply,
      forecast: r.forecastAbsDeviation30m,
    },
    weather: here.w
      ? `${here.station.name}: ${fmt(here.w.t, 0)} °C, порывы ${fmt(here.w.gust, 0)} м/с (Open-Meteo)`
      : null,
    source: `${c.tel.meta.name} ${c.tel.meta.vehicle}`,
  });
  renderJournal();
  renderCar();
  toast(
    `<b>${rec.id} создана</b> · ${esc(c.t.spec.number)} · вагон ${c.label.get(p)} · ожидает инженера. <button type="button" class="link" data-open-journal>Открыть журнал</button>`,
  );
  announce(`Запись ${rec.id} создана в журнале`);
}

function openJournal(open = $("journal").hidden) {
  $("journal").hidden = !open;
  $("journalBtn").setAttribute("aria-expanded", String(open));
  if (open) {
    renderJournal();
    $("journalClose").focus();
  }
}

function setTab(tab) {
  state.tab = tab;
  renderLeft();
  if (tab === "weather") renderWeather(nowMs());
}

function setWeatherMode(mode) {
  state.weatherMode = mode;
  state.hourKey = "";
  updatePositions(true);
  renderCar();
}

// ---------- events ----------
document.addEventListener("click", (e) => {
  const t = e.target.closest("button, a");
  if (!t) return;
  if (t.dataset.train && t.dataset.car) {
    if (t.dataset.train !== state.trainId) selectTrain(t.dataset.train, { fly: false });
    selectCar(Number(t.dataset.car), { fly: true });
  } else if (t.dataset.train) selectTrain(t.dataset.train);
  else if (t.dataset.car) selectCar(Number(t.dataset.car), { fly: true });
  else if (t.dataset.frame) seek(Number(t.dataset.frame));
  else if (t.dataset.view) setView(t.dataset.view);
  else if (t.dataset.speed) setSpeed(Number(t.dataset.speed));
  else if (t.dataset.tab) setTab(t.dataset.tab);
  else if (t.dataset.wxmode) setWeatherMode(t.dataset.wxmode);
  else if (t.dataset.verdict) {
    maintenance.review(t.dataset.rec, t.dataset.verdict);
    renderJournal();
    renderCar();
    toast(`Решение инженера сохранено. Запись готова для истории ТОиР.${NOT_SENT}`);
  } else if ("openJournal" in t.dataset) openJournal(true);
  else if (t.id === "fixCheck") createRecord();
});
$("playBtn").addEventListener("click", () => setPlaying(!state.playing));
$("timeline").addEventListener("input", (e) => seek(Number(e.target.value)));
const zoom = (inward) => stage?.dolly(inward ? 0.72 : 1.38);
const toggleHelp = (open = $("help").hidden) => {
  $("help").hidden = !open;
};
/** Step through the consist by index, so non-contiguous position ids also work. */
const stepCar = (delta) => {
  const positions = C().positions;
  const k = Math.max(0, Math.min(positions.length - 1, positions.indexOf(state.selected) + delta));
  selectCar(positions[k], { fly: state.view === "car" });
};
const stepTrain = (delta) => {
  const k = (TRAINS.findIndex((t) => t.id === state.trainId) + delta + TRAINS.length) % TRAINS.length;
  selectTrain(TRAINS[k].id);
};
$("zoomIn").addEventListener("click", () => zoom(true));
$("zoomOut").addEventListener("click", () => zoom(false));
$("journalBtn").addEventListener("click", () => openJournal());
$("journalClose").addEventListener("click", () => openJournal(false));
$("helpBtn").addEventListener("click", () => toggleHelp());
$("helpClose").addEventListener("click", () => toggleHelp(false));
$("alarmPill").addEventListener("click", () => {
  const top = telemetryTrains
    .flatMap((t) => flaggedAt(t.id, state.frame))
    .sort((a, b) => STATUS[b.st].rank - STATUS[a.st].rank)[0];
  if (!top) return;
  if (top.id !== state.trainId) selectTrain(top.id, { fly: false });
  selectCar(top.p, { fly: true });
});
$("carPrev").addEventListener("click", () => stepCar(-1));
$("carNext").addEventListener("click", () => stepCar(1));
$("carToggle").addEventListener("click", () => {
  document.body.classList.toggle("car-open");
  updateInsets();
});

document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target.tagName;
  const inField = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
  const onButton = tag === "BUTTON" || tag === "A";
  switch (e.key) {
    case " ":
      if (onButton || inField) return;
      e.preventDefault();
      setPlaying(!state.playing);
      break;
    case "ArrowRight":
      if (inField) return;
      e.preventDefault();
      seek(state.frame + 1);
      break;
    case "ArrowLeft":
      if (inField) return;
      e.preventDefault();
      seek(state.frame - 1);
      break;
    case "]":
      stepCar(1);
      break;
    case "[":
      stepCar(-1);
      break;
    case "n":
    case "N":
    case "т":
    case "Т":
      stepTrain(1);
      break;
    case "1":
      setView("network");
      break;
    case "2":
      setView("train");
      break;
    case "3":
      setView("car");
      break;
    case "+":
    case "=":
      zoom(true);
      break;
    case "-":
      zoom(false);
      break;
    case "a":
    case "A":
    case "ф":
    case "Ф":
      $("alarmPill").click();
      break;
    case "j":
    case "J":
    case "о":
    case "О":
      openJournal();
      break;
    case "w":
    case "W":
    case "ц":
    case "Ц":
      setTab("weather");
      break;
    case "?":
      toggleHelp();
      break;
    case "Escape":
      if (!$("help").hidden) toggleHelp(false);
      else if (!$("journal").hidden) openJournal(false);
      else if (state.view === "car") setView("train");
      else if (state.view === "train") setView("network");
      break;
    default:
      return;
  }
});

// ---------- replay loop ----------
let last = performance.now();
let lastClock = "";
let lastAngle = null;
const compassNeedle = $("compassNeedle");
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state.playing) {
    state.t += (dt * state.speed) / STEP_SECONDS;
    if (state.t >= N - 1) state.t = 0;
  }
  const ms = nowMs();
  updatePositions();
  const time = formatLocal(ms);
  const label = `${time.date} ${time.clock}`;
  if (label !== lastClock) {
    $("tripClock").textContent = time.clock;
    $("tripDay").textContent = time.date;
    $("tripBar").style.width = `${((state.t / (N - 1)) * 100).toFixed(2)}%`;
    lastClock = label;
  }
  const angle = stage ? Math.round(stage.compass() * 100) / 100 : 0;
  if (angle !== lastAngle) {
    compassNeedle.style.transform = `rotate(${angle}rad)`;
    lastAngle = angle;
  }
  renderFrame();
  requestAnimationFrame(tick);
}

// ---------- boot ----------
$("timeline").max = String(N - 1);
$("srcName").textContent = sources.primary.telemetry.meta.name;
document.querySelector(".drawer-note").textContent =
  `${maintenance.meta.label}. Процесс: диспетчер фиксирует → инженер подтверждает причину → запись готова для истории ТОиР.`;
$("maeLine").textContent =
  `MAE ${fmt(MODEL_MAE_C, 4)} °C против ${fmt(BASELINE_MAE_C, 4)} °C у базового прогноза (отдельный третий состав)`;
setPlaying(true);
setSpeed(1);
setView("network");
renderJournal();
renderFrame(true);
renderWeather(nowMs());
new ResizeObserver(drawTimelineMarks).observe($("timelineMarks"));
requestAnimationFrame(tick);
bootStage().then(() => {
  if (DEBUG) window.__rt = { stage, state, seek, selectCar, selectTrain, setView, setWeatherMode };
});
