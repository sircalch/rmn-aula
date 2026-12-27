const test = require("node:test");
const assert = require("node:assert");
const R = require("../core.js");
const MV = require("../multiverse.js");

// cuarteto (referencia, 2 H), singulete (3 H) y triplete (3 H)
const INTERVALS = [{ hi: 4.25, lo: 4.0 }, { hi: 2.14, lo: 1.94 }, { hi: 1.37, lo: 1.15 }];
const BASE = { lb: 0.3, ph0: -55, ph1: 0, baseline: 1 };

function analyze(fidOpts, preset, extra) {
  const fid = R.exampleFid(fidOpts);
  if (extra) extra(fid);
  const pivot = R.strongestPoint(R.processFid(fid, { lb: BASE.lb }));
  return MV.runSync({ fid }, { ...BASE, pivot }, INTERVALS, 0, 2, preset);
}

test("prueba todas las combinaciones y el reparto de varianza suma 1", () => {
  const out = analyze({}, "normal");
  assert.strictEqual(out.count, 3 * 5 * 3 * 4 * 3);
  for (const r of out.results) {
    const sum = r.shares.reduce((a, s) => a + s.share, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6, "suma " + sum);
    assert.ok(r.low <= r.median && r.median <= r.high);
  }
});

test("con datos limpios la proporción verdadera 3 H queda cerca", () => {
  for (const r of analyze({}, "estrecha").results) assert.ok(Math.abs(r.median - 3) < 0.12, "mediana " + r.median);
});

test("la incertidumbre por ruido concuerda con repetir el experimento", () => {
  const values = [];
  let predicted = 0;
  for (let k = 0; k < 30; k++) {
    const fid = R.exampleFid({ seed: 1000 + 77 * k, noise: 20 });
    const spec = R.processFid(fid, { lb: 0.3 });
    const y = R.applyPhase(spec, -55, 0, 0);
    const line = R.baseline(y, 0, 4);
    const c = y.map((v, i) => v - line[i]);
    const a = R.integrate(spec.ppm, c, 4.25, 4.0), b = R.integrate(spec.ppm, c, 2.14, 1.94);
    values.push((b / a) * 2);
    const sa = MV.noiseArea(spec.ppm, c, 0.25), sb = MV.noiseArea(spec.ppm, c, 0.2);
    predicted += (b / a) * 2 * Math.hypot(sa / a, sb / b);
  }
  const mean = values.reduce((a, b) => a + b) / values.length;
  const real = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (values.length - 1));
  const ratio = predicted / values.length / real;
  console.log("ruido predicho / observado =", ratio.toFixed(2));
  assert.ok(ratio > 0.6 && ratio < 1.6, "razón " + ratio);
});

test("sin fase compleja ni FID solo varía lo que se puede", () => {
  const fid = R.exampleFid();
  const spec = R.processFid(fid, { lb: 0.3 });
  const y = R.applyPhase(spec, -55, 0, 0);
  const out = MV.runSync({ spec: { ppm: spec.ppm, re: y, im: null } }, { ...BASE, pivot: 0 }, INTERVALS, 0, 2, "normal");
  assert.strictEqual(out.count, 4 * 3);
  assert.deepStrictEqual(out.results[0].shares.map((s) => s.key).sort(), ["baseline", "mix", "width"]);
});

test("el reparto identifica la interacción entre dos decisiones", () => {
  const out = analyze({}, "normal");
  assert.ok(out.results[0].shares.some((s) => s.key.includes("*")), "sin pares");
});

test("exige dos integrales", () => {
  assert.throws(() => MV.runSync({ fid: R.exampleFid() }, BASE, [INTERVALS[0]], 0, 1), /al menos dos/);
});
