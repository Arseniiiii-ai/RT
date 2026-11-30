/**
 * MaintenanceLog for the demo. Records live only in this browser and nothing
 * is sent anywhere. A KTZ adapter would post to the maintenance system instead.
 */
import { t } from "../i18n.js";

const KEY = "rt-demo-journal-v1";

function load() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function createDemoJournal() {
  let records = load();
  const save = () => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(records));
    } catch {
      /* storage can be blocked */
    }
  };
  return {
    meta: {
      kind: "demo-browser",
      sendsToKtz: false,
      get label() {
        return t("journal.label");
      },
    },
    list: () => records.slice(),
    create(draft) {
      const next = records.reduce((max, r) => Math.max(max, Number(String(r.id).split("-")[1]) || 0), 0) + 1;
      const record = {
        ...draft,
        id: `DEMO-${String(next).padStart(4, "0")}`,
        createdAt: new Date().toISOString(),
        state: "awaiting_engineer",
        engineerVerdict: null,
      };
      records = [record, ...records];
      save();
      return record;
    },
    review(id, verdict) {
      let updated = null;
      records = records.map((r) =>
        r.id === id ? (updated = { ...r, engineerVerdict: verdict, state: "cause_reviewed", reviewedAt: new Date().toISOString() }) : r,
      );
      save();
      return updated;
    },
  };
}
