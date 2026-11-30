// NN4MSP hides the year. Timestamps are "MM-DD HH:MM", and a fixed non-leap
// year is used only for minute arithmetic between frames.
import { t } from "../i18n.js";

const DAYS_BEFORE_MONTH = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

export function parseSourceTime(label) {
  const [date, clock] = label.split(" ");
  const [month, day] = date.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  return ((DAYS_BEFORE_MONTH[month - 1] + day - 1) * 24 + hour) * 60 + minute;
}

/** "08-10 08:00" becomes "10.08 08:00" */
export function sourceLabel(label) {
  const [date, clock] = label.split(" ");
  const [month, day] = date.split("-");
  return `${day}.${month} ${clock}`;
}

export function durationLabel(minutes) {
  const m = Math.round(minutes);
  if (m < 60) return t("dur.min", { m });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h < 48) return rest ? t("dur.hm", { h, m: rest }) : t("dur.h", { h });
  const d = Math.floor(h / 24);
  const hh = h % 24;
  return hh ? t("dur.dh", { d, h: hh }) : t("dur.d", { d });
}
