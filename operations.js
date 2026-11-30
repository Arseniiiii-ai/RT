(() => {
  const frames = D.operations.frames;
  const threshold = D.operations.scenario.temperature_alert_threshold_c;
  const sourceToPosition = D.operations.scenario.source_coach_to_position;
  const positionToSource = Object.fromEntries(Object.entries(sourceToPosition).map(([coach, position]) => [position, Number(coach)]));
  const byId = id => document.getElementById(id);
  const safe = value => String(value ?? '—').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const degrees = value => `${Number(value).toFixed(1)} °C`;
  let frameIndex = 14;
  let selectedWagon = 3;
  let playing = true;
  let speed = 1;
  let zoom = 100;
  let timer = null;
  let markerProgress = frameIndex / (frames.length - 1);
  let markerAnimation = null;
  const tasks = [];

  function coachAt(position) {
    const sourceCoach = positionToSource[position];
    return sourceCoach ? frames[frameIndex].coaches[sourceCoach - 1] : null;
  }

  function status(coach) {
    if (!coach) return 'empty';
    if (coach.abs_error >= threshold) return 'alert';
    if (coach.forecast_abs_error_30m >= threshold) return 'forecast';
    return 'good';
  }

  function markerAt(progress) {
    const path = byId('opRoutePath');
    const length = path.getTotalLength();
    const p = path.getPointAtLength(length * progress);
    const ahead = path.getPointAtLength(Math.min(length, length * progress + 2));
    const angle = Math.atan2(ahead.y - p.y, ahead.x - p.x) * 180 / Math.PI;
    byId('opTrainMarker').setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${angle.toFixed(1)})`);
  }

  function animateMarker(target, immediate = false) {
    if (markerAnimation) cancelAnimationFrame(markerAnimation);
    if (immediate) { markerProgress = target; markerAt(target); return; }
    const start = markerProgress;
    const duration = speed === 3 ? 240 : 750;
    const began = performance.now();
    function step(now) {
      const t = Math.min(1, (now - began) / duration);
      const eased = t * t * (3 - 2 * t);
      markerProgress = start + (target - start) * eased;
      markerAt(markerProgress);
      if (t < 1) markerAnimation = requestAnimationFrame(step);
    }
    markerAnimation = requestAnimationFrame(step);
  }

  function renderAlerts() {
    const alerted = frames[frameIndex].coaches.filter(coach => status(coach) === 'alert' || status(coach) === 'forecast');
    byId('opAlertCount').textContent = String(alerted.length).padStart(2, '0');
    byId('opAlertList').innerHTML = alerted.length ? alerted.map(coach => {
      const measured = status(coach) === 'alert';
      const position = sourceToPosition[String(coach.coach)];
      return `<button type="button" class="op-alert-item" data-alert-wagon="${position}"><div class="op-alert-glyph ${measured ? '' : 'forecast'}">${measured ? '!' : '↗'}</div><div><strong>Вагон ${String(position).padStart(2,'0')} · ${measured ? 'температурное отклонение' : 'риск отклонения через 30 мин'}</strong><span>${measured ? 'Факт: ' + degrees(coach.abs_error) : 'Прогноз: ' + degrees(coach.forecast_abs_error_30m)}</span><small>NN4MSP Train_3 · ${safe(frames[frameIndex].time)} · не диагноз</small></div></button>`;
    }).join('') : '<div class="op-empty-alert">✓ Сейчас среди шести подключённых вагонов нет превышений выбранного порога.</div>';
    byId('opAlertList').querySelectorAll('[data-alert-wagon]').forEach(button => {
      button.addEventListener('click', () => selectWagon(Number(button.dataset.alertWagon), true));
    });
  }

  function renderConsist() {
    byId('opWagonStrip').innerHTML = Array.from({length:24}, (_, i) => {
      const position = i + 1;
      const coach = coachAt(position);
      const state = status(coach);
      const label = coach ? `${degrees(coach.interior)} в салоне` : 'нет телеметрии';
      return `<button type="button" class="op-wagon ${state}${position === selectedWagon ? ' selected' : ''}" data-wagon="${position}" aria-label="Вагон ${position}: ${safe(label)}"><span class="num">${String(position).padStart(2,'0')}</span><span class="window"></span><span class="mini">${coach ? coach.interior.toFixed(1) + '°' : 'нет данных'}</span></button>`;
    }).join('');
    byId('opWagonStrip').querySelectorAll('[data-wagon]').forEach(button => {
      button.addEventListener('click', () => selectWagon(Number(button.dataset.wagon), true));
    });
  }

  function sparkline(coachNumber) {
    const first = Math.max(0, frameIndex - 25);
    const points = frames.slice(first, frameIndex + 1).map(frame => frame.coaches[coachNumber - 1].abs_error);
    const max = Math.max(2.5, ...points) * 1.1;
    const x = i => 12 + i / Math.max(1, points.length - 1) * 476;
    const y = v => 63 - v / max * 52;
    const d = points.map((v,i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
    return `<div class="op-spark-wrap"><div class="op-smallcap" style="margin-bottom:7px">ИСТОРИЯ ОТКЛОНЕНИЯ · ДО ТЕКУЩЕГО ШАГА</div><svg viewBox="0 0 500 70" preserveAspectRatio="none" role="img" aria-label="История температурного отклонения"><line x1="10" y1="${y(threshold)}" x2="490" y2="${y(threshold)}" stroke="#e4a56a" stroke-dasharray="5 4"/><path d="${d}" fill="none" stroke="#13847d" stroke-width="2.5"/><text x="10" y="11" fill="#7c9494" font-size="10">${max.toFixed(1)} °C</text></svg></div>`;
  }

  function renderWagon() {
    const coach = coachAt(selectedWagon);
    const state = status(coach);
    byId('opWagonTitle').textContent = `Вагон ${String(selectedWagon).padStart(2, '0')}`;
    const badge = byId('opWagonStatus');
    badge.className = `op-status-badge ${state}`;
    badge.textContent = state === 'alert' ? 'ОТКЛОНЕНИЕ' : state === 'forecast' ? 'ПРОГНОЗ' : state === 'good' ? 'ИЗМЕРЕНИЯ В НОРМЕ' : 'НЕТ ТЕЛЕМЕТРИИ';
    const interior = `<div class="op-wagon-interior ${state === 'alert' ? 'heat' : state === 'empty' ? 'empty' : ''}"><div class="op-interior-top"><b>СХЕМА САЛОНА · НЕ ФОТО</b><span>HVAC ↑</span></div><div class="op-seats">${Array.from({length:12}, () => '<div class="op-seat"></div>').join('')}</div><div class="op-interior-footer"><span>ДВЕРИ · ${coach ? 'нет сигнала' : 'нет сигнала'}</span><span>ТЕЛЕЖКА · нет сигнала</span></div></div>`;
    if (!coach) {
      byId('opWagonDetail').innerHTML = interior + '<p class="op-detail-note">Позиция состава отображается в интерфейсе, но датчики для неё не подключены. RT не заполняет недостающие значения искусственно. Для эксплуатации нужен реальный wagon_id и поток телеметрии.</p>';
      return;
    }
    const firstAlert = frames.findIndex(frame => frame.coaches[coach.coach - 1].abs_error >= threshold);
    const jump = firstAlert >= 0 && firstAlert !== frameIndex ? `<button type="button" id="opShowWagonAlert" class="op-action-btn">Показать измеренную тревогу этого вагона →</button>` : '';
    byId('opWagonDetail').innerHTML = interior + `<div class="op-sensors"><div class="op-sensor"><span>Салон</span><strong>${degrees(coach.interior)}</strong><small>измерено</small></div><div class="op-sensor"><span>Уставка</span><strong>${degrees(coach.setpoint)}</strong><small>измерено</small></div><div class="op-sensor"><span>Снаружи</span><strong>${degrees(coach.outdoor)}</strong><small>измерено</small></div><div class="op-sensor"><span>Подача воздуха</span><strong>${degrees(coach.supply)}</strong><small>измерено</small></div></div><p class="op-detail-note">Отклонение сейчас: <b>${degrees(coach.abs_error)}</b>. Прогноз отклонения через 30 минут: <b>${degrees(coach.forecast_abs_error_30m)}</b>. Данные из реального исторического Train_3, вагон источника ${coach.coach}; связь с показанным маршрутом и позицией условная.</p>${sparkline(coach.coach)}${jump}`;
    byId('opShowWagonAlert')?.addEventListener('click', () => { frameIndex = firstAlert; render(true); });
  }

  function renderDecision() {
    const coach = coachAt(selectedWagon);
    const state = status(coach);
    const recommendation = state === 'alert'
      ? ['Проверить климатическую систему', 'Измеренное отклонение выше выбранных 2 °C. Диспетчер фиксирует событие, инженер определяет причину и допустимую точку проверки.']
      : state === 'forecast'
        ? ['Усилить наблюдение', 'Модель ожидает отклонение через 30 минут. Сравните последующие показания; это не подтверждённая неисправность.']
        : state === 'good'
          ? ['Продолжить мониторинг', 'Измеренное и прогнозируемое отклонения ниже выбранного порога.']
          : ['Нужен источник данных', 'Для этой позиции нет измерений. Сначала свяжите вагон с идентификатором и телеметрией.'];
    byId('opDecision').innerHTML = `<div class="op-decision-body"><div class="op-decision-title">${recommendation[0]}</div><p class="op-decision-copy">${recommendation[1]}</p>${state === 'alert' || state === 'forecast' ? '<button type="button" id="opCreateTask" class="op-action-btn">Зафиксировать проверку →</button><p class="op-detail-note" style="margin:9px 0 0">Демо-запись только в этом браузере; в систему КТЖ ничего не отправляется.</p>' : ''}</div>`;
    const button = byId('opCreateTask');
    if (button) button.addEventListener('click', () => {
      const entry = `${frames[frameIndex].time} · вагон ${String(selectedWagon).padStart(2,'0')} · ${recommendation[0]}`;
      if (!tasks.includes(entry)) tasks.unshift(entry);
      renderTaskLog();
      button.textContent = 'Зафиксировано в демо ✓';
      button.disabled = true;
    });
  }

  function renderTaskLog() {
    byId('opActionLog').innerHTML = tasks.length ? tasks.slice(0,4).map(safe).join('<br>') : 'Пока нет записей.';
  }

  function selectWagon(position, scroll) {
    if (scroll && playing) {
      playing = false;
      byId('opPlay').textContent = '▶';
      byId('opPlay').setAttribute('aria-label', 'Запустить воспроизведение');
      startTimer();
    }
    selectedWagon = position;
    renderConsist();
    renderWagon();
    renderDecision();
    if (scroll) byId('opWagonTitle').scrollIntoView({behavior:'smooth',block:'center'});
  }

  function render(immediate = false) {
    const frame = frames[frameIndex];
    byId('opClock').textContent = frame.time;
    byId('opFrameCount').textContent = `${frameIndex + 1} / ${frames.length}`;
    byId('opTimeline').value = frameIndex;
    animateMarker(frameIndex / (frames.length - 1), immediate);
    renderAlerts();
    renderConsist();
    renderWagon();
    renderDecision();
  }

  function startTimer() {
    if (timer) clearInterval(timer);
    if (!playing) return;
    timer = setInterval(() => {
      frameIndex = (frameIndex + 1) % frames.length;
      render();
    }, speed === 3 ? 320 : 1050);
  }

  byId('opPlay').addEventListener('click', () => {
    playing = !playing;
    byId('opPlay').textContent = playing ? 'Ⅱ' : '▶';
    byId('opPlay').setAttribute('aria-label', playing ? 'Пауза воспроизведения' : 'Запустить воспроизведение');
    startTimer();
  });
  byId('opSpeed').addEventListener('change', event => { speed = Number(event.target.value); startTimer(); });
  byId('opTimeline').addEventListener('input', event => { frameIndex = Number(event.target.value); render(true); });
  function setZoom(value) {
    zoom = Math.max(70, Math.min(170, value));
    byId('opConsistLine').style.setProperty('--wagon-width', `${Math.round(58 * zoom / 100)}px`);
    byId('opZoomLabel').textContent = `${zoom}%`;
  }
  byId('opZoomOut').addEventListener('click', () => setZoom(zoom - 20));
  byId('opZoomIn').addEventListener('click', () => setZoom(zoom + 20));
  setZoom(100);
  render(true);
  startTimer();
})();
