# RT · plan to win case 1.2 (1–3 December 2026)

Case 1.2 is called **«Распределение нового парка и предиктивное ТО»**. The jury will check two halves: where to send the new cars, and which cars need maintenance before they fail. RT today is very strong on the second half for one trip and almost silent on the first half.

## 1. Where RT stands against the rubric

| Criterion (points)          | Now (estimate) | Why                                                                                                   | What lifts it                                                                                        |
| --------------------------- | -------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Актуальность (20)           | 11             | Strong open KTZ context (2 225 cars, 36–42% wear, 557 Stadler), but no interview from our case owner. | One 10-minute call with the rolling stock department or a depot engineer, quoted in their own words. |
| Техническая реализация (25) | 20             | Real 3D twin, real NN4MSP data, MAE 0,3404 vs 0,3837 baseline, adapters, offline build.               | Fleet tab with risk ranking that flies into the 3D car. Finished 3 languages.                        |
| Эффект и экономика (20)     | 5              | No numbers at all.                                                                                    | Transparent calculator: formula, labelled assumptions, break-even, pilot KPIs.                       |
| Масштабируемость (15)       | 11             | 8 trains, adapter contracts, Kazakhstan network.                                                      | Show the same screen for the full fleet and for 557 Stadler cars by 2030.                            |
| Инновационность (10)        | 8              | 3D twin plus weather plus explainable alerts is rare.                                                 | Keep. Do not add more features here.                                                                 |
| Презентация (10)            | 6              | Not rehearsed in the 7-part format, no backup.                                                        | 7 slides, 2+ speakers, timer rehearsal, backup video, concrete ask.                                  |
| **Total**                   | **≈61**        |                                                                                                       | **Target 85+**                                                                                       |

## 2. Gaps against the case card

| Case card asks for                           | RT now                   | Fix                                                                                            |
| -------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------- |
| Панель состояния всего парка                 | 8 trains on a map        | Fleet tab: all cars, status by node (кондиционер, отопление, тележка, двери), filters by route |
| Рейтинг вагонов по риску отказа              | Alerts list for one trip | Ranked table, click a row and the camera flies to that car in 3D                               |
| План ввода новых вагонов по маршрутам        | Missing                  | Allocation plan: next Stadler block per route, with constraints and reasons                    |
| Метрики: отцепки, КТГ, среднесуточный пробег | Missing                  | KPI strip on the Fleet tab, every value marked «сценарий» until KTZ data arrives               |
| Доходность маршрутов                         | Missing                  | Input column in the allocation plan, scenario values, source named as Департамент экономики    |

Good news: the archived planner from commit `a92f515` (`dist/legacy-synthetic.html`) already had «Обзор парка», «Риски и обслуживание», «План нового парка» with 16-car blocks, a 7-day heating risk and CSV export. Port its logic into the twin as a Fleet tab instead of writing it from zero.

## 3. Day plan

### Today, 1 December (обкатка)

1. Show the current build as it is (Russian, works offline). Do not show half-done features.
2. Write down every jury remark word for word. These become the «Доработки» list in the Stage 7 blank.
3. Call the case department from the organizers' contact table (Департамент управления подвижным составом). Ask three questions: how a car is detached today, how often for climate, how new cars are assigned to routes.
4. Run 2–3 short user tests (Stage 7 sheet). Even a teammate's relative who works at a depot counts more than nothing.

### 2 December (рихтовка)

1. Fleet tab, risk ranking, allocation plan, KPI strip (code).
2. Economics calculator (code plus one slide).
3. Finish ҚАЗ / РУС / ENG.
4. Seven slides, backup screenshots and a 3-minute screen recording of the demo.
5. Two full rehearsals with a timer, two speakers.

### 3 December (final, Astana)

1. Laptop with `RT-demo.html` offline, backup video on a USB stick, charger, HDMI or USB-C adapter.
2. One run-through an hour before the slot.

## 4. The 20-minute talk (Stage 8 format)

| Part               | Time | Speaker           | Content in one line                                                                                    |
| ------------------ | ---- | ----------------- | ------------------------------------------------------------------------------------------------------ |
| 1. Задача          | 2:00 | A                 | 2 225 cars, 36–42% wear, 557 Stadler arriving. Where to send them and which old car fails next.        |
| 2. Как разбирались | 2:30 | A                 | Interviews, KTZ open data, 4 audited datasets, why anonymous IDs cannot be glued together.             |
| 3. Решение         | 2:30 | B                 | One screen from the whole fleet down to one car salon. Ranking, allocation, explainable alert, action. |
| 4. Показ           | 6:00 | B drives, A talks | Live click path below.                                                                                 |
| 5. Проверка        | 2:30 | C                 | MAE 0,3404 vs 0,3837 on a held-out train, user test results, what is still scenario.                   |
| 6. Эффект          | 2:30 | C                 | Formula, assumptions, break-even, pilot KPIs.                                                          |
| 7. Что дальше      | 2:00 | A                 | The concrete ask.                                                                                      |

Each slide: at most 5 lines. In the twin, the **▶ Показ** button (or PageDown on a presentation clicker) walks through steps 1 to 7 below on its own, each step lands on the same screen every time, and Esc leaves the demo. Live click path for part 4:

1. Fleet tab: ranking by risk, top car is red.
2. Click it: the camera flies to train №3/4, car 03.
3. Alarm: setpoint, supply air, 30-minute forecast, hypothesis «не диагноз».
4. «Зафиксировать проверку»: record appears in the journal.
5. Car 24: jump to its real measured exceedance. Car 23: virtual sensor «оценка», checked on real cars (say the MAE out loud).
6. Weather «Буран 10.03.2026»: storm risk along the route.
7. Allocation plan: next Stadler block goes to the route with the highest risk times revenue.
8. Switch to ҚАЗ.

## 5. Economics without invented numbers

Show the formula and let the jury plug KTZ values in:

`Effect = unplanned climate detachments per year × share caught early × cost of one detachment − cost of RT`

1. Every input has a label «допущение» or «данные КТЖ».
2. Show break-even: how many prevented detachments per year pay for the pilot.
3. Pilot KPIs: неплановые отцепки по климату, КТГ, среднесуточный пробег, доля ложных тревог, опережение тревоги в часах.

## 6. Questions the jury will ask

| Question                   | Short answer                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Почему это решение?        | KTZ already has GPS and Data Lake. RT adds the missing car layer: state of each car and the action for the engineer.               |
| Сколько стоит?             | Pilot uses data KTZ already has and sensors already installed on Stadler cars. Cost is integration work, estimate in person-weeks. |
| Что мешает внедрить?       | Access to the car registry and detachment history, Stadler telemetry export, temperature norms. Not hardware.                      |
| Почему итальянские данные? | No public KTZ telemetry exists. We show the method on real data and say openly that winter transfer is not proven.                 |
| 99,84%?                    | Only for the derived threshold «отклонение ≥2 °C через 30 минут». The main metric is MAE.                                          |

## 7. The final ask (last sentence of the talk)

«Просим согласовать четырёхнедельный теневой пилот на паре №3/4 и назначить ответственного. Для старта нужны: реестр вагонов и история отцепок за 2 года (Департамент управления подвижным составом), доходность маршрутов (Департамент экономики), климатическая телеметрия Stadler (Департамент цифровизации).»

## 8. Do not

1. Do not use `Шаблон_презентации_..._ITMLab_3_0.pptx`. It belongs to a different hackathon.
2. Do not quote interviews you did not hold. The filled Stage 2–8 blanks in the Telegram folder are Brigade 1, case 1.1.
3. Do not call NN4MSP data KTZ data. Do not call the replay GPS.
