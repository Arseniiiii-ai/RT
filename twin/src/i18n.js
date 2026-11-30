/**
 * Interface languages: Kazakh (kk), Russian (ru), English (en).
 * t(key, params) fills {name} placeholders. Data files carry their own
 * {kk, ru, en} objects, read with L(value).
 */
import { MORE } from "./i18n-more.js";

export const LANGS = [
  { id: "kk", short: "ҚАЗ", html: "kk" },
  { id: "ru", short: "РУС", html: "ru" },
  { id: "en", short: "ENG", html: "en" },
];

const D = {
  // --- page ---
  "page.title": { kk: "RT · ҚТЖ желісі", ru: "RT · Сеть КТЖ", en: "RT · KTZ network" },
  "page.skip": { kk: "Вагон панеліне өту", ru: "К панели вагона", en: "Skip to car panel" },
  "brand.sub": { kk: "цифрлық егіз", ru: "цифровой двойник", en: "digital twin" },
  "brand.aria": { kk: "RT, рейстің цифрлық егізі", ru: "RT, цифровой двойник рейса", en: "RT, trip digital twin" },
  "trip.no": { kk: "№{n} рейс", ru: "Рейс №{n}", en: "Train No. {n}" },
  "clock.label": { kk: "Сценарий уақыты · Астана", ru: "Время сценария · Астана", en: "Scenario time · Astana" },
  "clock.title": {
    kk: "30.11–01.12.2026 сценарий уақыты, жеделдетілген ойнату. Қазіргі уақыт емес және GPS емес.",
    ru: "Время сценария 30.11–01.12.2026 в ускоренном воспроизведении. Не текущее время и не GPS.",
    en: "Scenario time 30.11–01.12.2026 in accelerated replay. Not the current time and not GPS.",
  },
  "alarm.aria": { kk: "Ең күрделі вагонды ашу", ru: "Открыть самый серьёзный вагон", en: "Open the most serious car" },
  "alarm.word": {
    kk: ["дабыл", "дабыл", "дабыл"],
    ru: ["тревога", "тревоги", "тревог"],
    en: ["alert", "alerts", "alerts"],
  },
  "alarm.forecast": {
    kk: ["болжам", "болжам", "болжам"],
    ru: ["прогноз", "прогноза", "прогнозов"],
    en: ["forecast", "forecasts", "forecasts"],
  },
  "alarm.network": { kk: "желіде", ru: "в сети", en: "on network" },
  "source.title": { kk: "Replay + нақты карта", ru: "Replay + реальная карта", en: "Replay + real map" },
  "source.sub": {
    kk: "NN4MSP датчиктері · ҚТЖ деректері емес",
    ru: "датчики NN4MSP · не данные КТЖ",
    en: "NN4MSP sensors · not KTZ data",
  },
  "source.tip": {
    kk: "Карта: AWS Terrain Tiles бедері, Natural Earth шекаралары мен темір жолдары. Пойыздар: нөмірлері мен кестелері ҚТЖ жарияланымдарынан, орны кесте бойынша, GPS емес. Ауа райы: Open-Meteo (болжам және ERA5 мұрағаты). Вагон өлшемдері: NN4MSP ашық жинағы (Италия, жылы жасырылған), шартты түрде екі пойызда. Бұлардың ешқайсысы ҚТЖ деректері емес.",
    ru: "Карта: рельеф AWS Terrain Tiles, границы и железные дороги Natural Earth. Поезда: номера и расписания из публикаций КТЖ, позиция по расписанию, не GPS. Погода: Open-Meteo (прогноз и архив ERA5). Измерения в вагонах: открытый набор NN4MSP (Италия, год скрыт), условно на двух поездах. Ничто из этого не является данными КТЖ.",
    en: "Map: AWS Terrain Tiles relief, Natural Earth borders and railways. Trains: numbers and schedules from KTZ publications, position by timetable, not GPS. Weather: Open-Meteo (forecast and ERA5 archive). Car measurements: open NN4MSP dataset (Italy, year withheld), mapped onto two trains for illustration. None of this is KTZ data.",
  },
  "btn.journal": { kk: "Журнал", ru: "Журнал", en: "Log" },
  "btn.lab": { kk: "Деректер", ru: "Данные", en: "Data" },
  "btn.labLong": { kk: " мен модель", ru: " и модель", en: " & model" },
  "btn.help": { kk: "Басқару пернелері", ru: "Клавиши управления", en: "Keyboard shortcuts" },
  "lang.aria": { kk: "Интерфейс тілі", ru: "Язык интерфейса", en: "Interface language" },
  // --- scene HUD ---
  "scene.aria": {
    kk: "3D сахна: Қазақстан картасы, пойыздар мен вагондар. Басқару: сүйреу, дөңгелек, көрініс батырмалары.",
    ru: "3D-сцена: карта Казахстана, поезда и вагоны. Управление: перетаскивание, колесо, кнопки вида.",
    en: "3D scene: map of Kazakhstan, trains and cars. Controls: drag, wheel, view buttons.",
  },
  "views.aria": { kk: "Камера көрінісі", ru: "Вид камеры", en: "Camera view" },
  "view.network": { kk: "Желі", ru: "Сеть", en: "Network" },
  "view.train": { kk: "Құрам", ru: "Состав", en: "Consist" },
  "view.car": { kk: "Вагон", ru: "Вагон", en: "Car" },
  "zoom.in": { kk: "Жақындату", ru: "Приблизить", en: "Zoom in" },
  "zoom.out": { kk: "Алыстату", ru: "Отдалить", en: "Zoom out" },
  "compass.n": { kk: "С", ru: "С", en: "N" },
  "scene.note": {
    kk: "Бедер мен желілер: ашық деректер · орындар кесте бойынша, GPS емес · құрамдар үлкейтілген масштабта",
    ru: "Рельеф и линии: открытые данные · позиции по расписанию, не GPS · составы в увеличенном масштабе",
    en: "Relief and lines: open data · positions by timetable, not GPS · consists drawn enlarged",
  },
  "fallback.title": {
    kk: "Бұл браузерде 3D қолжетімсіз",
    ru: "3D недоступно в этом браузере",
    en: "3D is not available in this browser",
  },
  "fallback.text": {
    kk: "WebGL өшірулі. Төмендегі құрам, дабылдар және вагон панелі 3D-сіз жұмыс істейді.",
    ru: "WebGL выключен. Состав, тревоги и панель вагона ниже работают без 3D.",
    en: "WebGL is off. The consist, alerts and car panel below work without 3D.",
  },
  // --- left panel ---
  "left.aria": { kk: "Желі, дабылдар және ауа райы", ru: "Сеть, тревоги и погода", en: "Network, alerts and weather" },
  "tab.trains": { kk: "Пойыздар", ru: "Поезда", en: "Trains" },
  "tab.alerts": { kk: "Дабылдар", ru: "Тревоги", en: "Alerts" },
  "tab.weather": { kk: "Ауа райы", ru: "Погода", en: "Weather" },
  "trains.note": {
    kk: "30.11–01.12.2026 жарияланған кестелер бойынша жолдағы пойыздар. Жақындату үшін басыңыз.",
    ru: "Поезда в пути 30.11–01.12.2026 по опубликованным расписаниям. Нажмите, чтобы приблизить.",
    en: "Trains running 30.11–01.12.2026 by published schedules. Click to zoom in.",
  },
  "alerts.note": {
    kk: "Шек |салон − белгіленген мән| ≥ 2 °C, тек датчигі бар вагондар.",
    ru: "Порог |салон − уставка| ≥ 2 °C, только вагоны с датчиками.",
    en: "Threshold |cabin − setpoint| ≥ 2 °C, cars with sensors only.",
  },
  "wx.modes.aria": { kk: "Ауа райы дереккөзі", ru: "Источник погоды", en: "Weather source" },
  "wx.rules": {
    kk: "Интерфейс ережелері, ҚТЖ нормативтері емес: екпін ≥ 20 м/с, боран (қар ≥ 0,3 см/сағ және екпін ≥ 12 м/с), аяз ≤ −25 °C, ыстық ≥ 35 °C.",
    ru: "Правила интерфейса, не нормативы КТЖ: порывы ≥ 20 м/с, метель (снег ≥ 0,3 см/ч и порывы ≥ 12 м/с), мороз ≤ −25 °C, жара ≥ 35 °C.",
    en: "Interface rules, not KTZ standards: gusts ≥ 20 m/s, blizzard (snow ≥ 0.3 cm/h and gusts ≥ 12 m/s), frost ≤ −25 °C, heat ≥ 35 °C.",
  },
  "wx.retrieved": {
    kk: "{source}. Алынды {time} UTC.",
    ru: "{source}. Получено {time} UTC.",
    en: "{source}. Retrieved {time} UTC.",
  },
  "wx.none": {
    kk: "ережелер бойынша ауа райы қаупі жоқ",
    ru: "погодных рисков по правилам нет",
    en: "no weather risk by the rules",
  },
  "wx.noneLong": {
    kk: "интерфейс ережелері бойынша ауа райы қаупі жоқ",
    ru: "погодных рисков по правилам интерфейса нет",
    en: "no weather risk by the interface rules",
  },
  "wx.snowShort": { kk: "қар", ru: "снег", en: "snow" },
  "wx.at": {
    kk: "{station} маңындағы ауа райы · {mode}",
    ru: "Погода у {station} · {mode}",
    en: "Weather near {station} · {mode}",
  },
  "wx.line": {
    kk: "{t} °C · екпін {g} м/с{snow}",
    ru: "{t} °C · порывы {g} м/с{snow}",
    en: "{t} °C · gusts {g} m/s{snow}",
  },
  "wx.lineSnow": { kk: " · қар {s} см/сағ", ru: " · снег {s} см/ч", en: " · snow {s} cm/h" },
  "unit.ms": { kk: "м/с", ru: "м/с", en: "m/s" },
  "unit.cmh": { kk: "см/сағ", ru: "см/ч", en: "cm/h" },
  // weather modes and rules
  "wxmode.now": { kk: "Қазір · болжам", ru: "Сейчас · прогноз", en: "Now · forecast" },
  "wxmode.now.long": {
    kk: "Open-Meteo, болжам және соңғы тәулік",
    ru: "Open-Meteo, прогноз и последние сутки",
    en: "Open-Meteo, forecast and the last 24 hours",
  },
  "wxmode.blizzard": { kk: "Боран 10.03.2026", ru: "Буран 10.03.2026", en: "Blizzard 10.03.2026" },
  "wxmode.blizzard.tab": { kk: "Боран 10–11.03.2026", ru: "Буран 10–11.03.2026", en: "Blizzard 10–11.03.2026" },
  "wxmode.blizzard.long": {
    kk: "Open-Meteo ERA5 (мұрағат). 2026 жылғы 10–11 наурыздағы ауа райы 30.11–01.12 сол кестесіне салынған",
    ru: "Open-Meteo ERA5 (архив). Погода 10–11 марта 2026 наложена на тот же график 30.11–01.12",
    en: "Open-Meteo ERA5 (archive). Weather of 10–11 March 2026 overlaid on the same 30.11–01.12 timetable",
  },
  "rule.storm": { kk: "Дауылды жел", ru: "Штормовой ветер", en: "Storm wind" },
  "rule.blizzard": { kk: "Боран", ru: "Метель", en: "Blizzard" },
  "rule.frost": { kk: "Қатты аяз", ru: "Сильный мороз", en: "Severe frost" },
  "rule.heat": { kk: "Аптап ыстық", ru: "Жара", en: "Heat" },
  "rule.snow": { kk: "Қар жауу", ru: "Снегопад", en: "Snowfall" },
  "rule.wind": { kk: "Күшті жел", ru: "Сильный ветер", en: "Strong wind" },
  "rule.gusts": { kk: "екпіні {g} м/с", ru: "порывы {g} м/с", en: "gusts {g} m/s" },
  "rule.blizzardText": {
    kk: "қар {s} см/сағ, екпіні {g} м/с",
    ru: "снег {s} см/ч, порывы {g} м/с",
    en: "snow {s} cm/h, gusts {g} m/s",
  },
  "rule.frostText": {
    kk: "{t} °C: жылытуға жоғары жүктеме",
    ru: "{t} °C: высокая нагрузка на отопление",
    en: "{t} °C: high heating load",
  },
  "rule.heatText": {
    kk: "{t} °C: жылдамдықты шектеу, кондиционерге жүктеме",
    ru: "{t} °C: ограничение скорости, нагрузка на кондиционер",
    en: "{t} °C: speed limits, air-conditioning load",
  },
  "rule.snowText": { kk: "{s} см/сағ", ru: "{s} см/ч", en: "{s} cm/h" },
  // --- trains list ---
  "run.running": { kk: "жолда · {p}% · {km} км", ru: "в пути · {p}% · {km} км", en: "running · {p}% · {km} km" },
  "run.before": { kk: "жөнелту {date} {time}", ru: "отпр. {date} {time}", en: "dep. {date} {time}" },
  "run.arrived": { kk: "келді", ru: "прибыл", en: "arrived" },
  "run.cars": { kk: "{n} вагон", ru: "{n} ваг.", en: "{n} cars" },
  "chip.sensors": { kk: "датчиктер: {n}/{total}", ru: "датчики: {n} из {total}", en: "sensors: {n} of {total}" },
  "chip.noTelemetry": { kk: "телеметрия жоқ", ru: "нет телеметрии", en: "no telemetry" },
  "chip.alertCars": { kk: "! вагон {list}", ru: "! вагон {list}", en: "! car {list}" },
  "tag.parked": { kk: " · тұр", ru: " · стоит", en: " · stopped" },
  // --- alerts list ---
  "alerts.item": {
    kk: "{train} · {car}-вагон · {status}",
    ru: "{train} · вагон {car} · {status}",
    en: "{train} · car {car} · {status}",
  },
  "alerts.measured": {
    kk: "Өлшенді {time} · {source}",
    ru: "Измерено {time} · {source}",
    en: "Measured {time} · {source}",
  },
  "alerts.empty": {
    kk: "✓ Датчигі бар вагондарда шектен асу жоқ",
    ru: "✓ У вагонов с датчиками превышений нет",
    en: "✓ No exceedances in cars with sensors",
  },
  "alerts.silent": {
    kk: "{n} пойызда телеметрия ағыны жоқ. Олар үшін дабыл құрылмайды.",
    ru: "{n} {word} без потока телеметрии. Тревоги для них не строятся.",
    en: "{n} {word} without a telemetry stream. No alerts are built for them.",
  },
  "word.train": {
    kk: ["пойыз", "пойыз", "пойыз"],
    ru: ["поезд", "поезда", "поездов"],
    en: ["train", "trains", "trains"],
  },
  "word.episode": {
    kk: ["эпизод", "эпизод", "эпизод"],
    ru: ["эпизод", "эпизода", "эпизодов"],
    en: ["episode", "episodes", "episodes"],
  },
  // --- car panel ---
  "car.title": { kk: "{n}-вагон", ru: "Вагон {n}", en: "Car {n}" },
  "car.prev": { kk: "Алдыңғы вагон", ru: "Предыдущий вагон", en: "Previous car" },
  "car.next": { kk: "Келесі вагон", ru: "Следующий вагон", en: "Next car" },
  "car.toggle": {
    kk: "Вагон панелін жию немесе ашу",
    ru: "Свернуть или развернуть панель вагона",
    en: "Collapse or expand the car panel",
  },
  "car.noMeasurement": { kk: "Өлшем жоқ", ru: "Нет измерения", en: "No measurement" },
  "car.women": {
    kk: " · әйелдер вагоны (жарияланған)",
    ru: " · женский вагон (опубликовано)",
    en: " · women-only car (published)",
  },
  "car.orderNote": {
    kk: " · жарияланым бойынша құрам, реті расталмаған",
    ru: " · состав по публикации, порядок не подтверждён",
    en: " · consist as published, order not confirmed",
  },
  "car.source": {
    kk: "Дереккөз: {name}, {vehicle}, {coach}-вагон → шартты түрде {pos} орында.",
    ru: "Источник: {name}, {vehicle}, вагон {coach} → условно на позиции {pos}.",
    en: "Source: {name}, {vehicle}, coach {coach} → mapped to position {pos} for illustration.",
  },
  "car.measured": {
    kk: " Өлшенді {time}{year}, қадам {step} мин.",
    ru: " Измерено {time}{year}, шаг {step} мин.",
    en: " Measured {time}{year}, step {step} min.",
  },
  "car.yearHidden": { kk: " (жылы жасырылған)", ru: " (год скрыт)", en: " (year withheld)" },
  "car.unbound": {
    kk: "{pos} орын: датчиктер қосылмаған.",
    ru: "Позиция {pos}: датчики не подключены.",
    en: "Position {pos}: no sensors connected.",
  },
  "car.gapBefore": {
    kk: "Бұл қадамның алдында {dur} бос орын.",
    ru: "Перед этим шагом пропуск {dur}.",
    en: "Data gap of {dur} before this step.",
  },
  "car.noTelemetry": { kk: "Телеметрия жоқ", ru: "Нет телеметрии", en: "No telemetry" },
  "car.noMeasurementStep": {
    kk: "Бұл қадамда өлшем жоқ",
    ru: "Нет измерения в этом шаге",
    en: "No measurement at this step",
  },
  "car.noSignal": { kk: "сигнал жоқ", ru: "нет сигнала", en: "no signal" },
  "car.noForecastNoData": { kk: "деректерсіз жасалмайды", ru: "не строится без данных", en: "not built without data" },
  "car.needed": { kk: "Не қажет", ru: "Что нужно", en: "What is needed" },
  "car.nearest": {
    kk: "Деректері бар жақын вагонға: {n} →",
    ru: "К ближайшему вагону с данными: {n} →",
    en: "Nearest car with data: {n} →",
  },
  "car.whyAlert": { kk: "Неге дабыл", ru: "Почему тревога", en: "Why the alert" },
  "car.whyForecast": { kk: "Неге назар", ru: "Почему внимание", en: "Why watch" },
  "car.state": { kk: "Жағдайы", ru: "Состояние", en: "Status" },
  "car.hypotheses": {
    kk: "Инженерге болжамдар · диагноз емес",
    ru: "Гипотезы для инженера · не диагноз",
    en: "Hypotheses for the engineer · not a diagnosis",
  },
  "sensor.interior": { kk: "Салон", ru: "Салон", en: "Cabin" },
  "sensor.setpoint": { kk: "Белгіленген мән", ru: "Уставка", en: "Setpoint" },
  "sensor.outdoor": { kk: "Сыртта (датчик)", ru: "Снаружи (датчик)", en: "Outside (sensor)" },
  "sensor.outdoorPin": { kk: "Сыртта", ru: "Снаружи", en: "Outside" },
  "sensor.supply": { kk: "Берілетін ауа", ru: "Подача воздуха", en: "Supply air" },
  "sensor.supplyPin": { kk: "Беріліс", ru: "Подача", en: "Supply" },
  "sensor.measured": { kk: "өлшенді", ru: "измерено", en: "measured" },
  "sensor.deviation": { kk: "Ауытқу", ru: "Отклонение", en: "Deviation" },
  "sensor.deviationTag": {
    kk: "есеп: салон − белгіленген мән",
    ru: "расчёт: салон − уставка",
    en: "computed: cabin − setpoint",
  },
  "sensor.forecast": { kk: "Болжам +30 мин", ru: "Прогноз +30 мин", en: "Forecast +30 min" },
  "sensor.forecastTag": { kk: "модель · MAE ±{mae}", ru: "модель · MAE ±{mae}", en: "model · MAE ±{mae}" },
  "sensor.forecastHidden": { kk: "көрсетілмейді", ru: "не показывается", en: "not shown" },
  "forecast.train3": {
    kk: "Модель болжамы: Train_3 оқытуға қатыспаған.",
    ru: "Прогноз модели: Train_3 не участвовал в обучении.",
    en: "Model forecast: Train_3 was not used in training.",
  },
  "forecast.hidden": {
    kk: "Болжам көрсетілмейді: {vehicle} модельді оқытуға қолданылған, баға адал болмас еді.",
    ru: "Прогноз не показывается: {vehicle} использовался при обучении модели, оценка была бы нечестной.",
    en: "No forecast shown: {vehicle} was used to train the model, so the estimate would not be honest.",
  },
  mismatch: {
    kk: "<b>Ауа райымен салыстыру:</b> «сыртта» датчигі {sensor} (NN4MSP, Италия, тамыз), ал {station} маңындағы учаскеде қазір {weather} (Open-Meteo). Бұл әр түрлі жер мен маусымның деректері: replay механиканы көрсетеді, Қазақстан климатын емес.",
    ru: "<b>Сверка с погодой:</b> датчик «снаружи» {sensor} (NN4MSP, Италия, август), а на участке у {station} сейчас {weather} (Open-Meteo). Это данные из разных мест и сезонов: replay показывает механику, не климат Казахстана.",
    en: "<b>Weather check:</b> the “outside” sensor reads {sensor} (NN4MSP, Italy, August), while the section near {station} is now {weather} (Open-Meteo). These come from different places and seasons: the replay shows the mechanics, not Kazakhstan’s climate.",
  },
  "exc.title": {
    kk: "Дереккөздегі өлшенген шектен асулар",
    ru: "Измеренные превышения в источнике",
    en: "Measured exceedances in the source",
  },
  "exc.count": { kk: " · {n} {word}", ru: " · {n} {word}", en: " · {n} {word}" },
  "exc.none": {
    kk: "Replay-дің барлық {n} қадамында {thr} °C шегінен асу өлшенбеген.",
    ru: "За все {n} шагов replay превышений порога {thr} °C не измерено.",
    en: "No exceedance of {thr} °C was measured in all {n} replay steps.",
  },
  "exc.more": { kk: "тағы {n}", ru: "и ещё {n}", en: "and {n} more" },
  "exc.now": {
    kk: "Қазір өлшенген шектен асу сәті көрсетілген.",
    ru: "Сейчас показан момент измеренного превышения.",
    en: "This is a moment of measured exceedance.",
  },
  "exc.jump": {
    kk: "{time} өлшенген шектен асуға өту →",
    ru: "Перейти к измеренному превышению {time} →",
    en: "Go to the measured exceedance at {time} →",
  },
  "action.recommended": { kk: "Ұсынылатын әрекет", ru: "Рекомендуемое действие", en: "Recommended action" },
  "action.fix": { kk: "Тексеруді тіркеу", ru: "Зафиксировать проверку", en: "Log an inspection" },
  "car.records": { kk: "Журналдағы вагон жазбалары", ru: "Записи по вагону в журнале", en: "Log records for this car" },
  // car types
  "type.kupe": { kk: "купе · 40 орын", ru: "купе · 40 мест", en: "compartment · 40 berths" },
  "type.platskart": { kk: "плацкарт · 56–58 орын", ru: "плацкарт · 56–58 мест", en: "open sleeper · 56–58 berths" },
  "type.staff": { kk: "штаб вагоны", ru: "штабной", en: "staff car" },
  "type.generator": { kk: "электр станциясы вагоны", ru: "вагон-электростанция", en: "generator car" },
  "type.restaurant": { kk: "мейрамхана вагоны", ru: "вагон-ресторан", en: "restaurant car" },
  "type.prm": {
    kk: "мүмкіндігі шектеулілерге · 18 орын",
    ru: "для маломобильных · 18 мест",
    en: "accessible · 18 berths",
  },
  "type.scenario": { kk: "түрі жарияланбаған", ru: "тип не опубликован", en: "type not published" },
  "strip.generator": { kk: "генератор", ru: "генератор", en: "generator" },
  "strip.nodata": { kk: "дерек жоқ", ru: "нет данных", en: "no data" },
  "strip.aria": {
    kk: "{n}-вагон ({type}): {status}",
    ru: "Вагон {n} ({type}): {status}",
    en: "Car {n} ({type}): {status}",
  },
  "strip.cabin": { kk: ", салон {t}", ru: ", салон {t}", en: ", cabin {t}" },
  "consist.aria": {
    kk: "Таңдалған пойыздың құрамы. Вагонды таңдаңыз.",
    ru: "Состав выбранного поезда. Выберите вагон.",
    en: "Consist of the selected train. Pick a car.",
  },
  // train header
  "th.running": { kk: "жолда, маршруттың {p}%", ru: "в пути, {p}% маршрута", en: "running, {p}% of the route" },
  "th.before": {
    kk: "әлі жөнелмеген (жөнелту {time})",
    ru: "ещё не отправился (отпр. {time})",
    en: "not departed yet (dep. {time})",
  },
  "th.arrived": { kk: "келді", ru: "прибыл", en: "arrived" },
  "th.source": { kk: "дереккөз ↗", ru: "источник ↗", en: "source ↗" },
  "th.position": {
    kk: "Орны кесте бойынша {link}, GPS емес.",
    ru: "Позиция по расписанию {link}, не GPS.",
    en: "Position by timetable {link}, not GPS.",
  },
  "freq.daily": { kk: "күн сайын", ru: "ежедневно", en: "daily" },
  "freq.alternate": { kk: "күн ара", ru: "через день", en: "every other day" },
  // journal
  "journal.title": { kk: "Тексерулердің демо-журналы", ru: "Демо-журнал проверок", en: "Inspection demo log" },
  "journal.close": { kk: "Журналды жабу", ru: "Закрыть журнал", en: "Close log" },
  "journal.process": {
    kk: "{label}. Процесс: диспетчер тіркейді → инженер себепті растайды → жазба ТҚКЖ тарихына дайын.",
    ru: "{label}. Процесс: диспетчер фиксирует → инженер подтверждает причину → запись готова для истории ТОиР.",
    en: "{label}. Process: dispatcher logs → engineer confirms the cause → record is ready for the maintenance history.",
  },
  "journal.empty": {
    kk: "Әзірге жазба жоқ. Дабылы бар вагонды ашып, «Тексеруді тіркеу» батырмасын басыңыз.",
    ru: "Пока нет записей. Откройте вагон с тревогой и нажмите «Зафиксировать проверку».",
    en: "No records yet. Open a car with an alert and press “Log an inspection”.",
  },
  "journal.label": {
    kk: "Демо-журнал · тек осы браузерде сақталады · ҚТЖ-ға жіберілмейді",
    ru: "Демо-журнал · хранится только в этом браузере · в КТЖ не отправляется",
    en: "Demo log · stored only in this browser · not sent to KTZ",
  },
  "rec.head": {
    kk: "{train} · {car}-вагон · {time}",
    ru: "{train} · вагон {car} · {time}",
    en: "{train} · car {car} · {time}",
  },
  "rec.meta": {
    kk: "Салон {i} · белгіленген {s} · беріліс {sup} · болжам {f}",
    ru: "Салон {i} · уставка {s} · подача {sup} · прогноз {f}",
    en: "Cabin {i} · setpoint {s} · supply {sup} · forecast {f}",
  },
  "rec.weather": { kk: "Учаскедегі ауа райы: {w}", ru: "Погода на участке: {w}", en: "Weather on the section: {w}" },
  "rec.weatherValue": {
    kk: "{station}: {t} °C, екпін {g} м/с (Open-Meteo)",
    ru: "{station}: {t} °C, порывы {g} м/с (Open-Meteo)",
    en: "{station}: {t} °C, gusts {g} m/s (Open-Meteo)",
  },
  "rec.created": {
    kk: "Диспетчер {time} құрды · {state}",
    ru: "Создано диспетчером в {time} · {state}",
    en: "Created by dispatcher at {time} · {state}",
  },
  "rec.checked": { kk: "тексерілді", ru: "проверено", en: "reviewed" },
  "rec.waiting": { kk: "инженерді күтуде", ru: "ожидает инженера", en: "awaiting engineer" },
  "rec.engineer": { kk: "Инженердің шешімі:", ru: "Решение инженера:", en: "Engineer decision:" },
  "rec.verdict": { kk: "Инженер {text}.", ru: "Инженер {text}.", en: "The engineer {text}." },
  "rec.ready": {
    kk: "ТҚКЖ тарихына беруге дайын.",
    ru: "Готово к передаче в историю ТОиР.",
    en: "Ready for the maintenance history.",
  },
  "rec.notSent": { kk: " Демода жіберілмейді.", ru: " В демо не передаётся.", en: " Not sent in the demo." },
  "verdict.hvac": { kk: "Кондиционер ақауы", ru: "Неисправность кондиционера", en: "A/C fault" },
  "verdict.hvacText": {
    kk: "климаттық қондырғы ақауын растады",
    ru: "подтвердил неисправность климатической установки",
    en: "confirmed a climate unit fault",
  },
  "verdict.sensor": { kk: "Датчик ақауы", ru: "Неисправность датчика", en: "Sensor fault" },
  "verdict.sensorText": {
    kk: "датчик ақауын растады",
    ru: "подтвердил неисправность датчика",
    en: "confirmed a sensor fault",
  },
  "verdict.no": { kk: "Расталмады", ru: "Не подтверждено", en: "Not confirmed" },
  "verdict.noText": {
    kk: "себепті растамады, бақылау жалғасады",
    ru: "не подтвердил причину, наблюдение продолжается",
    en: "did not confirm the cause, monitoring continues",
  },
  "toast.created": {
    kk: "<b>{id} құрылды</b> · {train} · {car}-вагон · инженерді күтуде.",
    ru: "<b>{id} создана</b> · {train} · вагон {car} · ожидает инженера.",
    en: "<b>{id} created</b> · {train} · car {car} · awaiting engineer.",
  },
  "toast.open": { kk: "Журналды ашу", ru: "Открыть журнал", en: "Open log" },
  "toast.verdict": {
    kk: "Инженердің шешімі сақталды. Жазба ТҚКЖ тарихына дайын.",
    ru: "Решение инженера сохранено. Запись готова для истории ТОиР.",
    en: "Engineer decision saved. The record is ready for the maintenance history.",
  },
  "announce.created": {
    kk: "{id} жазбасы журналда құрылды",
    ru: "Запись {id} создана в журнале",
    en: "Record {id} created in the log",
  },
  "announce.train": { kk: "Таңдалды: {train} {name}", ru: "Выбран {train} {name}", en: "Selected {train} {name}" },
  "announce.car": { kk: "{car}-вагон: {status}", ru: "Вагон {car}: {status}", en: "Car {car}: {status}" },
  // dock
  play: { kk: "Ойнату", ru: "Воспроизвести", en: "Play" },
  pause: { kk: "Үзіліс", ru: "Пауза", en: "Pause" },
  "speed.aria": { kk: "Ойнату жылдамдығы", ru: "Скорость воспроизведения", en: "Playback speed" },
  "timeline.aria": {
    kk: "Тарихи ойнату шкаласы",
    ru: "Шкала исторического воспроизведения",
    en: "Historical replay timeline",
  },
  "timeline.value": {
    kk: "{n} қадам / {total}, {time}",
    ru: "Шаг {n} из {total}, {time}",
    en: "Step {n} of {total}, {time}",
  },
  "src.label": {
    kk: "Дереккөз өлшемі · жылы жасырылған",
    ru: "Измерение источника · год скрыт",
    en: "Source measurement · year withheld",
  },
  "src.step": { kk: "қадам {n} / {total}", ru: "шаг {n} / {total}", en: "step {n} / {total}" },
  "src.gap": {
    kk: "қадам алдында дереккөзде бос орын: {dur}",
    ru: "пропуск в источнике перед шагом: {dur}",
    en: "source gap before this step: {dur}",
  },
  "legend.alert": { kk: "дабыл", ru: "тревога", en: "alert" },
  "legend.forecast": { kk: "болжам", ru: "прогноз", en: "forecast" },
  "legend.ok": { kk: "қалыпты", ru: "норма", en: "normal" },
  "legend.nodata": { kk: "телеметрия жоқ", ru: "нет телеметрии", en: "no telemetry" },
  // help
  "help.title": { kk: "Басқару", ru: "Управление", en: "Controls" },
  "help.close": { kk: "Жабу", ru: "Закрыть", en: "Close" },
  "help.space": { kk: "үзіліс / ойнату", ru: "пауза / воспроизведение", en: "pause / play" },
  "help.arrows": {
    kk: "replay қадамы артқа / алға",
    ru: "шаг replay назад / вперёд",
    en: "replay step back / forward",
  },
  "help.brackets": { kk: "алдыңғы / келесі вагон", ru: "предыдущий / следующий вагон", en: "previous / next car" },
  "help.n": { kk: "келесі пойыз", ru: "следующий поезд", en: "next train" },
  "help.views": { kk: "желі / құрам / вагон", ru: "сеть / состав / вагон", en: "network / consist / car" },
  "help.w": { kk: "маршруттардағы ауа райы", ru: "погода на маршрутах", en: "weather on routes" },
  "help.zoom": { kk: "жақындату / алыстату", ru: "приблизить / отдалить", en: "zoom in / out" },
  "help.a": { kk: "ең күрделі дабылға", ru: "к самой серьёзной тревоге", en: "jump to the most serious alert" },
  "help.j": { kk: "демо-журнал", ru: "демо-журнал", en: "demo log" },
  "help.l": { kk: "тілді ауыстыру", ru: "сменить язык", en: "switch language" },
  "help.esc": {
    kk: "артқа: вагон → құрам → желі",
    ru: "шаг назад: вагон → состав → сеть",
    en: "back: car → consist → network",
  },
  "help.mouse": { kk: "Тінтуір", ru: "Мышь", en: "Mouse" },
  "help.mouseText": {
    kk: "сүйреу: айналдыру · оң батырма: жылжыту · дөңгелек: масштаб · вагонды басу: ашу",
    ru: "перетащить: вращать · правая кнопка: сдвиг · колесо: масштаб · клик по вагону: открыть",
    en: "drag: rotate · right button: pan · wheel: zoom · click a car: open",
  },
  "help.space.key": { kk: "Бос орын", ru: "Пробел", en: "Space" },
  "mae.line": {
    kk: "MAE {a} °C, базалық болжамда {b} °C (бөлек үшінші құрам)",
    ru: "MAE {a} °C против {b} °C у базового прогноза (отдельный третий состав)",
    en: "MAE {a} °C vs {b} °C for the baseline forecast (separate third train)",
  },
  // status
  "status.alert": { kk: "Шектен асу өлшенді", ru: "Измерено превышение", en: "Measured exceedance" },
  "status.forecast": { kk: "Шектен асу болжамы", ru: "Прогноз превышения", en: "Forecast exceedance" },
  "status.ok": { kk: "Шек ішінде", ru: "В пределах порога", en: "Within threshold" },
  "status.nodata": { kk: "Телеметрия жоқ", ru: "Нет телеметрии", en: "No telemetry" },
  // explanations
  "ex.gap.head": { kk: "Бұл қадамда өлшем жоқ", ru: "В этом шаге нет измерения", en: "No measurement at this step" },
  "ex.gap.fact": {
    kk: "Бұл орынға датчик бекітілген, бірақ дереккөзде осы сәтке жол жоқ. RT соңғы белгілі мәнді емес, бос орынды көрсетеді.",
    ru: "Датчик за этой позицией закреплён, но в источнике нет строки на этот момент. RT показывает пропуск, а не последнее известное значение.",
    en: "A sensor is assigned to this position, but the source has no row for this moment. RT shows the gap, not the last known value.",
  },
  "ex.gap.action": {
    kk: "Келесі өлшемді күту",
    ru: "Дождаться следующего измерения",
    en: "Wait for the next measurement",
  },
  "ex.gap.actionText": {
    kk: "Бос орындар қайталанса, байланыс арнасы мен борттық тіркегішті тексеру.",
    ru: "Если пропуски повторяются, проверить канал связи и бортовой регистратор.",
    en: "If gaps repeat, check the data link and the on-board logger.",
  },
  "ex.none.head": {
    kk: "Бұл орынның датчиктері қосылмаған",
    ru: "Датчики этой позиции не подключены",
    en: "No sensors connected at this position",
  },
  "ex.none.fact": {
    kk: "Бірде-бір өлшем жоқ. RT мәндерді ойдан қоспайды және деректерсіз болжам жасамайды.",
    ru: "Нет ни одного измерения. RT не подставляет значения и не строит прогноз без данных.",
    en: "There are no measurements. RT does not invent values or forecast without data.",
  },
  "ex.none.action": { kk: "Дереккөзді қосу", ru: "Подключить источник данных", en: "Connect a data source" },
  "ex.none.actionText": {
    kk: "Вагон идентификаторы мен климаттық телеметрия ағыны қажет. Оған дейін орын құрамда көрінеді, бірақ бақыланбайды.",
    ru: "Нужен идентификатор вагона и поток климатической телеметрии. До этого позиция видна в составе, но не контролируется.",
    en: "A car ID and a climate telemetry stream are needed. Until then the position is visible in the consist but not monitored.",
  },
  "ex.warmer": { kk: "жылырақ", ru: "теплее", en: "warmer" },
  "ex.colder": { kk: "суығырақ", ru: "холоднее", en: "colder" },
  "ex.cabin": {
    kk: "Салон {interior}, белгіленген мән {setpoint}: {abs} {dir}. Интерфейс шегі {thr}.",
    ru: "Салон {interior} при уставке {setpoint}: на {abs} {dir}. Порог интерфейса {thr}.",
    en: "Cabin {interior} vs setpoint {setpoint}: {abs} {dir}. Interface threshold {thr}.",
  },
  "ex.supplyWarm": {
    kk: "Берілетін ауа {supply}, салоннан суық емес. Датчигі бар басқа {n} вагонда беріліс {min}…{max}.",
    ru: "Подача воздуха {supply}, не холоднее салона. У {n} других вагонов с датчиками подача {min}…{max}.",
    en: "Supply air {supply}, not colder than the cabin. In {n} other cars with sensors supply is {min}…{max}.",
  },
  "ex.supplyDiff": {
    kk: "Берілетін ауа {supply}, басқа вагондар медианасынан ({median}) {diff} {dir}.",
    ru: "Подача воздуха {supply}, на {diff} {dir} медианы других вагонов ({median}).",
    en: "Supply air {supply}, {diff} {dir} than the median of other cars ({median}).",
  },
  "ex.supplyNormal": {
    kk: "Берілетін ауа {supply}, басқа вагондарға жақын (медиана {median}).",
    ru: "Подача воздуха {supply}, близко к другим вагонам (медиана {median}).",
    en: "Supply air {supply}, close to other cars (median {median}).",
  },
  "ex.local": {
    kk: "Басқа вагондардың медианалық ауытқуы {peer}: ауытқу жергілікті, жалпы ауа райы оны түсіндірмейді.",
    ru: "У других вагонов медианное отклонение {peer}: отклонение локальное, общая погода его не объясняет.",
    en: "Other cars' median deviation is {peer}: the deviation is local, general weather does not explain it.",
  },
  "ex.common": {
    kk: "Басқа вагондарда да медианалық ауытқу байқалады ({peer}): ортақ фактор болуы мүмкін.",
    ru: "У других вагонов медианное отклонение тоже заметное ({peer}): возможен общий фактор.",
    en: "Other cars also deviate ({peer} median): a common factor is possible.",
  },
  "ex.outdoor": { kk: "Сыртта {t}.", ru: "Снаружи {t}.", en: "Outside {t}." },
  "ex.run": {
    kk: "Шектен асу {start} бастап {dur} қатарынан сақталады{clip}.",
    ru: "Превышение держится {dur} подряд, с {start}{clip}.",
    en: "The exceedance has lasted {dur} in a row since {start}{clip}.",
  },
  "ex.runClip": {
    kk: " (оған дейін деректерде бос орын)",
    ru: " (до этого пропуск в данных)",
    en: " (data gap before that)",
  },
  "ex.single": {
    kk: "Шектен асудың жалғыз {step} минуттық аралығы.",
    ru: "Единичный {step}-минутный интервал превышения.",
    en: "A single {step}-minute interval above the threshold.",
  },
  "ex.hyp.cooling": {
    kk: "Салқындату суық ауа бермейді: кондиционердің компрессоры мен конденсаторын тексеру.",
    ru: "Охлаждение не выдаёт холодный воздух: проверить компрессор и конденсатор кондиционера.",
    en: "Cooling is not delivering cold air: check the air-conditioning compressor and condenser.",
  },
  "ex.hyp.dampers": {
    kk: "Берілетін ауа температурасының датчигі мен жапқыштардың күйін тексеру.",
    ru: "Проверить датчик температуры подачи и положение заслонок.",
    en: "Check the supply-air temperature sensor and damper positions.",
  },
  "ex.hyp.control": {
    kk: "Реттеуді тексеру: белгіленген мән, жылыту жұмысы, сыртқы ауа клапандары.",
    ru: "Проверить регулирование: уставка, работа подогрева, клапаны наружного воздуха.",
    en: "Check control: setpoint, heater operation, outside-air valves.",
  },
  "ex.hyp.sensor": {
    kk: "Салон температурасының датчигін тексеру: жалғыз ауытқу өлшеу қатесі болуы мүмкін.",
    ru: "Проверить датчик температуры салона: единичное отклонение может быть ошибкой измерения.",
    en: "Check the cabin temperature sensor: a single deviation may be a measurement error.",
  },
  "ex.hyp.load": {
    kk: "Салонның жүктемесі мен тығыздығын тексеру: есіктер, терезелер, жолаушылар саны.",
    ru: "Проверить нагрузку и герметичность салона: двери, окна, число пассажиров.",
    en: "Check cabin load and sealing: doors, windows, passenger count.",
  },
  "ex.head.alertWarm": {
    kk: "Салон белгіленген мәнге қарағанда {dev} °C, жылы ауа беріледі",
    ru: "Салон {dev} °C к уставке, подаётся тёплый воздух",
    en: "Cabin {dev} °C vs setpoint, warm air supplied",
  },
  "ex.head.alert": {
    kk: "Салон белгіленген мәнге қарағанда {dev} °C",
    ru: "Салон {dev} °C к уставке",
    en: "Cabin {dev} °C vs setpoint",
  },
  "ex.head.forecast": {
    kk: "30 минуттан кейін {f} ауытқу күтіледі",
    ru: "Через 30 минут ожидается отклонение {f}",
    en: "A deviation of {f} is expected in 30 minutes",
  },
  "ex.head.ok": {
    kk: "Ауытқу {abs}, шектен төмен",
    ru: "Отклонение {abs}, ниже порога",
    en: "Deviation {abs}, below threshold",
  },
  "ex.act.alert": {
    kk: "Климаттық қондырғыны тексеруді тапсыру",
    ru: "Поручить проверку климатической установки",
    en: "Assign an inspection of the climate unit",
  },
  "ex.act.alertText": {
    kk: "Диспетчер оқиғаны тіркейді. Инженер себепті растайды немесе қабылдамайды, нәтиже ТҚКЖ тарихына түседі.",
    ru: "Диспетчер фиксирует событие. Инженер подтверждает или отклоняет причину, результат идёт в историю ТОиР.",
    en: "The dispatcher logs the event. An engineer confirms or rejects the cause, and the result goes into the maintenance history.",
  },
  "ex.act.forecast": { kk: "Бақылауды күшейту", ru: "Усилить наблюдение", en: "Watch closely" },
  "ex.act.forecastText": {
    kk: "Келесі өлшемдерді болжаммен салыстыру. Бұл әлі расталмаған ақау.",
    ru: "Сравнить следующие измерения с прогнозом. Это ещё не подтверждённая неисправность.",
    en: "Compare the next measurements with the forecast. This is not a confirmed fault.",
  },
  "ex.act.ok": { kk: "Мониторингті жалғастыру", ru: "Продолжать мониторинг", en: "Keep monitoring" },
  "ex.act.okText": {
    kk: "Өлшенген және болжанған ауытқу таңдалған шектен төмен.",
    ru: "Измеренное и прогнозное отклонение ниже выбранного порога.",
    en: "Measured and forecast deviation are below the chosen threshold.",
  },
  // chart
  "chart.aria": {
    kk: "Дереккөздің 6 сағатындағы белгіленген мәннен ауытқу және 30 минутқа болжам",
    ru: "Отклонение от уставки за 6 часов источника и прогноз на 30 минут",
    en: "Deviation from setpoint over 6 source hours and the 30-minute forecast",
  },
  "chart.h6": { kk: "−6 сағ", ru: "−6 ч", en: "−6 h" },
  "chart.thr": { kk: "шек {thr} °C", ru: "порог {thr} °C", en: "threshold {thr} °C" },
  "chart.gap": { kk: "бос орын", ru: "пропуск", en: "gap" },
  "chart.gapBefore": {
    kk: "Бұл қадам алдында дереккөзде бос орын",
    ru: "Перед этим шагом пропуск в данных источника",
    en: "Source gap before this step",
  },
  "chart.noForecast": { kk: "болжамсыз", ru: "без прогноза", en: "no forecast" },
  "chart.measured": {
    kk: "өлшенді |салон − белгіленген|",
    ru: "измерено |салон − уставка|",
    en: "measured |cabin − setpoint|",
  },
  "chart.breaks": { kk: " · үзілістер = жол жоқ", ru: " · разрывы = нет строки", en: " · breaks = missing row" },
  "chart.forecast": {
    kk: "модель болжамы ± MAE {mae} °C",
    ru: "прогноз модели ± MAE {mae} °C",
    en: "model forecast ± MAE {mae} °C",
  },
  // durations
  "dur.min": { kk: "{m} мин", ru: "{m} мин", en: "{m} min" },
  "dur.h": { kk: "{h} сағ", ru: "{h} ч", en: "{h} h" },
  "dur.hm": { kk: "{h} сағ {m} мин", ru: "{h} ч {m} мин", en: "{h} h {m} min" },
  "dur.d": { kk: "{d} тәул", ru: "{d} сут", en: "{d} d" },
  "dur.dh": { kk: "{d} тәул {h} сағ", ru: "{d} сут {h} ч", en: "{d} d {h} h" },
  // consist labels from adapters
  "consist.scenario": {
    kk: "{n} орындық құрам: интерфейс сценарийі, расталған құрам емес",
    ru: "Состав из {n} позиций: сценарий интерфейса, не подтверждённая составность",
    en: "{n}-position consist: interface scenario, not a confirmed consist",
  },
  "telemetry.none": { kk: "телеметрия ағыны жоқ", ru: "нет потока телеметрии", en: "no telemetry stream" },
};

Object.assign(D, MORE);

const KEY = "rt-lang";
function initial() {
  const fromUrl = new URLSearchParams(location.search).get("lang");
  if (LANGS.some((l) => l.id === fromUrl)) return fromUrl;
  try {
    const saved = window.localStorage.getItem(KEY);
    if (LANGS.some((l) => l.id === saved)) return saved;
  } catch {
    /* storage can be blocked */
  }
  // Russian by default: the jury laptop locale should not pick the language.
  return "ru";
}

let lang = initial();
const listeners = new Set();

export const getLang = () => lang;
export function setLang(next) {
  if (!LANGS.some((l) => l.id === next) || next === lang) return;
  lang = next;
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    /* storage can be blocked */
  }
  listeners.forEach((fn) => fn(lang));
}
export const onLang = (fn) => listeners.add(fn);

/** Translate a key and fill {placeholders}. Unknown keys fall back to Russian, then to the key. */
export function t(key, params = {}) {
  const entry = D[key];
  let text = entry ? (entry[lang] ?? entry.ru) : key;
  if (Array.isArray(text)) text = text[0];
  return text.replace(/\{(\w+)\}/g, (_, name) => (name in params ? params[name] : `{${name}}`));
}

/** Plural word for n from a key holding [one, few, many]. */
const RULES = { kk: new Intl.PluralRules("kk"), ru: new Intl.PluralRules("ru"), en: new Intl.PluralRules("en") };
export function tp(key, n) {
  const forms = D[key]?.[lang] ?? D[key]?.ru;
  if (!Array.isArray(forms)) return t(key);
  const cat = RULES[lang].select(n);
  return cat === "one" ? forms[0] : cat === "few" ? forms[1] : forms[2];
}

/** Localised value from a data object {kk, ru, en} or a plain string. */
export const L = (value) => (value && typeof value === "object" ? (value[lang] ?? value.ru ?? "") : (value ?? ""));

/** Decimal separator: comma for kk and ru, point for en. */
export const decimal = () => (lang === "en" ? "." : ",");
