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
import { createFleet, economics, NODES, NODE_ICON, BLOCK, RISK_HIGH, riskLevel } from "./domain/fleet.js";
import { deviationChart } from "./ui/chart.js";
import { createVirtualSensors } from "./domain/virtual.js";
import { LANGS, t, tp, L, getLang, setLang, onLang } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const pad = (n) => String(n).padStart(2, "0");

const data = JSON.parse($("rt-data").textContent);
const sources = createSources(data);
const { trains: TRAINS, clock, maintenance, weather } = sources;
const TRAIN = new Map(TRAINS.map((x) => [x.id, x]));
const STATION = new Map(sources.network.stations.map((s) => [s.id, s]));
const N = sources.primary.telemetry.frameCount;
const DEBUG = new URLSearchParams(location.search).has("debug");
const STEP_SECONDS = 1.4;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const SUN = { now: [8.8, 16.9], blizzard_2026_03: [7.4, 19.0] };
const fleet = createFleet(TRAINS);
const FLEET_CAR = new Map(fleet.cars.map((c) => [c.key, c]));

const stationName = (id) => L(STATION.get(id)?.name) || id;
const trainName = (x) => `${stationName(x.spec.via[0])} → ${stationName(x.spec.via[x.spec.via.length - 1])}`;
const numberOnly = (x) => x.spec.number.replace("№", "");
const typeLabel = (type) => t(`type.${type}`);

/** Per-train derived data, built once per train on first use. */
const ctxCache = new Map();
function ctx(id) {
  if (ctxCache.has(id)) return ctxCache.get(id);
  const x = TRAIN.get(id);
  const tel = x.telemetry;
  const cars = x.consist.cars();
  const c = {
    t: x,
    tel,
    cars,
    positions: cars.map((car) => car.position),
    label: new Map(cars.map((car) => [car.position, car.label])),
    car: new Map(cars.map((car) => [car.position, car])),
    runs: new Map(),
    virt: createVirtualSensors(tel, cars),
    worstAt: Array.from({ length: N }, (_, i) =>
      tel.instrumentedPositions
        .map((p) => statusOf(tel.reading(p, i)))
        .reduce((worst, st) => (STATUS[st].rank > STATUS[worst].rank ? st : worst), "ok"),
    ),
  };
  ctxCache.set(id, c);
  return c;
}
const telemetryTrains = TRAINS.filter((x) => x.telemetry.instrumentedPositions.length);
/** Cars covered by the virtual sensor across the network (cars without sensors, except generator cars). */
const ESTIMATED = TRAINS.reduce((sum, x) => sum + ctx(x.id).positions.filter((p) => ctx(x.id).virt.covers(p)).length, 0);

const state = {
  t: 14,
  frame: -1,
  playing: true,
  speed: 1,
  trainId: sources.primary.id,
  selected: 3,
  view: "network",
  tab: "fleet",
  node: "all",
  planCars: 48,
  econ: { detachments: 150, share: 40, cost: 1.2, rt: 40 },
  weatherMode: "now",
  userCamera: false,
  hourKey: "",
  demo: -1,
};
const C = () => ctx(state.trainId);
const notSent = () => (maintenance.meta.sendsToKtz ? "" : t("toast.notsent"));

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
/** Measured status, or "estimate" where the virtual sensor covers a car without sensors. */
const statusAt = (c, p, i) => {
  const r = c.tel.reading(p, i);
  if (r) return statusOf(r);
  return !c.tel.binding(p) && c.virt.estimate(p, i) ? "estimate" : "nodata";
};
const statusesAt = (id, i) => {
  const c = ctx(id);
  return new Map(c.positions.map((p) => [p, statusAt(c, p, i)]));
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
  const x = TRAIN.get(id);
  return { ...x.position.at(ms), meta: x.position.meta };
}
/** Station of this train's route closest to its current position, for weather. */
function stationAtTrain(id, ms = nowMs()) {
  const x = TRAIN.get(id);
  const km = runOf(id, ms).progress * x.route.km;
  let best = 0;
  x.route.via_km.forEach((v, k) => {
    if (Math.abs(v - km) < Math.abs(x.route.via_km[best] - km)) best = k;
  });
  return weather.stations.find((s) => s.id === x.spec.via[best]);
}
function weatherAtTrain(id, ms = nowMs()) {
  const station = stationAtTrain(id, ms);
  const w = station ? weather.at(state.weatherMode, station.id, ms) : null;
  return { station, w, risks: weather.risks(w) };
}
const riskText = (risks) => risks.map((r) => `${esc(r.label)}: ${esc(r.text)}`).join(" · ");
const wxLevel = (risks) => (risks.length ? Math.max(...risks.map((r) => r.level)) : 0);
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
  const x = TRAIN.get(id);
  const run = runOf(id);
  const alerts = telemetryTrains.includes(x) ? flaggedAt(id, state.frame).filter((f) => f.st === "alert").length : 0;
  const wx = weatherAtTrain(id).risks;
  const badges = `${alerts ? `<em class="tg-alert">! ${alerts}</em>` : ""}${wx.length ? `<em class="tg-wx">${esc(wx[0].label)}</em>` : ""}`;
  return {
    html: `<b>${x.spec.number}</b><span>${esc(L(x.stock.label))}${run.state !== "running" ? t("tag.parked") : ""}</span>${badges}`,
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
      trains: TRAINS.map((x) => ({
        id: x.id,
        coords: x.route.coords,
        via: x.spec.via,
        cars: ctx(x.id).cars,
        style: x.spec.stock,
        hasTelemetry: x.telemetry.instrumentedPositions.length > 0,
        tag: `<b>${x.spec.number}</b>`,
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
    playIntro();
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
  for (const x of TRAINS) {
    const run = runOf(x.id, ms);
    stage.setTrainState(x.id, { progress: run.progress, running: run.state === "running" || x.id === state.trainId });
  }
  const hourKey = `${state.weatherMode}|${Math.floor(ms / 3600000)}`;
  if (hourKey !== state.hourKey || force) {
    state.hourKey = hourKey;
    renderWeather(ms);
  }
}

// ---------- static text ----------
function applyStatic() {
  const lang = getLang();
  document.documentElement.lang = LANGS.find((l) => l.id === lang)?.html ?? lang;
  document.title = t("page.title");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
  document.querySelectorAll("[data-i18n-title]").forEach((el) => el.setAttribute("title", t(el.dataset.i18nTitle)));
  $("langSwitch").innerHTML = LANGS.map(
    (l) =>
      `<button type="button" data-lang="${l.id}" aria-pressed="${l.id === lang}" lang="${l.html}">${l.short}</button>`,
  ).join("");
  $("nodeFilter").innerHTML = ["all", ...NODES]
    .map(
      (n) =>
        `<button type="button" data-node="${n}" aria-pressed="${n === state.node}">${n === "all" ? "" : `<i aria-hidden="true">${NODE_ICON[n]}</i> `}${esc(t(`node.${n}`))}</button>`,
    )
    .join("");
  $("planCars").innerHTML = [16, 32, 48, 64]
    .map((n) => `<button type="button" data-plancars="${n}" aria-pressed="${n === state.planCars}">${n}</button>`)
    .join("");
  const econFields = [
    ["detachments", "econ.detach", 1],
    ["share", "econ.share", 5],
    ["cost", "econ.cost", 0.1],
    ["rt", "econ.rt", 5],
  ];
  $("econInputs").innerHTML = econFields
    .map(
      ([key, label, step]) =>
        `<label><span>${esc(t(label))}</span><input type="number" min="0" step="${step}" data-econ="${key}" value="${state.econ[key]}" inputmode="decimal" /><small>${esc(t("econ.assume"))}</small></label>`,
    )
    .join("");
  $("journalNote").textContent = t("journal.process", { label: maintenance.meta.label });
  $("maeLine").textContent = t("mae.line", { a: fmt(MODEL_MAE_C, 4), b: fmt(BASELINE_MAE_C, 4) });
  $("fleetNote").textContent = t("fleet.note", { n: fleet.cars.length });
  $("planWeights").textContent = "";
}

// ---------- rendering ----------
function renderFrame(force = false) {
  const i = Math.min(N - 1, Math.floor(state.t));
  if (i === state.frame && !force) return;
  state.frame = i;
  explainCache = new Map();

  // Network-wide alarm count (trains with telemetry only).
  const all = telemetryTrains.flatMap((x) => flaggedAt(x.id, i));
  const alerts = all.filter((f) => f.st === "alert").length;
  const forecasts = all.filter((f) => f.st === "forecast").length;
  $("alarmCount").textContent = alerts;
  $("alarmWord").textContent = tp("alarm.word", alerts);
  $("alarmSub").textContent = forecasts ? `+ ${forecasts} ${tp("alarm.forecast", forecasts)}` : t("alarm.network");
  $("alarmPill").classList.toggle("calm", alerts === 0);

  if (stage) {
    for (const x of telemetryTrains) {
      const c = ctx(x.id);
      const statuses = statusesAt(x.id, i);
      for (const p of c.positions) {
        const st = statuses.get(p);
        stage.setStatus(x.id, p, st);
        const r = c.tel.reading(p, i);
        stage.setAlertLabel(
          x.id,
          p,
          st === "alert"
            ? `<b>! ${x.spec.number} · ${c.label.get(p)}</b><span>${t("ex.head.alert", { dev: signed(r.deviation) })}</span>`
            : st === "forecast"
              ? `<b>↗ ${x.spec.number} · ${c.label.get(p)}</b><span>${t("sensor.forecast")} ${fmtC(r.forecastAbsDeviation30m)}</span>`
              : "",
        );
      }
    }
    for (const x of TRAINS) {
      if (!x.telemetry.instrumentedPositions.length)
        for (const p of ctx(x.id).positions) stage.setStatus(x.id, p, "nodata");
      const tag = trainTag(x.id);
      stage.setTrainTag(x.id, tag.html, tag.className);
    }
  }
  renderLeft();
  renderConsist();
  renderCar();
  renderDock(i);
}

const TABS = { fleet: "tabFleet", plan: "tabPlan", trains: "tabTrains", alerts: "tabAlerts", weather: "tabWeather" };
function renderLeft() {
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === state.tab)));
  for (const [tab, id] of Object.entries(TABS)) $(id).hidden = state.tab !== tab;
  if (state.tab === "fleet") renderFleet();
  if (state.tab === "plan") renderPlan();
  if (state.tab === "trains") renderTrains();
  if (state.tab === "alerts") renderAlerts();
}

// ---------- fleet ----------
const thousands = (km) => fmt(km / 1000, 0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const bar = (value, level) =>
  `<span class="bar ${level}" aria-hidden="true"><i style="width:${Math.max(4, value)}%"></i></span>`;

function renderFleet() {
  const k = fleet.kpis(state.frame);
  const tile = (value, label, sub, tag, cls = "") =>
    `<div class="kpi ${cls}"><b>${value}</b><span>${esc(label)}</span><small>${esc(sub)} <em class="src ${tag}">${esc(t(`rank.${tag}`))}</em></small></div>`;
  $("kpis").innerHTML =
    tile(
      `${fmt(k.readiness, 1)}%`,
      t("kpi.ready"),
      t("kpi.ready.sub", { thr: RISK_HIGH }),
      "scenario",
      k.high ? "warn" : "",
    ) +
    tile(k.detachments, t("kpi.detach"), t("kpi.detach.sub"), "scenario") +
    tile(k.kmPerDay.toLocaleString("ru-RU"), t("kpi.km"), t("kpi.km.sub"), "schedule") +
    tile(`${k.measured + ESTIMATED}/${k.total}`, t("kpi.data"), t("kpi.data.sub", { n: k.measured, e: ESTIMATED }), "measured");
  document
    .querySelectorAll("[data-node]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.node === state.node)));
  const list = fleet.ranking(state.frame, state.node);
  const shown = list.slice(0, 25);
  $("rankList").innerHTML =
    shown
      .map((car, k2) => {
        const x = TRAIN.get(car.trainId);
        const score = state.node === "all" ? car.risk : car.nodes[state.node].value;
        const top = state.node === "all" ? car.top : state.node;
        const level = riskLevel(score);
        const measured = car.nodes[top].measured;
        const nodes = NODES.map((n) => {
          const v = car.nodes[n].value;
          return `<span class="nd ${riskLevel(v)}${n === top ? " top" : ""}" title="${esc(t(`node.${n}`))}: ${v}"><i aria-hidden="true">${NODE_ICON[n]}</i>${v}</span>`;
        }).join("");
        const sel = car.trainId === state.trainId && car.position === state.selected ? " sel" : "";
        return `<li><button type="button" class="rank-item ${level}${sel}" data-train="${car.trainId}" data-car="${car.position}" aria-label="${esc(t("rank.aria", { train: x.spec.number, car: car.label }))}">
          <span class="rk-no">${k2 + 1}</span>
          <span class="rk-main"><b>${esc(x.spec.number)} · ${car.label}</b> <small>${esc(t(`node.${top}`))}</small>
            <span class="rk-nodes">${nodes}</span>
            <small class="rk-meta">${esc(typeLabel(car.type))} · ${esc(t("rank.meta", { y: car.year, km: thousands(car.mileage) }))}</small></span>
          <span class="rk-score"><b>${score}</b><em class="src ${measured ? "measured" : "scenario"}">${esc(t(measured ? "rank.measured" : "rank.scenario"))}</em></span>
        </button></li>`;
      })
      .join("") + `<li class="rank-more">${esc(t("rank.shown", { n: shown.length, total: list.length }))}</li>`;
}

// ---------- plan and economics ----------
function routeName(route) {
  const x = route.trains[0];
  return trainName(x);
}
function planRows() {
  return fleet.plan(state.frame, state.planCars);
}
function renderPlan() {
  document
    .querySelectorAll("[data-plancars]")
    .forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.plancars) === state.planCars)));
  const { rows, weights, leftover } = planRows();
  $("planList").innerHTML =
    rows
      .map((row, k) => {
        const x = row.trains[0];
        const kind = row.parts.age >= 0.5 ? "replace" : "capacity";
        const chips = [
          t("plan.r.age", { y: fmt(row.age, 1) }),
          t("plan.r.risk", { r: Math.round(row.risk) }),
          row.high ? t("plan.r.high", { n: row.high }) : "",
          `${t("plan.r.load", { l: row.load })} · ${t("rank.scenario")}`,
          `${t("plan.r.rev", { v: fmt(row.revenue, 2) })} · ${t("rank.scenario")}`,
        ]
          .filter(Boolean)
          .map((c) => `<span class="tr-chip">${esc(c)}</span>`)
          .join("");
        return `<li><button type="button" class="plan-item${row.blocks ? " got" : ""}" data-route="${x.id}" title="${esc(t("plan.open"))}">
          <span class="pl-rank">${k + 1}</span>
          <span class="pl-main"><b>${esc(routeName(row))}</b>
            <small>${esc(t("plan.route", { pair: `№${row.pair}`, km: row.km, cars: row.carsInService }))} · ${esc(L(TRAIN.get(x.id).stock.label))}</small>
            <span class="pl-score">${bar(row.score, riskLevel(row.score))}<em>${esc(t("plan.score"))} ${row.score}</em></span>
            <span class="tr-chips">${chips}</span></span>
          <span class="pl-block">${row.blocks ? `<b>${esc(t("plan.block"))}</b><small>${esc(t(`plan.kind.${kind}`))}</small>` : `<small>${esc(t("plan.none"))}</small>`}</span>
        </button></li>`;
      })
      .join("") + (leftover ? `<li class="rank-more">${esc(t("plan.leftover", { n: leftover }))}</li>` : "");
  $("planWeights").textContent = t("plan.weights", {
    a: fmt(weights.age, 2),
    r: fmt(weights.risk, 2),
    d: fmt(weights.demand, 2),
  });
  renderEcon();
}

function renderEcon() {
  const e = state.econ;
  const out = economics({ detachments: e.detachments, share: e.share, cost: e.cost, rtCost: e.rt });
  const mln = (v) => `${fmt(v, 1)} ${t("unit.mln")}`;
  $("econOut").innerHTML = `
    <div><span>${esc(t("econ.prevented"))}</span><b>${fmt(out.prevented, 0)}</b></div>
    <div><span>${esc(t("econ.saved"))}</span><b>${mln(out.saved)}</b></div>
    <div class="${out.net >= 0 ? "pos" : "neg"}"><span>${esc(t("econ.net"))}</span><b>${out.net >= 0 ? "+" : "−"}${mln(Math.abs(out.net))}</b></div>
    <p class="econ-break">${esc(t("econ.break", { n: Number.isFinite(out.breakEven) ? Math.ceil(out.breakEven) : "—" }))}</p>`;
}

function downloadPlan() {
  const { rows } = planRows();
  const head = [
    "rank",
    "pair",
    "route",
    "stock",
    "km",
    "cars",
    "age_years",
    "mean_risk",
    "high_risk_cars",
    "load_pct_scenario",
    "revenue_index_scenario",
    "score",
    "new_cars",
  ];
  const lines = rows.map((r, k) =>
    [
      k + 1,
      r.pair,
      routeName(r),
      r.stock,
      r.km,
      r.carsInService,
      r.age.toFixed(1),
      Math.round(r.risk),
      r.high,
      r.load,
      r.revenue,
      r.score,
      r.blocks * BLOCK,
    ]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(","),
  );
  const blob = new Blob([`﻿${head.join(",")}\n${lines.join("\n")}\n`], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "rt-plan-new-cars-scenario.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- trains, alerts, weather ----------
function runText(x, run) {
  return run.state === "running"
    ? t("run.running", { p: Math.round(run.progress * 100), km: x.route.km })
    : run.state === "before"
      ? t("run.before", {
          date: formatLocal(Date.parse(run.meta.depart + ":00Z")).date,
          time: run.meta.depart.slice(11),
        })
      : t("run.arrived");
}

function renderTrains() {
  const ms = nowMs();
  $("trainsList").innerHTML = TRAINS.map((x) => {
    const run = runOf(x.id, ms);
    const c = ctx(x.id);
    const flagged = telemetryTrains.includes(x) ? flaggedAt(x.id, state.frame) : [];
    const alerts = flagged.filter((f) => f.st === "alert");
    const wx = weatherAtTrain(x.id, ms);
    const tel = x.telemetry.instrumentedPositions.length
      ? `<span class="tr-chip tel">${esc(t("chip.sensors", { n: x.telemetry.instrumentedPositions.length, total: c.cars.length }))}</span><span class="tr-chip est">${esc(t("chip.estimated", { n: c.positions.filter((p) => c.virt.covers(p)).length }))}</span>`
      : `<span class="tr-chip none">${esc(t("telemetry.none"))}</span>`;
    return `<li><button type="button" class="train-item${x.id === state.trainId ? " sel" : ""}${alerts.length ? " alert" : ""}" data-train="${x.id}">
      <span class="tr-no">${esc(x.spec.number)}</span>
      <span class="tr-main"><b>${esc(trainName(x))}</b>
        <small>${esc(L(x.stock.label))} · ${esc(t("run.cars", { n: c.cars.length }))} · ${esc(runText(x, run))}</small>
        <span class="tr-chips">${tel}${alerts.length ? `<span class="tr-chip alert">! ${esc(t("view.car"))} ${alerts.map((a) => c.label.get(a.p)).join(", ")}</span>` : ""}${
          wx.risks.length
            ? `<span class="tr-chip wx">${esc(wx.risks[0].label)} · ${esc(L(wx.station.name))}</span>`
            : ""
        }</span>
      </span></button></li>`;
  }).join("");
}

function renderAlerts() {
  const i = state.frame;
  const items = telemetryTrains.flatMap((x) =>
    flaggedAt(x.id, i).map(({ id, p, st }) => {
      const c = ctx(id);
      const ex = explainAt(id, p, i);
      return `<li><button type="button" class="alert-item ${st}${id === state.trainId && p === state.selected ? " sel" : ""}" data-train="${id}" data-car="${p}">
      <span class="ai-ico" aria-hidden="true">${STATUS[st].icon}</span>
      <span class="ai-main"><b>${esc(t("alerts.item", { train: x.spec.number, car: c.label.get(p), status: STATUS[st].label.toLowerCase() }))}</b><span>${esc(ex.headline)}</span>
      <small>${esc(t("alerts.measured", { time: sourceLabel(c.tel.frameLabel(i)), source: `${c.tel.meta.name} ${c.tel.meta.vehicle}` }))}</small></span><span class="ai-go" aria-hidden="true">→</span></button></li>`;
    }),
  );
  if (!items.length) items.push(`<li class="alert-empty">${esc(t("alerts.empty"))}</li>`);
  const silent = TRAINS.filter((x) => !x.telemetry.instrumentedPositions.length).length;
  $("alertsList").innerHTML =
    items.join("") +
    (silent ? "" : `<li class="alert-nodata"><span class="ai-ico" aria-hidden="true">≈</span><span>${esc(t("alerts.estimates"))}</span></li>`) +
    `<li class="alert-nodata"${silent ? "" : " hidden"}><span class="ai-ico" aria-hidden="true">∅</span><span>${esc(t("alerts.silent", { n: silent, word: tp("word.train", silent) }))}</span></li>`;
}

function wxLine(w) {
  return `${fmt(w.t, 0)} °C · ${t("rule.gusts", { g: fmt(w.gust, 0) })}${w.snow ? t("wx.snow", { s: fmt(w.snow, 1) }) : ""}`;
}

function renderWeather(ms) {
  const mode = WEATHER_MODES[state.weatherMode];
  document
    .querySelectorAll("[data-wxmode]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wxmode === state.weatherMode)));
  $("wxSource").textContent = t("wx.retrieved", {
    source: mode.long,
    time: weather.retrieved?.slice(0, 16).replace("T", " "),
  });
  const rows = TRAINS.map((x) => ({ x, ...weatherAtTrain(x.id, ms) })).filter((r) => r.w);
  $("wxList").innerHTML = rows
    .map(({ x, station, w, risks }) => {
      return `<li class="wx-row lvl${wxLevel(risks)}"><button type="button" data-train="${x.id}"><b>${esc(x.spec.number)}</b><span>${esc(L(station.name))}</span>
        <span class="wx-val">${fmt(w.t, 0)}°</span><span class="wx-val">${fmt(w.gust, 0)} ${t("unit.ms")}</span><span class="wx-val">${w.snow ? `${fmt(w.snow, 1)} ${t("unit.cmh")}` : "—"}</span>
        <small>${risks.length ? riskText(risks) : esc(t("wx.none"))}</small></button></li>`;
    })
    .join("");
  if (stage) {
    for (const s of weather.stations) {
      const w = weather.at(state.weatherMode, s.id, ms);
      const risks = weather.risks(w);
      stage.setStationWeather(
        s.id,
        w ? `${fmt(w.t, 0)}° · ${fmt(w.gust, 0)} ${t("unit.ms")}${w.snow >= 0.1 ? t("wx.snowshort") : ""}` : "",
        `station${s.major ? " terminal" : ""} wx${wxLevel(risks)}`,
      );
    }
    const here = weatherAtTrain(state.trainId, ms);
    stage.setWeatherFx(here.w);
    stage.setDaylight(daylight(ms));
  }
  if (state.tab === "trains") renderTrains();
  renderTop();
}

// ---------- consist strip ----------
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
    const est = st === "estimate" ? c.virt.estimate(cell.p, state.frame) : null;
    const selected = cell.p === state.selected;
    const type = c.car.get(cell.p).type;
    const value = r ? `${fmt(r.interior)}°` : est ? `≈${fmt(est.interior)}°` : type === "generator" ? t("strip.generator") : t("strip.nodata");
    const key = `${st}|${selected}|${value}|${getLang()}`;
    if (key === cell.key) continue;
    cell.key = key;
    cell.btn.className = `cs-car t-${type} ${st}${selected ? " sel" : ""}`;
    cell.btn.setAttribute("aria-pressed", String(selected));
    cell.ico.textContent = STATUS[st].icon;
    cell.val.textContent = value;
    cell.btn.setAttribute(
      "aria-label",
      t("strip.aria", { n: c.label.get(cell.p), type: typeLabel(type), status: STATUS[st].label }) +
        (r ? t("strip.cabin", { t: fmtC(r.interior) }) : est ? t("strip.cabin", { t: `≈${fmtC(est.interior)}` }) : ""),
    );
  }
}

// ---------- car panel ----------
function sensorCell(label, value, tag, kind = "measured") {
  return `<div class="sensor ${kind}"><span>${esc(label)}</span><b>${value}</b><small>${esc(tag)}</small></div>`;
}

/** Measured channels: one list feeds the panel cells and the 3D sensor pins. */
const SENSORS = ["interior", "setpoint", "outdoor", "supply"];

function renderTop() {
  const x = C().t;
  $("tripNo").textContent = t("trip.no", { n: numberOnly(x) });
  $("tripRoute").textContent = trainName(x);
}

/** Fleet view of this car: four node indices, with the measured one marked. */
function nodesBlock(p) {
  const car = FLEET_CAR.get(`${state.trainId}-${p}`);
  if (!car) return "";
  const nodes = fleet.nodesOf(car, state.frame);
  const rows = NODES.map((n) => {
    const v = nodes[n].value;
    return `<li class="${riskLevel(v)}"><i aria-hidden="true">${NODE_ICON[n]}</i><span>${esc(t(`node.${n}`))}</span>${bar(v, riskLevel(v))}<b>${v}</b><em class="src ${nodes[n].measured ? "measured" : "scenario"}">${esc(t(nodes[n].measured ? "rank.measured" : "rank.scenario"))}</em></li>`;
  }).join("");
  return `<section class="nodes"><h3>${esc(t("car.nodes"))}</h3><ul>${rows}</ul>
    <p class="muted small">${esc(t("car.year", { y: car.year, km: thousands(car.mileage) }))}</p></section>`;
}

function renderCar() {
  const c = C();
  const x = c.t;
  const tel = c.tel;
  const p = state.selected;
  const i = state.frame;
  const r = tel.reading(p, i);
  const st = statusAt(c, p, i);
  const est = st === "estimate" ? c.virt.estimate(p, i) : null;
  const ex = explainAt(state.trainId, p, i);
  const car = c.car.get(p);
  const ms = nowMs();
  const run = runOf(x.id, ms);
  const here = weatherAtTrain(x.id, ms);
  $("carTitle").textContent = t("car.title", { n: c.label.get(p) });
  const badge = $("carBadge");
  badge.className = `badge ${st}`;
  const binding = tel.binding(p);
  badge.innerHTML = `<span aria-hidden="true">${STATUS[st].icon}</span> ${esc(binding && !r ? t("car.nomeasure") : STATUS[st].label)}`;

  const trainLine = `<p class="car-train"><b>${esc(x.spec.number)} ${esc(trainName(x))}</b> · ${esc(typeLabel(car.type))}${car.women ? esc(t("car.women")) : ""}</p>`;
  const flagged = STATUS[st].flagged;
  const check = c.virt.accuracy();
  const doCard = est
    ? `<div class="do-card estimate">
      <small>${esc(t("car.do"))}</small>
      <b>${esc(t("est.action"))}</b>
      <p class="do-head">${esc(t("est.head", { t: fmtC(est.interior), band: fmt(est.band), n: est.from }))}</p>
      <p>${esc(t("est.action.text"))}</p>
    </div>`
    : `<div class="do-card ${st}">
      <small>${esc(t("car.do"))}</small>
      <b>${esc(ex.action.title)}</b>
      <p class="do-head">${esc(ex.headline)}</p>
      <p>${esc(ex.action.text)}</p>
      ${flagged && r ? `<button type="button" class="btn primary" id="fixCheck">${esc(t("action.fix"))}</button>` : ""}
      ${!r && !est && nearestInstrumented(p) != null ? `<button type="button" class="btn ghost" data-car="${nearestInstrumented(p)}">${esc(t("car.nearest", { n: c.label.get(nearestInstrumented(p)) }))}</button>` : ""}
    </div>`;
  const wxCard = here.w
    ? `<div class="tw-wx lvl${wxLevel(here.risks)}">
        <span>${esc(t("wx.at", { station: L(here.station.name), mode: WEATHER_MODES[state.weatherMode].label }))}</span>
        <b>${esc(wxLine(here.w))}</b>
        <small>${here.risks.length ? riskText(here.risks) : esc(t("wx.none"))}</small>
      </div>`
    : "";

  const provenance = binding
    ? t("car.source", { name: tel.meta.name, vehicle: binding.vehicle, coach: binding.coach, pos: c.label.get(p) }) +
      (r
        ? t("car.measured", {
            time: sourceLabel(r.measuredAt),
            year: tel.meta.yearHidden ? t("car.yearhidden") : "",
            step: tel.meta.stepMinutes,
          })
        : "")
    : t("car.unbound", { pos: c.label.get(p) });
  const gap = tel.gapBeforeMinutes(i);
  const stateText =
    run.state === "running"
      ? t("th.running", { p: Math.round(run.progress * 100) })
      : run.state === "before"
        ? t("th.before", { time: run.meta.depart.slice(11) })
        : t("th.arrived");
  const info = `<details class="info"><summary>ⓘ ${esc(t("car.info"))}</summary>
      <p class="prov"><span class="dot ${binding ? "replay" : "none"}" aria-hidden="true"></span>${esc(provenance)}${binding && gap ? ` <em>${esc(t("car.gapbefore", { dur: durationLabel(gap) }))}</em>` : ""}</p>
      ${r && r.forecastAbsDeviation30m == null ? `<p>${esc(tel.meta.forecastNote)}</p>` : ""}
      ${
        r && here.w
          ? `<p class="mismatch">${t("car.mismatch", { sensor: esc(fmtC(r.outdoor)), station: esc(L(here.station.name)), real: esc(fmtC(here.w.t, 0)) })}</p>`
          : ""
      }
      <p>${esc(L(x.stock.label))} · ${esc(t(`freq.${x.spec.frequency}`))} · ${esc(stateText)}</p>
      <p>${esc(x.consist.meta.label)}${x.consist.meta.source ? ` <a href="${esc(x.consist.meta.source)}" target="_blank" rel="noopener">${esc(t("th.source"))}</a>` : ""} ${t("th.position", { link: `<a href="${esc(x.spec.schedule_source)}" target="_blank" rel="noopener">↗</a>` })}${x.spec.parity_note ? ` ${esc(L(x.spec.parity_note))}` : ""}</p>
    </details>`;

  let html = trainLine + doCard;
  if (est) {
    html += `<div class="sensors">
        ${SENSORS.map((s) => sensorCell(t(`sensor.${s}`), `≈${fmtC(est[s])}`, t("sensor.estimate"), "estimate")).join("")}
        ${sensorCell(t("sensor.deviation"), `≈${signed(est.deviation)} °C`, `±${fmt(est.band)} °C`, "estimate")}
        ${sensorCell(t("sensor.forecast"), "—", t("sensor.hidden"), "empty")}
      </div>
      ${check ? `<p class="est-check">${esc(t("est.check", { mae: fmt(check.mae, 2), base: fmt(check.baseline, 2), n: check.n }))}</p>` : ""}`;
  } else if (!r) {
    html += `<div class="nodata-card"><div class="nd-big" aria-hidden="true">∅</div><div><b>${esc(binding ? t("car.nodatastep") : t("status.nodata"))}</b><p>${esc(ex.facts[0].text)}</p></div></div>
      <div class="sensors">${SENSORS.map((s) => sensorCell(t(`sensor.${s}`), "—", t("sensor.nosignal"), "empty")).join("")}${sensorCell(t("sensor.forecast"), "—", t("sensor.noforecast"), "empty")}</div>`;
  } else {
    html += `<div class="sensors">
        ${SENSORS.map((s) => sensorCell(t(`sensor.${s}`), fmtC(r[s]), t("sensor.measured"))).join("")}
        ${sensorCell(t("sensor.deviation"), `${signed(r.deviation)} °C`, t("sensor.calc"), "derived")}
        ${
          r.forecastAbsDeviation30m != null
            ? sensorCell(
                t("sensor.forecast"),
                fmtC(r.forecastAbsDeviation30m),
                t("sensor.model", { mae: fmt(MODEL_MAE_C, 2) }),
                "forecast",
              )
            : sensorCell(t("sensor.forecast"), "—", t("sensor.hidden"), "empty")
        }
      </div>
      <div class="chart-wrap">${deviationChart(tel, p, i)}</div>
      <section class="why ${st}"><h3>${esc(flagged ? t(`why.${st}`) : t("car.state"))}</h3>
      <ul class="facts">${ex.facts.map((f) => `<li>${esc(f.text)}</li>`).join("")}</ul>
      ${ex.hypotheses.length ? `<div class="hyp"><small>${esc(t("car.hypotheses"))}</small><ul>${ex.hypotheses.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}</section>
      ${exceedanceBlock(p, i)}`;
  }
  html += wxCard + nodesBlock(p);
  const records = maintenance.list().filter((rec) => (rec.train ?? "3") === state.trainId && rec.position === p);
  if (records.length)
    html += `<div class="car-records"><small>${esc(t("car.records"))}</small>${records.slice(0, 3).map(recordHtml).join("")}</div>`;
  html += info;
  const open = $("carBody").querySelector("details.info")?.open;
  $("carBody").innerHTML = html;
  if (open) $("carBody").querySelector("details.info").open = true;
  if (stage) {
    stage.setInterior(r ?? est, st);
    for (const s of SENSORS) {
      const pin = t(`sensor.${s}`).replace(/ \(.*\)$/, "");
      const value = r
        ? `<b>${fmtC(r[s])}</b><small>${esc(t("sensor.measured"))}</small>`
        : est
          ? `<b>≈${fmtC(est[s])}</b><small>${esc(t("sensor.estimate"))}</small>`
          : `<b>${esc(t("sensor.nosignal"))}</b>`;
      stage.setLabel(`pin-${s}`, `<span>${esc(pin)}</span>${value}`, `pin pin-${s} ${r || est ? st : "nodata"}`);
    }
  }
}

function exceedanceBlock(p, i) {
  const runs = runsOf(state.trainId, p);
  const tel = C().tel;
  if (!runs.length)
    return `<div class="exc"><small>${esc(t("exc.title"))}</small><p>${esc(t("exc.none", { n: N, thr: fmt(THRESHOLD_C) }))}</p></div>`;
  const next = runs.find((run) => run.start > i) || runs[0];
  const inRun = runs.find((run) => i >= run.start && i <= run.end);
  const list = runs
    .slice(0, 4)
    .map(
      (run) => `<li><button type="button" class="exc-jump${inRun === run ? " here" : ""}" data-frame="${run.peak}">
      <span>${sourceLabel(tel.frameLabel(run.start))}</span><b>${signed(run.peakReading.deviation, 2)} °C</b><small>${durationLabel(run.minutes)}</small></button></li>`,
    )
    .join("");
  return `<div class="exc"><small>${esc(t("exc.title"))}${esc(t("exc.count", { n: runs.length, word: tp("word.episode", runs.length) }))}</small>
    <ul>${list}</ul>${runs.length > 4 ? `<p class="muted">${esc(t("exc.more", { n: runs.length - 4 }))}</p>` : ""}
    ${inRun ? `<p class="exc-now">${esc(t("exc.now"))}</p>` : `<button type="button" class="btn ghost" data-frame="${next.peak}">${esc(t("exc.jump", { time: sourceLabel(tel.frameLabel(next.peak)) }))}</button>`}</div>`;
}

function nearestInstrumented(p) {
  const list = C().tel.instrumentedPositions;
  if (!list.length) return null;
  return list.reduce((best, q) => (Math.abs(q - p) < Math.abs(best - p) ? q : best), list[0]);
}

// ---------- journal ----------
const VERDICTS = { confirmed_hvac: "hvac", sensor: "sensor", not_confirmed: "no" };

function recordHtml(rec) {
  const created = new Date(rec.createdAt);
  const wall = `${pad(created.getHours())}:${pad(created.getMinutes())}`;
  const x = TRAIN.get(rec.train ?? "3");
  const verdict = rec.engineerVerdict
    ? `<p class="rec-verdict">${esc(t("rec.verdict", { text: t(`verdict.${VERDICTS[rec.engineerVerdict]}.text`) }))}<br><span>${esc(t("rec.ready") + notSent())}</span></p>`
    : `<div class="rec-actions"><small>${esc(t("rec.engineer"))}</small>${Object.entries(VERDICTS)
        .map(
          ([k, v]) =>
            `<button type="button" class="btn tiny" data-verdict="${k}" data-rec="${rec.id}">${esc(t(`verdict.${v}`))}</button>`,
        )
        .join("")}</div>`;
  return `<article class="rec ${rec.status}"><header><b>${rec.id}</b><span>${esc(t("rec.head", { train: x?.spec.number ?? "", car: pad(rec.position), time: rec.sourceTime }))}</span></header>
    <p>${esc(rec.summary)}</p><p class="rec-meta">${esc(t("rec.meta", { i: fmtC(rec.snapshot.interior), s: fmtC(rec.snapshot.setpoint), sup: fmtC(rec.snapshot.supply), f: fmtC(rec.snapshot.forecast) }))}${
      rec.weather ? `<br>${esc(t("rec.weather", { w: rec.weather }))}` : ""
    }<br>${esc(t("rec.created", { time: wall, state: rec.engineerVerdict ? t("rec.checked") : t("rec.waiting") }))}</p>${verdict}</article>`;
}

function renderJournal() {
  const list = maintenance.list();
  $("journalCount").textContent = list.length;
  $("journalList").innerHTML = list.length
    ? list.map(recordHtml).join("")
    : `<p class="muted">${esc(t("journal.empty"))}</p>`;
}

// ---------- dock ----------
function renderDock(i) {
  const tel = C().tel;
  const time = formatLocal(nowMs());
  $("timeline").value = String(i);
  $("timeline").setAttribute(
    "aria-valuetext",
    t("timeline.value", { n: i + 1, total: N, time: `${time.date} ${time.clock}` }),
  );
  $("srcClock").textContent = sourceLabel(tel.frameLabel(i));
  $("stepLabel").textContent = t("src.step", { n: i + 1, total: N });
  const gap = tel.gapBeforeMinutes(i);
  $("gapChip").hidden = !gap;
  if (gap) $("gapChip").textContent = t("src.gap", { dur: durationLabel(gap) });
}

function drawTimelineMarks() {
  const canvas = $("timelineMarks");
  const c = C();
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const ctx2d = canvas.getContext("2d");
  ctx2d.scale(ratio, ratio);
  ctx2d.clearRect(0, 0, w, h);
  const xOf = (i) => 8 + (i / (N - 1)) * (w - 16);
  const has = c.tel.instrumentedPositions.length > 0;
  for (let i = 0; i < N; i++) {
    const worst = has ? c.worstAt[i] : "nodata";
    ctx2d.globalAlpha = worst === "ok" || worst === "nodata" ? 0.35 : 1;
    ctx2d.fillStyle = STATUS[worst].color;
    const height = worst === "ok" || worst === "nodata" ? 4 : 10;
    ctx2d.fillRect(xOf(i) - 1, h - height, 2, height);
    if (c.tel.gapBeforeMinutes(i) > 0) {
      ctx2d.globalAlpha = 1;
      ctx2d.fillStyle = "#c9d6db";
      ctx2d.fillRect(xOf(i - 0.5) - 0.5, 0, 1, h);
    }
  }
}

// ---------- actions ----------
function setPlaying(on) {
  state.playing = on;
  $("playBtn").setAttribute("aria-label", on ? t("pause") : t("play"));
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
  announce(t("announce.train", { train: c.t.spec.number, name: trainName(c.t) }));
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
  announce(
    t("announce.car", { car: C().label.get(p), status: STATUS[statusOf(C().tel.reading(p, state.frame))].label }),
  );
}

function openCar(trainId, p, opts) {
  if (trainId !== state.trainId) selectTrain(trainId, { fly: false });
  selectCar(p, opts);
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
  if (!r) return null;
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
    weather: here.w ? `${L(here.station.name)}: ${wxLine(here.w)} (Open-Meteo)` : null,
    source: `${c.tel.meta.name} ${c.tel.meta.vehicle}`,
  });
  renderJournal();
  renderCar();
  toast(
    `${t("toast.created", { id: rec.id, train: esc(c.t.spec.number), car: c.label.get(p) })} <button type="button" class="link" data-open-journal>${esc(t("toast.open"))}</button>`,
  );
  announce(t("announce.created", { id: rec.id }));
  return rec;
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
  document.querySelector(`#${TABS[tab]}`)?.scrollTo({ top: 0 });
}

function setWeatherMode(mode) {
  state.weatherMode = mode;
  state.hourKey = "";
  updatePositions(true);
  renderCar();
}

function switchLang(next) {
  setLang(next);
}
onLang(() => {
  applyStatic();
  stripTrain = null;
  setPlaying(state.playing);
  stage?.relabelStations();
  state.hourKey = "";
  updatePositions(true);
  renderWeather(nowMs());
  renderJournal();
  renderFrame(true);
  if (state.demo >= 0) renderDemo();
});

// ---------- opening: whole network first, then fly into the worst alarm ----------
let introTimers = [];
function stopIntro() {
  introTimers.forEach(clearTimeout);
  introTimers = [];
  $("introBar").hidden = true;
}
function playIntro() {
  const alerts = telemetryTrains.flatMap((x) => flaggedAt(x.id, state.frame)).filter((f) => f.st === "alert");
  $("introHead").textContent = t("intro.head", {
    cars: fleet.cars.length,
    trains: TRAINS.length,
    alerts: alerts.length,
    word: tp("alarm.word", alerts.length),
  });
  $("introSub").textContent = t("intro.sub", { m: fleet.kpis(state.frame).measured, e: ESTIMATED });
  $("introBar").hidden = false;
  if (reducedMotion) {
    introTimers.push(setTimeout(stopIntro, 6000));
    return;
  }
  const top = alerts.find((f) => f.id === state.trainId) ?? alerts[0];
  const step = (ms, fn) => introTimers.push(setTimeout(() => !state.userCamera && state.demo < 0 && fn(), ms));
  step(2400, () => {
    if (top) openCar(top.id, top.p, { fly: false, pause: false });
    setView("train");
  });
  step(5200, () => setView("car"));
  introTimers.push(setTimeout(() => ($("introBar").hidden = true), 7600));
}
["pointerdown", "keydown", "wheel"].forEach((type) =>
  window.addEventListener(type, () => introTimers.length && stopIntro(), { capture: true, once: false }),
);

// ---------- demo mode (presentation path, one step per clicker press) ----------
const firstRun = (trainId, p, after = 0) => {
  const runs = runsOf(trainId, p);
  return (runs.find((r) => r.peak >= after) ?? runs[0])?.peak ?? state.frame;
};
/** First replay frame where the blizzard archive puts a storm (level 2) on a train's section, train No. 3 first. */
let stormCache = null;
function stormFrame() {
  if (stormCache != null) return stormCache;
  const order = [sources.primary, ...TRAINS.filter((x) => x !== sources.primary)];
  for (const x of order) {
    for (let f = 0; f < N; f++) {
      const ms = clock.at(f / (N - 1));
      const station = stationAtTrain(x.id, ms);
      const w = station ? weather.at("blizzard_2026_03", station.id, ms) : null;
      if (runOf(x.id, ms).state === "running" && wxLevel(weather.risks(w)) >= 2) return (stormCache = { f, id: x.id });
    }
  }
  return (stormCache = { f: state.frame, id: sources.primary.id });
}
const alarmFrame = () => firstRun("3", 3);
/** Each step sets everything it shows, so Back and Next always land on the same screen. */
const DEMO = [
  { tab: "fleet", train: "3", car: 3, frame: alarmFrame, view: "network" },
  { tab: "fleet", train: "3", car: 3, frame: alarmFrame, view: "train" },
  { tab: "fleet", train: "3", car: 3, frame: alarmFrame, view: "car" },
  { tab: "fleet", train: "3", car: 3, frame: alarmFrame, view: "car", record: true },
  { tab: "alerts", train: "3", car: 24, frame: () => firstRun("3", 24, 150), view: "car" },
  { tab: "alerts", train: "3", car: 23, frame: () => firstRun("3", 24, 150), view: "train" },
  { tab: "weather", wx: "blizzard_2026_03", train: () => stormFrame().id, car: 3, frame: () => stormFrame().f, view: "network" },
  { tab: "plan", train: "3", car: 3, frame: alarmFrame, view: "network" },
];
function applyDemo(step) {
  openJournal(false);
  setWeatherMode(step.wx ?? "now");
  const train = typeof step.train === "function" ? step.train() : step.train;
  if (train !== state.trainId) selectTrain(train, { fly: false });
  seek(step.frame());
  if (step.car != null) selectCar(step.car, { fly: false });
  setTab(step.tab);
  setView(step.view);
  if (step.view === "car") $("carBody").scrollTo({ top: 0 });
  if (step.record) {
    const time = sourceLabel(C().tel.frameLabel(state.frame));
    if (!maintenance.list().some((r) => r.train === "3" && r.position === 3 && r.sourceTime === time)) createRecord();
    openJournal(true);
  }
}
function renderDemo() {
  const k = state.demo;
  $("demoBar").hidden = k < 0;
  document.body.classList.toggle("demo-on", k >= 0);
  if (k < 0) return;
  $("demoStep").textContent = t("demo.step", { n: k + 1, total: DEMO.length });
  $("demoTitle").textContent = t(`demo.${k + 1}.t`);
  $("demoText").textContent = t(`demo.${k + 1}.x`);
  $("demoPrev").disabled = k === 0;
  $("demoNext").textContent = k === DEMO.length - 1 ? t("demo.exit") : t("demo.next");
}
function demoGo(k) {
  if (k >= DEMO.length || k < 0) {
    state.demo = -1;
    renderDemo();
    return;
  }
  state.demo = k;
  state.userCamera = true;
  setPlaying(false);
  applyDemo(DEMO[k]);
  renderDemo();
}

// ---------- events ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("button, a");
  if (!b) return;
  if (b.dataset.train && b.dataset.car) openCar(b.dataset.train, Number(b.dataset.car), { fly: true });
  else if (b.dataset.train) selectTrain(b.dataset.train);
  else if (b.dataset.route) {
    selectTrain(b.dataset.route, { fly: false });
    setView("network");
  } else if (b.dataset.car) selectCar(Number(b.dataset.car), { fly: true });
  else if (b.dataset.frame) seek(Number(b.dataset.frame));
  else if (b.dataset.view) setView(b.dataset.view);
  else if (b.dataset.speed) setSpeed(Number(b.dataset.speed));
  else if (b.dataset.tab) setTab(b.dataset.tab);
  else if (b.dataset.wxmode) setWeatherMode(b.dataset.wxmode);
  else if (b.dataset.lang) switchLang(b.dataset.lang);
  else if (b.dataset.node) {
    state.node = b.dataset.node;
    renderFleet();
  } else if (b.dataset.plancars) {
    state.planCars = Number(b.dataset.plancars);
    renderPlan();
  } else if (b.dataset.verdict) {
    maintenance.review(b.dataset.rec, b.dataset.verdict);
    renderJournal();
    renderCar();
    toast(esc(t("toast.verdict") + notSent()));
  } else if ("openJournal" in b.dataset) openJournal(true);
  else if (b.id === "fixCheck") createRecord();
});
document.addEventListener("input", (e) => {
  const key = e.target.dataset?.econ;
  if (!key) return;
  const v = Number(String(e.target.value).replace(",", "."));
  if (Number.isFinite(v) && v >= 0) {
    state.econ[key] = v;
    renderEcon();
  }
});
$("playBtn").addEventListener("click", () => setPlaying(!state.playing));
$("timeline").addEventListener("input", (e) => seek(Number(e.target.value)));
$("planCsv").addEventListener("click", downloadPlan);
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
  const k = (TRAINS.findIndex((x) => x.id === state.trainId) + delta + TRAINS.length) % TRAINS.length;
  selectTrain(TRAINS[k].id);
};
$("zoomIn").addEventListener("click", () => zoom(true));
$("zoomOut").addEventListener("click", () => zoom(false));
$("journalBtn").addEventListener("click", () => openJournal());
$("journalClose").addEventListener("click", () => openJournal(false));
$("helpBtn").addEventListener("click", () => toggleHelp());
$("helpClose").addEventListener("click", () => toggleHelp(false));
$("demoBtn").addEventListener("click", () => demoGo(state.demo >= 0 ? -1 : 0));
$("demoNext").addEventListener("click", () => demoGo(state.demo + 1));
$("demoPrev").addEventListener("click", () => demoGo(state.demo - 1));
$("demoExit").addEventListener("click", () => demoGo(-1));
$("alarmPill").addEventListener("click", () => {
  const top = telemetryTrains
    .flatMap((x) => flaggedAt(x.id, state.frame))
    .sort((a, b) => STATUS[b.st].rank - STATUS[a.st].rank)[0];
  if (top) openCar(top.id, top.p, { fly: true });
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
  // Presentation clickers send PageDown / PageUp. In demo mode the arrows step the demo too.
  if (state.demo >= 0 && !inField) {
    if (e.key === "PageDown" || e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      demoGo(state.demo + 1);
      return;
    }
    if (e.key === "PageUp" || e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      demoGo(state.demo - 1);
      return;
    }
  }
  if (inField && e.key !== "Escape") return;
  switch (e.key) {
    case " ":
      if (onButton) return;
      e.preventDefault();
      setPlaying(!state.playing);
      break;
    case "ArrowRight":
      e.preventDefault();
      seek(state.frame + 1);
      break;
    case "ArrowLeft":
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
    case "l":
    case "L":
    case "д":
    case "Д": {
      const k = LANGS.findIndex((l) => l.id === getLang());
      switchLang(LANGS[(k + 1) % LANGS.length].id);
      break;
    }
    case "PageDown":
      if (state.demo < 0) demoGo(0);
      break;
    case "?":
      toggleHelp();
      break;
    case "Escape":
      if (state.demo >= 0) demoGo(-1);
      else if (!$("help").hidden) toggleHelp(false);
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
applyStatic();
setPlaying(true);
setSpeed(1);
setView("network");
renderJournal();
renderFrame(true);
renderWeather(nowMs());
new ResizeObserver(drawTimelineMarks).observe($("timelineMarks"));
requestAnimationFrame(tick);
bootStage().then(() => {
  if (DEBUG)
    window.__rt = { stage, state, seek, selectCar, selectTrain, setView, setWeatherMode, demoGo, switchLang, fleet };
});
