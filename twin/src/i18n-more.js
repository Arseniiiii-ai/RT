/**
 * Interface strings for the fleet, plan, economics and demo screens, plus the
 * explanation texts that were still hard-coded. Merged into the main dictionary.
 */
export const MORE = {
  // --- tabs and top bar ---
  "tab.fleet": { kk: "Парк", ru: "Парк", en: "Fleet" },
  "tab.plan": { kk: "Жоспар", ru: "План", en: "Plan" },
  "btn.demo": { kk: "Көрсету", ru: "Показ", en: "Demo" },
  "btn.demo.aria": {
    kk: "Қорғауға арналған қадамдық көрсету",
    ru: "Пошаговый показ для защиты",
    en: "Step-by-step demo for the pitch",
  },

  play: { kk: "Ойнату", ru: "Воспроизвести", en: "Play" },
  pause: { kk: "Кідірту", ru: "Пауза", en: "Pause" },
  "car.yearhidden": { kk: " (жыл жасырылған)", ru: " (год скрыт)", en: " (year hidden)" },

  "status.estimate": { kk: "Көршілер бойынша бағалау", ru: "Оценка по соседям", en: "Estimated from neighbours" },
  "sensor.estimate": { kk: "бағалау", ru: "оценка", en: "estimate" },
  "chip.estimated": { kk: "бағалау: {n}", ru: "оценка: {n}", en: "estimated: {n}" },
  "kpi.data": { kk: "Деректері бар вагондар", ru: "Вагоны с данными", en: "Cars with data" },
  "kpi.data.sub": { kk: "{n} өлшенген · {e} бағалау", ru: "{n} измерено · {e} оценка", en: "{n} measured · {e} estimated" },
  "rank.schedule": { kk: "кесте", ru: "расписание", en: "timetable" },
  "alerts.estimates": {
    kk: "Датчиксіз вагондар көршілер бойынша бағаланады. Бағалау дабыл көтермейді.",
    ru: "Вагоны без датчиков оцениваются по соседним. Оценка тревогу не поднимает.",
    en: "Cars without sensors are estimated from their neighbours. An estimate never raises an alert.",
  },
  "est.action": { kk: "Бағалау бойынша бақылау", ru: "Наблюдать по оценке", en: "Watch the estimate" },
  "est.head": {
    kk: "Салон ≈{t} ±{band} °C, датчиктері бар {n} вагон бойынша",
    ru: "Салон ≈{t} ±{band} °C по {n} вагонам с датчиками",
    en: "Cabin ≈{t} ±{band} °C from {n} cars with sensors",
  },
  "est.action.text": {
    kk: "Бұл виртуалды датчик, өлшем емес. Ол дабыл көтермейді. Растау үшін осы вагонда датчик қажет.",
    ru: "Это виртуальный датчик, не измерение. Он не поднимает тревогу. Чтобы подтвердить состояние, нужен датчик в этом вагоне.",
    en: "This is a virtual sensor, not a measurement. It never raises an alert. A sensor in this car is needed to confirm.",
  },
  "est.check": {
    kk: "Нақты вагондардағы тексеру: MAE {mae} °C, ал «салон = орнату» ережесінде {base} °C ({n} тексеру, датчигі бар вагондар кезекпен жасырылды).",
    ru: "Проверка на реальных вагонах: MAE {mae} °C против {base} °C у правила «салон = уставка» ({n} проверок, вагоны с датчиками скрывались по одному).",
    en: "Checked on real cars: MAE {mae} °C against {base} °C for the rule “cabin = setpoint” ({n} checks, each car with sensors hidden in turn).",
  },
  "forecast.window": {
    kk: "Болжам көрсетілмейді: бұл терезе үшін модель болжамы жоқ, модель Train_3 жеке терезесінде тексерілген.",
    ru: "Прогноз не показывается: для этого окна нет предсказаний модели, модель проверялась на отдельном окне Train_3.",
    en: "No forecast: the model has no predictions for this window, it was evaluated on a separate Train_3 window.",
  },

  "intro.head": {
    kk: "{cars} вагон · {trains} пойыз · қазір {alerts} {word}",
    ru: "{cars} вагонов · {trains} поездов · {alerts} {word} сейчас",
    en: "{cars} cars · {trains} trains · {alerts} {word} now",
  },
  "intro.sub": {
    kk: "{m} вагон өлшенген, {e} бағаланған. Камера ең күрделі дабылға ұшады. Кез келген әрекет тоқтатады.",
    ru: "{m} вагонов измерено, {e} оценено. Камера летит к самой серьёзной тревоге. Любое действие останавливает.",
    en: "{m} cars measured, {e} estimated. The camera flies to the most serious alert. Any action stops it.",
  },

  // --- fleet ---
  "fleet.note": {
    kk: "8 пойыздың барлық {n} вагоны. Датчигі бар кондиционер: өлшенген (NN4MSP). Басқа тораптар, жыл мен жүріс: сценарий, ҚТЖ тізілімі қажет.",
    ru: "Все {n} вагонов 8 поездов. Кондиционер у вагонов с датчиками: измерено (NN4MSP). Остальные узлы, год и пробег: сценарий, нужен реестр КТЖ.",
    en: "All {n} cars of 8 trains. Air-con on cars with sensors: measured (NN4MSP). Other nodes, year and mileage: scenario until the KTZ registry is connected.",
  },
  "kpi.ready": { kk: "Техникалық дайындық", ru: "Готовность (КТГ)", en: "Technical readiness" },
  "kpi.ready.sub": {
    kk: "тәуекелі {thr}-ден төмен вагондар",
    ru: "вагонов с риском ниже {thr}",
    en: "cars with risk below {thr}",
  },
  "kpi.detach": { kk: "Жоспардан тыс ағытулар", ru: "Неплановые отцепки", en: "Unplanned detachments" },
  "kpi.detach.sub": { kk: "12 ай · сценарий", ru: "за 12 мес · сценарий", en: "12 months · scenario" },
  "kpi.km": { kk: "Орташа тәуліктік жүріс", ru: "Среднесуточный пробег", en: "Average daily mileage" },
  "kpi.km.sub": { kk: "км · кесте бойынша", ru: "км · по расписанию", en: "km · from timetable" },
  "kpi.tel": { kk: "Датчиктері бар", ru: "С датчиками", en: "With sensors" },
  "kpi.tel.sub": { kk: "{total} вагонның {n}", ru: "{n} из {total} вагонов", en: "{n} of {total} cars" },
  "node.all": { kk: "Барлығы", ru: "Все", en: "All" },
  "node.hvac": { kk: "Кондиционер", ru: "Кондиционер", en: "Air-con" },
  "node.heating": { kk: "Жылыту", ru: "Отопление", en: "Heating" },
  "node.bogie": { kk: "Арба", ru: "Тележка", en: "Bogie" },
  "node.doors": { kk: "Есіктер", ru: "Двери", en: "Doors" },
  "rank.head": {
    kk: "Ақау тәуекелі бойынша рейтинг",
    ru: "Рейтинг вагонов по риску отказа",
    en: "Cars ranked by failure risk",
  },
  "rank.filter": { kk: "Торап бойынша сүзгі", ru: "Фильтр по узлу", en: "Filter by node" },
  "rank.meta": { kk: "{y} ж. · {km} мың км", ru: "{y} г. · {km} тыс. км", en: "built {y} · {km}k km" },
  "rank.measured": { kk: "өлшенген", ru: "измерено", en: "measured" },
  "rank.scenario": { kk: "сценарий", ru: "сценарий", en: "scenario" },
  "rank.shown": {
    kk: "{total} вагонның алғашқы {n}",
    ru: "Первые {n} из {total} вагонов",
    en: "Top {n} of {total} cars",
  },
  "rank.aria": { kk: "{train}, {car} вагонды ашу", ru: "Открыть {train}, вагон {car}", en: "Open {train}, car {car}" },
  "fleet.legend": {
    kk: "Индекс 0–100. 70 және жоғары: ағытуға үміткер. Торап индексі ақау ықтималдығы емес.",
    ru: "Индекс 0–100. От 70: кандидат на отцепку. Индекс узла не вероятность отказа.",
    en: "Index 0–100. 70 and above: detachment candidate. A node index is not a failure probability.",
  },

  // --- plan ---
  "plan.note": {
    kk: "Келесі жаңа вагондарды қайда жіберу керек. 16 вагоннан блок, бір жеткізілімде бір бағытқа бір блоктан артық емес.",
    ru: "Куда отправить следующие новые вагоны. Блоки по 16 вагонов, не больше одного блока на маршрут за поставку.",
    en: "Where to send the next new cars. Blocks of 16 cars, at most one block per route per delivery.",
  },
  "plan.cars": { kk: "Жеткізілімдегі жаңа вагондар", ru: "Новых вагонов в поставке", en: "New cars in the delivery" },
  "plan.score": { kk: "басымдық", ru: "приоритет", en: "priority" },
  "plan.block": { kk: "+16 Stadler", ru: "+16 Stadler", en: "+16 Stadler" },
  "plan.none": { kk: "блок жоқ", ru: "без блока", en: "no block" },
  "plan.route": {
    kk: "{pair} · {km} км · {cars} ваг.",
    ru: "{pair} · {km} км · {cars} ваг.",
    en: "{pair} · {km} km · {cars} cars",
  },
  "plan.r.age": { kk: "парк жасы {y} жыл", ru: "возраст парка {y} лет", en: "fleet age {y} yrs" },
  "plan.r.risk": { kk: "орташа тәуекел {r}", ru: "средний риск {r}", en: "mean risk {r}" },
  "plan.r.high": { kk: "{n} ваг. ≥70", ru: "{n} ваг. ≥70", en: "{n} cars ≥70" },
  "plan.r.load": { kk: "толымдылық {l}%", ru: "загрузка {l}%", en: "load {l}%" },
  "plan.r.rev": { kk: "кірістілік {v}", ru: "доходность {v}", en: "revenue {v}" },
  "plan.kind.replace": { kk: "Ескі паркті ауыстыру", ru: "Замена старого парка", en: "Replace old fleet" },
  "plan.kind.capacity": { kk: "Сыйымдылықты арттыру", ru: "Добор вместимости", en: "Add capacity" },
  "plan.weights": {
    kk: "Салмақ: жас {a}, тәуекел {r}, сұраныс × кірістілік {d}. Толымдылық пен кірістілік: сценарий, Экономика департаментінің деректері қажет.",
    ru: "Вес: возраст {a}, риск {r}, спрос × доходность {d}. Загрузка и доходность: сценарий, нужны данные Департамента экономики.",
    en: "Weights: age {a}, risk {r}, demand × revenue {d}. Load and revenue are scenario values until the economics department shares data.",
  },
  "plan.leftover": { kk: "{n} блок резервке", ru: "{n} блок(а) в резерв", en: "{n} block(s) to reserve" },
  "plan.csv": { kk: "CSV жүктеу", ru: "Скачать CSV", en: "Download CSV" },
  "plan.open": { kk: "Бағытты картадан көрсету", ru: "Показать маршрут на карте", en: "Show route on the map" },

  // --- economics ---
  "econ.title": {
    kk: "Әсер: формула мен болжамдар",
    ru: "Эффект: формула и допущения",
    en: "Effect: formula and assumptions",
  },
  "econ.formula": {
    kk: "Әсер = ағытулар × алдын ала ұсталған үлес × бір ағыту шығыны − RT құны",
    ru: "Эффект = отцепки × доля пойманных заранее × потери на отцепку − стоимость RT",
    en: "Effect = detachments × share caught early × loss per detachment − RT cost",
  },
  "econ.detach": {
    kk: "Климат бойынша жылдық ағытулар",
    ru: "Отцепок по климату в год",
    en: "Climate detachments per year",
  },
  "econ.share": { kk: "Алдын ала ұсталған үлес, %", ru: "Доля пойманных заранее, %", en: "Share caught early, %" },
  "econ.cost": { kk: "Бір ағыту шығыны, млн ₸", ru: "Потери одной отцепки, млн ₸", en: "Loss per detachment, M ₸" },
  "econ.rt": { kk: "RT жылдық құны, млн ₸", ru: "Стоимость RT в год, млн ₸", en: "RT cost per year, M ₸" },
  "econ.assume": { kk: "болжам", ru: "допущение", en: "assumption" },
  "econ.prevented": { kk: "Алдын алынған ағытулар", ru: "Предотвращено отцепок", en: "Detachments prevented" },
  "econ.saved": { kk: "Үнемделді", ru: "Сбережено", en: "Saved" },
  "econ.net": { kk: "Таза әсер", ru: "Чистый эффект", en: "Net effect" },
  "econ.break": {
    kk: "RT жылына {n} ағытудың алдын алса өзін ақтайды",
    ru: "RT окупается с {n} предотвращённых отцепок в год",
    en: "RT pays back from {n} prevented detachments per year",
  },
  "econ.note": {
    kk: "Барлық кірістер команданың болжамы, ҚТЖ деректері емес. Пилотта оларды нақты ағытулар мен шығындар ауыстырады.",
    ru: "Все входы допущения команды, не данные КТЖ. На пилоте их заменяют фактические отцепки и затраты.",
    en: "All inputs are team assumptions, not KTZ data. A pilot replaces them with actual detachments and costs.",
  },
  "unit.mln": { kk: "млн ₸", ru: "млн ₸", en: "M ₸" },

  // --- car panel ---
  "car.do": { kk: "Не істеу керек", ru: "Что сделать", en: "What to do" },
  "car.nodes": { kk: "Вагон тораптары", ru: "Узлы вагона", en: "Car nodes" },
  "car.nodes.note": {
    kk: "Кондиционер: {src}. Жылыту, арба, есіктер: сценарий.",
    ru: "Кондиционер: {src}. Отопление, тележка, двери: сценарий.",
    en: "Air-con: {src}. Heating, bogie, doors: scenario.",
  },
  "car.year": {
    kk: "{y} ж. жасалған · жүрісі {km} мың км · сценарий",
    ru: "Постройка {y} · пробег {km} тыс. км · сценарий",
    en: "Built {y} · {km}k km · scenario",
  },
  "car.info": { kk: "Дереккөз және шектеулер", ru: "Источник и ограничения", en: "Source and limits" },
  "car.gapbefore": {
    kk: "Бұл қадам алдында {dur} үзіліс.",
    ru: "Перед этим шагом пропуск {dur}.",
    en: "Gap of {dur} before this step.",
  },
  "car.nomeasure": { kk: "Өлшем жоқ", ru: "Нет измерения", en: "No reading" },
  "car.nodatastep": { kk: "Бұл қадамда өлшем жоқ", ru: "Нет измерения в этом шаге", en: "No reading in this step" },
  "why.alert": { kk: "Неге дабыл", ru: "Почему тревога", en: "Why the alert" },
  "why.forecast": { kk: "Неге назар", ru: "Почему внимание", en: "Why attention" },
  "car.measuredfacts": { kk: "Өлшенген деректер", ru: "Измеренные факты", en: "Measured facts" },
  "sensor.nosignal": { kk: "сигнал жоқ", ru: "нет сигнала", en: "no signal" },
  "sensor.noforecast": { kk: "деректерсіз құрылмайды", ru: "не строится без данных", en: "not built without data" },
  "sensor.hidden": { kk: "көрсетілмейді", ru: "не показывается", en: "not shown" },
  "sensor.model": { kk: "модель · MAE ±{mae}", ru: "модель · MAE ±{mae}", en: "model · MAE ±{mae}" },
  "sensor.calc": { kk: "есеп: салон − орнату", ru: "расчёт: салон − уставка", en: "cabin − setpoint" },
  "car.mismatch": {
    kk: "<b>Ауа райымен салыстыру:</b> «сыртта» датчигі {sensor} (NN4MSP, Италия, тамыз), ал {station} маңындағы учаскеде қазір {real} (Open-Meteo). Бұл әр түрлі жер мен маусымның деректері: replay Қазақстан климатын емес, механиканы көрсетеді.",
    ru: "<b>Сверка с погодой:</b> датчик «снаружи» {sensor} (NN4MSP, Италия, август), а на участке у {station} сейчас {real} (Open-Meteo). Это данные из разных мест и сезонов: replay показывает механику, не климат Казахстана.",
    en: "<b>Weather check:</b> the “outside” sensor reads {sensor} (NN4MSP, Italy, August), while the section near {station} is {real} now (Open-Meteo). Different places and seasons: the replay shows the mechanics, not the Kazakh climate.",
  },
  "verdict.hvac.text": {
    kk: "климаттық қондырғы ақауын растады",
    ru: "подтвердил неисправность климатической установки",
    en: "confirmed an air-conditioning fault",
  },
  "verdict.sensor.text": {
    kk: "датчик ақауын растады",
    ru: "подтвердил неисправность датчика",
    en: "confirmed a sensor fault",
  },
  "verdict.no.text": {
    kk: "себебін растамады, бақылау жалғасады",
    ru: "не подтвердил причину, наблюдение продолжается",
    en: "did not confirm a cause, monitoring continues",
  },
  "toast.notsent": { kk: " Демода жіберілмейді.", ru: " В демо не передаётся.", en: " Not sent anywhere in the demo." },
  "wx.snow": { kk: " · қар {s} см/сағ", ru: " · снег {s} см/ч", en: " · snow {s} cm/h" },
  "wx.snowshort": { kk: " · қар", ru: " · снег", en: " · snow" },

  // --- explanation texts still missing in the main dictionary ---
  "ex.gap.action.text": {
    kk: "Үзілістер қайталанса, байланыс арнасы мен борттық тіркегішті тексеру.",
    ru: "Если пропуски повторяются, проверить канал связи и бортовой регистратор.",
    en: "If gaps repeat, check the data link and the on-board logger.",
  },
  "ex.none.action.text": {
    kk: "Вагон идентификаторы мен климаттық телеметрия ағыны қажет. Оған дейін позиция құрамда көрінеді, бірақ бақыланбайды.",
    ru: "Нужен идентификатор вагона и поток климатической телеметрии. До этого позиция видна в составе, но не контролируется.",
    en: "A car ID and a climate telemetry stream are needed. Until then the position is visible but not monitored.",
  },
  "ex.supply.warm": {
    kk: "Ауа беру {supply}, салоннан суық емес. Датчиктері бар басқа {n} вагонда беру {min}…{max}.",
    ru: "Подача воздуха {supply}, не холоднее салона. У {n} других вагонов с датчиками подача {min}…{max}.",
    en: "Supply air {supply}, no colder than the cabin. The other {n} cars with sensors supply {min}…{max}.",
  },
  "ex.supply.peer": {
    kk: "Ауа беру {supply}, басқа вагондардың медианасынан {d} {dir} ({peer}).",
    ru: "Подача воздуха {supply}, на {d} {dir} медианы других вагонов ({peer}).",
    en: "Supply air {supply}, {d} {dir} than the median of other cars ({peer}).",
  },
  "ex.supply.near": {
    kk: "Ауа беру {supply}, басқа вагондарға жақын (медиана {peer}).",
    ru: "Подача воздуха {supply}, близко к другим вагонам (медиана {peer}).",
    en: "Supply air {supply}, close to other cars (median {peer}).",
  },
  "ex.head.alert.warm": {
    kk: "Салон орнатудан {dev} °C, жылы ауа беріледі",
    ru: "Салон {dev} °C к уставке, подаётся тёплый воздух",
    en: "Cabin {dev} °C off setpoint, warm air is supplied",
  },
  "ex.run.clip": {
    kk: " (оған дейін деректерде үзіліс)",
    ru: " (до этого пропуск в данных)",
    en: " (data gap before that)",
  },
  "ex.act.alert.text": {
    kk: "Диспетчер оқиғаны тіркейді. Инженер себебін растайды немесе қабылдамайды, нәтиже ТҚЖ тарихына түседі.",
    ru: "Диспетчер фиксирует событие. Инженер подтверждает или отклоняет причину, результат идёт в историю ТОиР.",
    en: "The dispatcher logs the event. The engineer confirms or rejects the cause, and the result goes into the maintenance history.",
  },
  "ex.act.forecast.text": {
    kk: "Келесі өлшемдерді болжаммен салыстыру. Бұл әлі расталған ақау емес.",
    ru: "Сравнить следующие измерения с прогнозом. Это ещё не подтверждённая неисправность.",
    en: "Compare the next readings with the forecast. This is not a confirmed fault yet.",
  },
  "ex.act.ok.text": {
    kk: "Өлшенген және болжамды ауытқу таңдалған шектен төмен.",
    ru: "Измеренное и прогнозное отклонение ниже выбранного порога.",
    en: "Measured and forecast deviation are below the chosen threshold.",
  },
  "chart.gapnote": {
    kk: "Бұл қадам алдында дереккөзде үзіліс",
    ru: "Перед этим шагом пропуск в данных источника",
    en: "Source data gap before this step",
  },
  "chart.noforecast": { kk: "болжамсыз", ru: "без прогноза", en: "no forecast" },

  // --- demo mode ---
  "demo.step": { kk: "{total} қадамның {n}", ru: "Шаг {n} из {total}", en: "Step {n} of {total}" },
  "demo.next": { kk: "Келесі", ru: "Далее", en: "Next" },
  "demo.prev": { kk: "Артқа", ru: "Назад", en: "Back" },
  "demo.exit": { kk: "Шығу", ru: "Выйти", en: "Exit" },
  "demo.hint": { kk: "PageDown немесе кликер", ru: "PageDown или кликер", en: "PageDown or a clicker" },
  "demo.1.t": { kk: "Бүкіл парк бір экранда", ru: "Весь парк на одном экране", en: "The whole fleet on one screen" },
  "demo.1.x": {
    kk: "8 пойыздың вагондары. Дайындық, ағытулар, жүріс және тораптар бойынша тәуекел рейтингі.",
    ru: "Вагоны 8 поездов. Готовность, отцепки, пробег и рейтинг риска по узлам.",
    en: "Cars of 8 trains. Readiness, detachments, mileage and risk ranking by node.",
  },
  "demo.2.t": { kk: "Ең қауіпті вагон", ru: "Самый рискованный вагон", en: "The riskiest car" },
  "demo.2.x": {
    kk: "№3, 03 вагон: кондиционер, өлшенген асып кету. Камера вагонға ұшады.",
    ru: "№3, вагон 03: кондиционер, измеренное превышение. Камера летит к вагону.",
    en: "No. 3, car 03: air-con, measured exceedance. The camera flies to the car.",
  },
  "demo.3.t": { kk: "Не істеу керек", ru: "Что сделать", en: "What to do" },
  "demo.3.x": {
    kk: "Жоғарыда әрекет, төменде өлшемдер, 30 минуттық болжам және инженерге арналған гипотезалар.",
    ru: "Сверху действие, ниже измерения, прогноз на 30 минут и гипотезы для инженера.",
    en: "Action on top, then readings, the 30-minute forecast and hypotheses for the engineer.",
  },
  "demo.4.t": { kk: "Тексеруді тіркеу", ru: "Зафиксировать проверку", en: "Log an inspection" },
  "demo.4.x": {
    kk: "Диспетчер жазба жасайды, инженер себебін растайды. Жазба демо-журналда.",
    ru: "Диспетчер создаёт запись, инженер подтверждает причину. Запись в демо-журнале.",
    en: "The dispatcher creates a record, the engineer confirms the cause. The record is in the demo journal.",
  },
  "demo.5.t": { kk: "Нақты асып кету", ru: "Реальное превышение", en: "A real exceedance" },
  "demo.5.x": {
    kk: "24 вагон: NN4MSP деректеріндегі өлшенген асып кетуге өту.",
    ru: "Вагон 24: переход к измеренному превышению в данных NN4MSP.",
    en: "Car 24: jump to a measured exceedance in the NN4MSP data.",
  },
  "demo.6.t": { kk: "Бағалау, ойдан шығару емес", ru: "Оценка, а не выдумка", en: "An estimate, not a guess" },
  "demo.6.x": {
    kk: "23 вагонда датчик жоқ. RT салонды көрші вагондар бойынша бағалайды және оны «бағалау» деп белгілейді. Дәлдігі нақты вагондарда тексерілген.",
    ru: "У вагона 23 нет датчиков. RT оценивает салон по соседним вагонам и подписывает «оценка». Точность проверена на реальных вагонах.",
    en: "Car 23 has no sensors. RT estimates its cabin from neighbouring cars and labels it as an estimate. Accuracy is checked on real cars.",
  },
  "demo.7.t": { kk: "Бағыттағы ауа райы", ru: "Погода на маршруте", en: "Weather on the route" },
  "demo.7.x": {
    kk: "ERA5 мұрағатынан 10.03.2026 боран: учаскедегі дауылды жел.",
    ru: "Буран 10.03.2026 из архива ERA5: штормовой ветер на участке.",
    en: "Blizzard of 10.03.2026 from the ERA5 archive: storm wind on the section.",
  },
  "demo.8.t": { kk: "Жаңа парк жоспары", ru: "План нового парка", en: "New fleet plan" },
  "demo.8.x": {
    kk: "Келесі 48 Stadler вагонын қайда жіберу және бұл не береді. Барлық болжамдар белгіленген.",
    ru: "Куда отправить следующие 48 вагонов Stadler и что это даёт. Все допущения подписаны.",
    en: "Where to send the next 48 Stadler cars and what it gives. Every assumption is labelled.",
  },
};
