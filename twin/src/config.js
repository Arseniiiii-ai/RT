import { assertSources } from "./adapters/contracts.js";
import {
  createConsist,
  createHistoricalTelemetry,
  createNoTelemetry,
  createScheduledPosition,
  parseLocal,
} from "./adapters/historical.js";
import { createDemoJournal } from "./adapters/journal.js";
import { createWeather } from "./domain/weather.js";

/**
 * Single place where data sources are chosen. For a KTZ pilot, replace these
 * factories with GPS, telemetry, consist and maintenance adapters that honour
 * the same contracts (see adapters/contracts.js). The UI does not change.
 *
 * Every train gets its own telemetry, position and consist source. One
 * maintenance log and one weather source are shared by the network.
 */
export function createSources(data) {
  const { operations, network } = data;
  const spec = network.trains;
  const base = createHistoricalTelemetry(operations, { vehicle: "Train_3", positions: { 1: 1 }, forecast: true });
  const maintenance = createDemoJournal();
  const routes = new Map(network.routes.map((r) => [r.id, r]));

  const trains = spec.trains.map((train) => {
    const sources = assertSources({
      telemetry: train.telemetry ? createHistoricalTelemetry(operations, train.telemetry) : createNoTelemetry(base),
      position: createScheduledPosition(train),
      consist: createConsist(train),
      maintenance,
    });
    return {
      id: train.id,
      spec: train,
      stock: spec.rolling_stock[train.stock],
      route: routes.get(train.id),
      ...sources,
    };
  });

  // The replay axis is the trip of the primary train (No. 3): telemetry steps map onto it.
  const primary = trains.find((t) => t.spec.primary) ?? trains[0];
  const clock = {
    start: parseLocal(primary.spec.depart),
    end: parseLocal(primary.spec.arrive),
    at(progress) {
      return this.start + Math.max(0, Math.min(1, progress)) * (this.end - this.start);
    },
  };

  return {
    trains,
    primary,
    clock,
    maintenance,
    weather: createWeather(network),
    network,
    scenarioNote: spec.scenario_note,
  };
}
