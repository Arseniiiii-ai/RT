import { assertSources } from "./adapters/contracts.js";
import { createHistoricalTelemetry, createScenarioConsist, createScenarioPosition } from "./adapters/historical.js";
import { createDemoJournal } from "./adapters/journal.js";

/**
 * Single place where data sources are chosen. For a KTZ pilot, replace these
 * factories with GPS, telemetry, consist and maintenance adapters that honour
 * the same contracts (see adapters/contracts.js). The UI does not change.
 */
export function createSources(data) {
  return assertSources({
    telemetry: createHistoricalTelemetry(data.operations),
    position: createScenarioPosition({ departure: "13:10", durationMinutes: 19 * 60 + 20 }),
    consist: createScenarioConsist(data.operations.scenario.composition_positions),
    maintenance: createDemoJournal(),
  });
}
