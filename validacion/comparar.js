/* Compara el procesamiento de RMN Aula con el espectro que procesó TopSpin (pdata/1/1r).
   Uso: node validacion/comparar.js "<carpeta con los datos de Zenodo 17083860>" */
const fs = require("fs");
const path = require("path");
const R = require("../core.js");

const root = process.argv[2];

function find(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) find(p, out);
    else if (e.name === "fid") out.push(dir);
  }
  return out;
}

function load(dir) {
  const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
  const buf = fs.readFileSync(path.join(dir, "fid"));
  const acqus = read("acqus"), procs = read("pdata/1/procs");
  const fid = R.parseBruker(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), acqus, procs);
  const par = (n) => Number(procs.match(new RegExp("##\\$" + n + "=\\s*(.*)"))[1]);
  const raw = fs.readFileSync(path.join(dir, "pdata/1/1r"));
  const scale = 2 ** par("NC_proc");
  const si = par("SI");
  const y = Float64Array.from({ length: si }, (_, i) => raw.readInt32LE(i * 4) * scale);
  const ppm = Float64Array.from({ length: si }, (_, i) => par("OFFSET") - (i * par("SW_p")) / si / par("SF"));
  return { fid, lb: par("LB"), topspin: { ppm, y } };
}

/* Procesamiento automático de RMN Aula */
function ours(fid, lb) {
  const spec = R.processFid(fid, { lb });
  const p = R.autoPhaseFid(fid);
  const y = R.applyPhase(spec, p.ph0, p.ph1, p.pivot);
  const line = R.baseline(y, 3, 16);
  return { spec, p, y: y.map((v, i) => v - line[i]) };
}

function correlation(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i] / n; mb += b[i] / n; }
  let s = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; }
  return s / Math.sqrt(sa * sb);
}

/* Regiones con señal en el espectro de TopSpin: tramos sobre 1 % del máximo, unidos si están cerca. */
function signalRegions(ppm, y, count) {
  let max = 0;
  for (const v of y) if (v > max) max = v;
  const regions = [];
  for (let i = 0; i < y.length; i++) {
    if (y[i] < 0.01 * max) continue;
    const last = regions[regions.length - 1];
    if (last && last.hi - ppm[i] - (last.hi - last.lo) < 0.06) last.lo = ppm[i];
    else regions.push({ hi: ppm[i], lo: ppm[i] });
  }
  return regions
    .map((r) => ({ hi: r.hi + 0.03, lo: r.lo - 0.03 }))
    .map((r) => ({ ...r, area: R.integrate(ppm, y, r.lo, r.hi) }))
    .sort((a, b) => b.area - a.area)
    .slice(0, count)
    .sort((a, b) => b.hi - a.hi);
}

module.exports = { find, load, ours, correlation, signalRegions };

if (require.main === module) {
  if (!root) throw new Error("Falta la carpeta de datos.");
  console.log("experimento | correlación | desfase del pico mayor (ppm) | diferencia en proporciones de área (mediana, máx) %");
  for (const dir of find(root).sort()) {
    const { fid, lb, topspin } = load(dir);
    const o = ours(fid, lb);
    const top = (y) => y.reduce((b, v, i) => (v > y[b] ? i : b), 0);
    const shift = o.spec.ppm[top(o.y)] - topspin.ppm[top(topspin.y)];
    const regions = signalRegions(topspin.ppm, topspin.y, 6);
    const ref = regions.reduce((a, b) => (b.area > a.area ? b : a));
    const ratio = (s, y, r) => R.integrate(s, y, r.lo, r.hi) / R.integrate(s, y, ref.lo, ref.hi);
    const diffs = regions.filter((r) => r !== ref)
      .map((r) => Math.abs(ratio(o.spec.ppm, o.y, r) / ratio(topspin.ppm, topspin.y, r) - 1) * 100)
      .sort((a, b) => a - b);
    const same = o.y.length === topspin.y.length;
    console.log([
      path.relative(root, dir).replace(/\\/g, "/"),
      same ? correlation(o.y, topspin.y).toFixed(4) : "tamaños distintos",
      shift.toFixed(4),
      R.median(diffs).toFixed(1) + ", " + diffs[diffs.length - 1].toFixed(1),
    ].join(" | "));
  }
}
