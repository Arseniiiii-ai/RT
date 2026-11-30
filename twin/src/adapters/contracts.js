/**
 * RT data contracts.
 *
 * The interface never reads the historical file directly. It talks to four
 * sources, chosen in `config.js`. Today they are filled from an open
 * historical dataset. For a KTZ pilot each one is swapped for an adapter
 * without touching the UI or the 3D scene.
 *
 * @typedef {Object} CarReading            One measured snapshot of one car.
 * @property {number} interior              Cabin air, °C (measured)
 * @property {number} setpoint              HVAC setpoint, °C (measured)
 * @property {number} outdoor               Outside air, °C (measured)
 * @property {number} supply                Supply air, °C (measured)
 * @property {number} deviation             interior minus setpoint, °C (derived)
 * @property {number} absDeviation          |deviation|, °C (derived)
 * @property {number|null} forecastAbsDeviation30m  Model output, NOT a measurement
 * @property {string} measuredAt            Source timestamp label
 * @property {string} sourceRef             Human-readable origin of the row
 *
 * @typedef {Object} TelemetrySource       KTZ target: on-board HVAC and diagnostics stream
 * @property {{kind:string,name:string,sourceUrl:string,isKtz:boolean,stepMinutes:number,yearHidden:boolean}} meta
 * @property {number} frameCount
 * @property {(i:number)=>string} frameLabel
 * @property {(i:number)=>number} frameMinutes
 * @property {(i:number)=>number} gapBeforeMinutes   Missing source time before frame i
 * @property {number[]} instrumentedPositions
 * @property {(position:number)=>Object|null} binding  Which physical sensor feeds a position
 * @property {(position:number, i:number)=>CarReading|null} reading  null means no telemetry, never imputed
 *
 * @typedef {Object} PositionSource        KTZ target: GPS of the situational centre
 * @property {{kind:string,isGps:boolean,label:string}} meta
 * @property {(progress:number)=>{progress:number,clock:string,dayOffset:number}} at
 *
 * @typedef {Object} ConsistSource         KTZ target: actual consist per trip
 * @property {{kind:string,verified:boolean,label:string}} meta
 * @property {()=>Array<{position:number,label:string}>} cars
 *
 * @typedef {Object} MaintenanceLog        KTZ target: maintenance (ТОиР) work-order system
 * @property {{kind:string,sendsToKtz:boolean,label:string}} meta
 * @property {()=>Array<Object>} list
 * @property {(draft:Object)=>Object} create
 * @property {(id:string, verdict:string)=>Object|null} review  Engineer confirms or rejects the cause
 */

const REQUIRED = {
  telemetry: [
    "meta",
    "frameCount",
    "frameLabel",
    "frameMinutes",
    "gapBeforeMinutes",
    "instrumentedPositions",
    "binding",
    "reading",
  ],
  position: ["meta", "at"],
  consist: ["meta", "cars"],
  maintenance: ["meta", "list", "create", "review"],
};

/** Fail fast if an adapter does not implement its contract. */
export function assertSources(sources) {
  for (const [name, keys] of Object.entries(REQUIRED)) {
    const source = sources[name];
    if (!source) throw new Error(`RT: source "${name}" is missing`);
    const missing = keys.filter((key) => !(key in source));
    if (missing.length) throw new Error(`RT: source "${name}" lacks ${missing.join(", ")}`);
  }
  return sources;
}
