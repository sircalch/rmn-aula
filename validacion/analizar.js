/* Incertidumbre por procesamiento en los espectros reales, variación "normal".
   Las regiones se detectan solas: no hay asignación química.
   Uso: node validacion/analizar.js "<carpeta de datos>" [estrecha|normal|amplia] */
const path = require("path");
const R = require("../core.js");
const MV = require("../multiverse.js");
const C = require("./comparar.js");

const preset = process.argv[3] || "normal";
const rows = [];
console.log("exp | región (ppm) | RMN Aula | TopSpin | intervalo 95 % | proc. % | ruido % | TopSpin dentro | decisión principal");
for (const dir of C.find(process.argv[2]).sort()) {
  const { fid, lb, topspin } = C.load(dir);
  const p = R.autoPhaseFid(fid);
  const regions = C.signalRegions(topspin.ppm, topspin.y, 4);
  const ref = regions.indexOf(regions.reduce((a, b) => (b.area > a.area ? b : a)));
  const out = MV.runSync({ fid }, { lb, ph0: p.ph0, ph1: p.ph1, pivot: p.pivot, baseline: 3 }, regions, ref, 1, preset);
  const b = R.baseline(topspin.y, 3, 16);
  const ts = topspin.y.map((v, i) => v - b[i]);
  const area = (r) => R.integrate(topspin.ppm, ts, r.lo, r.hi);
  for (const r of out.results) {
    const reg = regions[r.index];
    const other = area(reg) / area(regions[ref]);
    const row = {
      proc: (100 * r.uProcessing) / Math.abs(r.value),
      noise: (100 * r.uNoise) / Math.abs(r.value),
      inside: other >= r.low && other <= r.high,
    };
    rows.push(row);
    console.log([path.basename(path.dirname(dir)), reg.hi.toFixed(2) + "-" + reg.lo.toFixed(2), r.value.toFixed(3), other.toFixed(3),
      r.low.toFixed(3) + " a " + r.high.toFixed(3), row.proc.toFixed(1), row.noise.toFixed(2), row.inside ? "sí" : "no",
      r.shares[0].name + " " + Math.round(100 * r.shares[0].share) + " %"].join(" | "));
  }
}
console.log("\nproporciones:", rows.length,
  "| mediana proc. %:", R.median(rows.map((r) => r.proc)).toFixed(1),
  "| mediana ruido %:", R.median(rows.map((r) => r.noise)).toFixed(2),
  "| mediana proc./ruido:", R.median(rows.map((r) => r.proc / r.noise)).toFixed(0),
  "| TopSpin dentro del 95 %:", rows.filter((r) => r.inside).length + "/" + rows.length);
