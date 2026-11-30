import { createSources } from "./config.js";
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
const { telemetry: tel, position: posSource, consist, maintenance } = createSources(data);
const N = tel.frameCount;
const CARS = consist.cars();
const POSITIONS = CARS.map((c) => c.position);
const LABEL = new Map(CARS.map((c) => [c.position, c.label]));
const DEBUG = new URLSearchParams(location.search).has("debug");
const STEP_SECONDS = 1.4;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const runsCache = new Map();
const runsOf = (p) => {
  if (!runsCache.has(p)) runsCache.set(p, exceedanceRuns(tel, p));
  return runsCache.get(p);
};

/** Worst status per replay step, for the timeline marks. Computed once: history does not change. */
const worstAt = Array.from({ length: N }, (_, i) =>
  tel.instrumentedPositions
    .map((p) => statusOf(tel.reading(p, i)))
    .reduce((worst, st) => (STATUS[st].rank > STATUS[worst].rank ? st : worst), "ok"),
);
/** Explanations are pure functions of (position, step), memoized for the current step. */
let explainCache = new Map();
const explainAt = (p, i) => {
  if (!explainCache.has(p)) explainCache.set(p, explain(tel, p, i));
  return explainCache.get(p);
};
/** Flagged cars at step i: measured alerts first, then by deviation. Used by the list and the alarm button. */
const flaggedAt = (i, statuses = statusesAt(i)) =>
  POSITIONS.filter((p) => STATUS[statuses.get(p)].flagged)
    .map((p) => ({ p, st: statuses.get(p), r: tel.reading(p, i) }))
    .sort((a, b) => STATUS[b.st].rank - STATUS[a.st].rank || b.r.absDeviation - a.r.absDeviation);
/** Copy that depends on whether the maintenance adapter really sends records. */
const NOT_SENT = maintenance.meta.sendsToKtz ? "" : " В демо не передаётся.";
const YEAR_NOTE = tel.meta.yearHidden ? " (год скрыт)" : "";

const state = { t: 14, frame: -1, playing: true, speed: 1, selected: 3, view: "route", userCamera: false };

// ---------- 3D stage ----------
let stage = null;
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
      cars: CARS,
      tripLabel: `<b>№ 3/4</b><span>${CARS.length} ${plural(CARS.length, "позиция", "позиции", "позиций")} · replay</span>`,
      reducedMotion,
      debug: DEBUG,
      onPick: (p) => selectCar(p, { fly: true }),
      onUserCamera: () => {
        state.userCamera = true;
      },
    });
    stage.select(state.selected);
    stage.setView("route", { instant: true });
    stage.start();
    updateInsets();
    window.addEventListener("resize", updateInsets);
    renderFrame(true);
    document.body.classList.add("has-3d");
    if (!reducedMotion) {
      setTimeout(() => {
        if (!state.userCamera && state.view === "route") setView("train");
      }, 1500);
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
  stage.setInsets(0, desktop ? (open ? $("carPanel").offsetWidth + 12 : 52) : 0);
}

// ---------- rendering ----------
function statusesAt(i) {
  const out = new Map();
  for (const p of POSITIONS) out.set(p, statusOf(tel.reading(p, i)));
  return out;
}

function renderFrame(force = false) {
  const i = Math.min(N - 1, Math.floor(state.t));
  if (i === state.frame && !force) return;
  state.frame = i;
  explainCache = new Map();
  const statuses = statusesAt(i);

  // Top bar alarm count.
  const count = { alert: 0, forecast: 0, ok: 0, nodata: 0 };
  for (const st of statuses.values()) count[st] += 1;
  $("alarmCount").textContent = count.alert;
  $("alarmWord").textContent = plural(count.alert, "тревога", "тревоги", "тревог");
  $("alarmSub").textContent = count.forecast
    ? `+ ${count.forecast} ${plural(count.forecast, "прогноз", "прогноза", "прогнозов")}`
    : "сейчас";
  $("alarmPill").classList.toggle("calm", count.alert === 0);

  // 3D statuses and floating alert tags.
  if (stage) {
    for (const p of POSITIONS) {
      const st = statuses.get(p);
      stage.setStatus(p, st);
      const r = tel.reading(p, i);
      stage.setAlertLabel(
        p,
        st === "alert"
          ? `<b>! ${LABEL.get(p)}</b><span>${signed(r.deviation)} °C к уставке</span>`
          : st === "forecast"
            ? `<b>↗ ${LABEL.get(p)}</b><span>прогноз ${fmt(r.forecastAbsDeviation30m)} °C</span>`
            : "",
      );
    }
  }

  renderAlerts(i, statuses, count.nodata);
  renderConsist(statuses);
  renderCar();
  renderDock(i);
}

function renderAlerts(i, statuses, nodata) {
  const items = flaggedAt(i, statuses).map(({ p, st }) => {
    const ex = explainAt(p, i);
    return `<li><button type="button" class="alert-item ${st}${p === state.selected ? " sel" : ""}" data-car="${p}">
      <span class="ai-ico" aria-hidden="true">${STATUS[st].icon}</span>
      <span class="ai-main"><b>Вагон ${LABEL.get(p)} · ${STATUS[st].label.toLowerCase()}</b><span>${esc(ex.headline)}</span>
      <small>Измерено ${sourceLabel(tel.frameLabel(i))} · ${esc(tel.meta.name)}</small></span><span class="ai-go" aria-hidden="true">→</span></button></li>`;
  });
  if (!items.length)
    items.push(`<li class="alert-empty">✓ У ${tel.instrumentedPositions.length} вагонов с датчиками превышений нет</li>`);
  $("alertsList").innerHTML =
    items.join("") +
    `<li class="alert-nodata"><span class="ai-ico" aria-hidden="true">∅</span><span>${nodata} ${plural(nodata, "позиция", "позиции", "позиций")} без телеметрии. Значения не подставляются.</span></li>`;
}

let stripCells = null;
function renderConsist(statuses) {
  if (!stripCells) {
    const strip = $("consist");
    strip.innerHTML =
      '<div class="cs-loco" aria-hidden="true"><span>№3/4</span></div>' +
      CARS.map(
        (c) =>
          `<button type="button" class="cs-car" data-car="${c.position}" aria-pressed="false"><span class="cs-num">${c.label}</span><span class="cs-ico" aria-hidden="true"></span><span class="cs-val"></span></button>`,
      ).join("");
    stripCells = [...strip.querySelectorAll(".cs-car")].map((btn) => ({
      btn,
      p: Number(btn.dataset.car),
      ico: btn.querySelector(".cs-ico"),
      val: btn.querySelector(".cs-val"),
      key: "",
    }));
  }
  for (const cell of stripCells) {
    const st = statuses.get(cell.p);
    const r = tel.reading(cell.p, state.frame);
    const selected = cell.p === state.selected;
    const value = r ? `${fmt(r.interior)}°` : "нет данных";
    const key = `${st}|${selected}|${value}`;
    if (key === cell.key) continue;
    cell.key = key;
    cell.btn.className = `cs-car ${st}${selected ? " sel" : ""}`;
    cell.btn.setAttribute("aria-pressed", String(selected));
    cell.ico.textContent = STATUS[st].icon;
    cell.val.textContent = value;
    cell.btn.setAttribute("aria-label", `Вагон ${LABEL.get(cell.p)}: ${STATUS[st].label}${r ? `, салон ${fmtC(r.interior)}` : ""}`);
  }
}

function sensorCell(label, value, tag, kind = "measured") {
  return `<div class="sensor ${kind}"><span>${label}</span><b>${value}</b><small>${tag}</small></div>`;
}

/** Measured channels: one list feeds the panel cells and the 3D sensor pins. */
const SENSORS = [
  { key: "interior", label: "Салон", pin: "Салон" },
  { key: "setpoint", label: "Уставка", pin: "Уставка" },
  { key: "outdoor", label: "Снаружи", pin: "Снаружи" },
  { key: "supply", label: "Подача воздуха", pin: "Подача" },
];

function renderCar() {
  const p = state.selected;
  const i = state.frame;
  const r = tel.reading(p, i);
  const st = statusOf(r);
  const ex = explainAt(p, i);
  $("carTitle").textContent = `Вагон ${LABEL.get(p)}`;
  const badge = $("carBadge");
  badge.className = `badge ${st}`;
  badge.innerHTML = `<span aria-hidden="true">${STATUS[st].icon}</span> ${STATUS[st].label}`;
  const binding = tel.binding(p);
  const provenance = binding
    ? `Источник: ${esc(tel.meta.name)}, ${binding.vehicle}, вагон ${binding.coach} → условно на позиции ${LABEL.get(p)}. Измерено ${sourceLabel(r.measuredAt)}${YEAR_NOTE}, шаг ${tel.meta.stepMinutes} мин.`
    : `Позиция ${LABEL.get(p)} есть в сценарии состава, но датчики к ней не подключены.`;
  const gap = tel.gapBeforeMinutes(i);
  let html = `<p class="prov"><span class="dot ${binding ? "replay" : "none"}" aria-hidden="true"></span>${provenance}${binding && gap ? ` <em>Перед этим шагом пропуск ${durationLabel(gap)}.</em>` : ""}</p>`;

  if (!r) {
    html += `<div class="nodata-card"><div class="nd-big" aria-hidden="true">∅</div><div><b>Нет телеметрии</b><p>RT не заполняет недостающие датчики выдуманными числами. Поля ниже пустые не по ошибке: данных нет.</p></div></div>
      <div class="sensors">${SENSORS.map((s) => sensorCell(s.label, "—", "нет сигнала", "empty")).join("")}${sensorCell("Прогноз +30 мин", "—", "не строится без данных", "empty")}</div>
      <div class="action"><small>Что нужно</small><b>${ex.action.title}</b><p>${ex.action.text}</p></div>
      <button type="button" class="btn ghost" data-car="${nearestInstrumented(p)}">К ближайшему вагону с данными: ${LABEL.get(nearestInstrumented(p))} →</button>`;
  } else {
    html += `<section class="why ${st}"><h3>${st === "alert" ? "Почему тревога" : st === "forecast" ? "Почему внимание" : "Состояние"}</h3><p class="why-head">${esc(ex.headline)}</p>
      <ul class="facts">${ex.facts.map((f) => `<li>${esc(f.text)}</li>`).join("")}</ul>
      ${ex.hypotheses.length ? `<div class="hyp"><small>Гипотезы для инженера · не диагноз</small><ul>${ex.hypotheses.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}</section>
      <div class="sensors">
        ${SENSORS.map((s) => sensorCell(s.label, fmtC(r[s.key]), "измерено")).join("")}
        ${sensorCell("Отклонение", `${signed(r.deviation)} °C`, "расчёт: салон − уставка", "derived")}
        ${sensorCell("Прогноз +30 мин", fmtC(r.forecastAbsDeviation30m), `модель · MAE ±${fmt(MODEL_MAE_C, 2)}`, "forecast")}
      </div>
      <div class="chart-wrap">${deviationChart(tel, p, i)}</div>
      ${exceedanceBlock(p, i)}
      <div class="action ${st}"><small>Рекомендуемое действие</small><b>${ex.action.title}</b><p>${ex.action.text}</p>
      ${STATUS[st].flagged ? `<button type="button" class="btn primary" id="fixCheck">Зафиксировать проверку</button><small class="demo-note">${esc(maintenance.meta.label)}</small>` : ""}</div>`;
  }
  const records = maintenance.list().filter((rec) => rec.position === p);
  if (records.length) {
    html += `<div class="car-records"><small>Записи по вагону в журнале</small>${records.slice(0, 3).map(recordHtml).join("")}</div>`;
  }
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
  const runs = runsOf(p);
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
  return tel.instrumentedPositions.reduce(
    (best, q) => (Math.abs(q - p) < Math.abs(best - p) ? q : best),
    tel.instrumentedPositions[0],
  );
}

const VERDICTS = {
  confirmed_hvac: { button: "Неисправность кондиционера", text: "подтвердил неисправность климатической установки" },
  sensor: { button: "Неисправность датчика", text: "подтвердил неисправность датчика" },
  not_confirmed: { button: "Не подтверждено", text: "не подтвердил причину, наблюдение продолжается" },
};

function recordHtml(rec) {
  const created = new Date(rec.createdAt);
  const wall = `${pad(created.getHours())}:${pad(created.getMinutes())}`;
  const verdict = rec.engineerVerdict
    ? `<p class="rec-verdict">Инженер ${esc(VERDICTS[rec.engineerVerdict].text)}.<br><span>Готово к передаче в историю ТОиР.${NOT_SENT}</span></p>`
    : `<div class="rec-actions"><small>Решение инженера:</small>${Object.entries(VERDICTS)
        .map(
          ([k, v]) =>
            `<button type="button" class="btn tiny" data-verdict="${k}" data-rec="${rec.id}">${esc(v.button)}</button>`,
        )
        .join("")}</div>`;
  return `<article class="rec ${rec.status}"><header><b>${rec.id}</b><span>вагон ${LABEL.get(rec.position) ?? pad(rec.position)} · ${esc(rec.sourceTime)}</span></header>
    <p>${esc(rec.summary)}</p><p class="rec-meta">Салон ${fmtC(rec.snapshot.interior)} · уставка ${fmtC(rec.snapshot.setpoint)} · подача ${fmtC(rec.snapshot.supply)} · прогноз ${fmtC(rec.snapshot.forecast)}<br>Создано диспетчером в ${wall} · ${rec.engineerVerdict ? "проверено" : "ожидает инженера"}</p>${verdict}</article>`;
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
  $("timeline").value = String(i);
  $("timeline").setAttribute("aria-valuetext", `Шаг ${i + 1} из ${N}, измерение ${sourceLabel(tel.frameLabel(i))}`);
  $("srcClock").textContent = sourceLabel(tel.frameLabel(i));
  $("stepLabel").textContent = `шаг ${i + 1} / ${N}`;
  const gap = tel.gapBeforeMinutes(i);
  $("gapChip").hidden = !gap;
  if (gap) $("gapChip").textContent = `пропуск в источнике перед шагом: ${durationLabel(gap)}`;
}

function drawTimelineMarks() {
  const canvas = $("timelineMarks");
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  ctx.clearRect(0, 0, w, h);
  const x = (i) => 8 + (i / (N - 1)) * (w - 16);
  for (let i = 0; i < N; i++) {
    const worst = worstAt[i];
    ctx.globalAlpha = worst === "ok" ? 0.35 : 1;
    ctx.fillStyle = STATUS[worst].color;
    const bar = worst === "ok" ? 4 : 10;
    ctx.fillRect(x(i) - 1, h - bar, 2, bar);
    if (tel.gapBeforeMinutes(i) > 0) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#c9d6db";
      ctx.fillRect(x(i - 0.5) - 0.5, 0, 1, h);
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
  announce(`Вагон ${LABEL.get(p)}: ${STATUS[statusOf(tel.reading(p, state.frame))].label}`);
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
  const p = state.selected;
  const i = state.frame;
  const r = tel.reading(p, i);
  if (!r) return;
  const st = statusOf(r);
  const ex = explainAt(p, i);
  const rec = maintenance.create({
    position: p,
    status: st,
    sourceTime: sourceLabel(tel.frameLabel(i)),
    summary: ex.headline,
    snapshot: {
      interior: r.interior,
      setpoint: r.setpoint,
      outdoor: r.outdoor,
      supply: r.supply,
      forecast: r.forecastAbsDeviation30m,
    },
    source: tel.meta.name,
  });
  renderJournal();
  renderCar();
  toast(
    `<b>${rec.id} создана</b> · вагон ${LABEL.get(p)} · ожидает инженера. <button type="button" class="link" data-open-journal>Открыть журнал</button>`,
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

// ---------- events ----------
document.addEventListener("click", (e) => {
  const t = e.target.closest("button, a");
  if (!t) return;
  if (t.dataset.car) selectCar(Number(t.dataset.car), { fly: true });
  else if (t.dataset.frame) seek(Number(t.dataset.frame));
  else if (t.dataset.view) setView(t.dataset.view);
  else if (t.dataset.speed) setSpeed(Number(t.dataset.speed));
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
  const k = Math.max(0, Math.min(POSITIONS.length - 1, POSITIONS.indexOf(state.selected) + delta));
  selectCar(POSITIONS[k], { fly: state.view === "car" });
};
$("zoomIn").addEventListener("click", () => zoom(true));
$("zoomOut").addEventListener("click", () => zoom(false));
$("journalBtn").addEventListener("click", () => openJournal());
$("journalClose").addEventListener("click", () => openJournal(false));
$("helpBtn").addEventListener("click", () => toggleHelp());
$("helpClose").addEventListener("click", () => toggleHelp(false));
$("alarmPill").addEventListener("click", () => {
  const top = flaggedAt(state.frame)[0];
  if (top) selectCar(top.p, { fly: true });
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
    case "1":
      setView("route");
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
    case "?":
      toggleHelp();
      break;
    case "Escape":
      if (!$("help").hidden) toggleHelp(false);
      else if (!$("journal").hidden) openJournal(false);
      else if (state.view === "car") setView("train");
      else if (state.view === "train") setView("route");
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
  const progress = state.t / (N - 1);
  stage?.setProgress(progress);
  const trip = posSource.at(progress);
  const clock = `${trip.clock}${trip.dayOffset ? " +1" : ""}`;
  if (clock !== lastClock) {
    $("tripClock").textContent = trip.clock;
    $("tripDay").textContent = trip.dayOffset ? "+1 сут" : "";
    $("tripBar").style.width = `${(progress * 100).toFixed(2)}%`;
    lastClock = clock;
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
$("srcName").textContent = tel.meta.name;
document.querySelector(".legend-note").textContent = consist.meta.label;
document.querySelector(".drawer-note").textContent =
  `${maintenance.meta.label}. Процесс: диспетчер фиксирует → инженер подтверждает причину → запись готова для истории ТОиР.`;
$("maeLine").textContent =
  `MAE ${fmt(MODEL_MAE_C, 4)} °C против ${fmt(BASELINE_MAE_C, 4)} °C у базового прогноза (отдельный третий состав)`;
setPlaying(true);
setSpeed(1);
setView("route");
renderJournal();
renderFrame(true);
new ResizeObserver(drawTimelineMarks).observe($("timelineMarks"));
requestAnimationFrame(tick);
bootStage().then(() => {
  if (DEBUG) window.__rt = { stage, state, seek, selectCar, setView };
});
