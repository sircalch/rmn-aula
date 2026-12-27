const test = require("node:test");
const assert = require("node:assert");
const R = require("../core.js");

function processedExample() {
  const spec = R.processFid(R.exampleFid(), { lb: 0.3 });
  const p = R.autoPhase(spec);
  const y = R.applyPhase(spec, p.ph0, p.ph1, p.pivot);
  const base = R.baseline(y, 1);
  return { spec, p, y: y.map((v, i) => v - base[i]) };
}

test("la FFT pone un tono en su casilla", () => {
  const n = 64;
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    re[i] = Math.cos((2 * Math.PI * 5 * i) / n);
    im[i] = Math.sin((2 * Math.PI * 5 * i) / n);
  }
  R.fft(re, im);
  assert.ok(Math.abs(re[5] - n) < 1e-9);
  assert.ok(Math.abs(re[6]) < 1e-9);
});

test("los picos del ejemplo salen en su desplazamiento", () => {
  const { spec, y } = processedExample();
  const peaks = R.pickPeaks(spec.ppm, y, 15).map((p) => p.ppm);
  for (const expected of [7.26, 2.04, 1.26, 0.0]) {
    assert.ok(peaks.some((p) => Math.abs(p - expected) < 0.003), "falta " + expected + " en " + peaks);
  }
  const quartet = peaks.filter((p) => p > 4.0 && p < 4.25);
  assert.strictEqual(quartet.length, 4);
  assert.ok(Math.abs((quartet[0] - quartet[1]) * 400 - 7.1) < 0.3, "J del cuarteto");
});

test("la fase automática corrige el error de 55 grados", () => {
  const { p } = processedExample();
  assert.ok(Math.abs(p.ph0 + 55) < 4, "ph0 = " + p.ph0);
});

test("con una sola señal la fase de orden 1 no se va al tope", () => {
  const n = 4096;
  const fid = { re: new Float64Array(n), im: new Float64Array(n), swHz: 4000, sfMHz: 400, centerPpm: 4, groupDelay: 0 };
  for (let i = 0; i < n; i++) {
    const t = i / 4000, d = Math.exp(-t / 0.2);
    fid.re[i] = d * Math.cos(2 * Math.PI * 400 * t);
    fid.im[i] = d * Math.sin(2 * Math.PI * 400 * t);
  }
  const p = R.autoPhase(R.processFid(fid, { lb: 0.3 }));
  assert.ok(Math.abs(p.ph1) < 10, "ph1 = " + p.ph1);
});

test("la fase automática de un FID no depende del LB de la persona", () => {
  const fid = R.exampleFid();
  const p = R.autoPhaseFid(fid);
  for (const lb of [0, 0.3, 2]) {
    const spec = R.processFid(fid, { lb });
    const y = R.applyPhase(spec, p.ph0, p.ph1, p.pivot);
    assert.ok(y[R.strongestPoint(spec)] > 0);
  }
  assert.ok(Math.abs(p.ph0 + 55) < 4, "ph0 = " + p.ph0);
});

test("el ejemplo medido se abre y queda en fase", () => {
  const e = require("../ejemplo-real.js");
  const buffer = new Uint8Array(Buffer.from(e.fid, "base64")).buffer;
  const fid = R.parseBruker(buffer, e.acqus, e.procs);
  assert.equal(fid.nucleus, "1H");
  assert.ok(fid.referenced && !fid.missingDelay);
  const p = R.autoPhaseFid(fid);
  const spec = R.processFid(fid, { lb: 0.3 });
  const y = R.applyPhase(spec, p.ph0, p.ph1, p.pivot);
  for (const it of e.integrals) assert.ok(R.integrate(spec.ppm, y, it.lo, it.hi) > 0);
});

test("todo texto traducible tiene su versión en inglés", () => {
  const fs = require("node:fs"), path = require("node:path");
  const { EN } = require("../i18n.js");
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const used = [...read("app.js").matchAll(/\bT\("((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  for (const f of ["core.js", "multiverse.js"]) {
    // mensajes fijos (los que llevan números se quedan en español)
    used.push(...[...read(f).matchAll(/new Error\("([^"]*)"\)/g)].map((m) => m[1]).filter((t) => !t.includes("FFT")));
  }
  used.push(...Object.values(require("../multiverse.js").NAMES), ...Object.keys(require("../multiverse.js").PRESETS));
  assert.deepEqual(used.filter((t) => EN[t] === undefined), []);
});

test("encuentra los experimentos de una carpeta de Bruker", () => {
  const paths = [
    "muestra/10/fid", "muestra/10/acqus", "muestra/10/pdata/2/procs", "muestra/10/pdata/1/procs",
    "muestra/2/fid", "muestra/2/acqus",
    "muestra/11/ser", "muestra/11/acqus",
    "muestra/10/pulseprogram",
  ];
  const found = R.findExperiments(paths);
  assert.deepEqual(found.map((e) => e.dir), ["muestra/2", "muestra/10"]); // en orden numérico, sin el 2D
  assert.equal(found[0].procs, null);
  assert.equal(paths[found[1].procs], "muestra/10/pdata/1/procs");
  assert.equal(R.findExperiments(["fid", "acqus", "procs"])[0].procs, 2); // archivos sueltos
});

test("la variación amplia incluye todos los niveles de la normal", () => {
  const { PRESETS } = require("../multiverse.js");
  for (const key of Object.keys(PRESETS.normal)) {
    for (const v of PRESETS.normal[key]) assert.ok(PRESETS.amplia[key].includes(v), key + " " + v);
  }
});

test("las integrales guardan la proporción 2:3:3", () => {
  const { spec, y } = processedExample();
  const q = R.integrate(spec.ppm, y, 4.0, 4.25);
  const s = R.integrate(spec.ppm, y, 1.94, 2.14);
  const t = R.integrate(spec.ppm, y, 1.15, 1.37);
  assert.ok(Math.abs((s / q) * 2 - 3) < 0.15, "singulete " + (s / q) * 2);
  assert.ok(Math.abs((t / q) * 2 - 3) < 0.15, "triplete " + (t / q) * 2);
});

test("la línea base quita una pendiente sin tocar el pico", () => {
  const n = 2000;
  const y = Float64Array.from({ length: n }, (_, i) => 5 + i * 0.01 + 1000 / (1 + ((i - 1000) / 3) ** 2) + Math.sin(i * 7.3) * 0.2);
  const base = R.baseline(y, 1);
  assert.ok(Math.abs(base[100] - 6) < 1, "base " + base[100]);
  assert.ok(y[1000] - base[1000] > 990);
});

test("CSV con coma decimal y punto y coma", () => {
  const text = "ppm;int\n" + Array.from({ length: 10 }, (_, i) => `${i},5;${i * 2},25`).join("\n");
  const s = R.parseDelimited(text);
  assert.strictEqual(s.ppm[0], 9.5);
  assert.strictEqual(s.re[0], 18.25);
});

test("decodificación SQZ, DIF y DUP de JCAMP-DX", () => {
  // A0 = 10, K = diferencia +2, U = repetir 3 veces
  assert.deepStrictEqual(R.decodeAsdf("A0KU").values, [10, 12, 14, 16]);
  assert.deepStrictEqual(R.decodeAsdf("A0j").values, [10, 9]);
  assert.deepStrictEqual(R.decodeAsdf("+1+2-3").values, [1, 2, -3]);
});

test("JCAMP-DX en Hz pasa a ppm y salta el punto de control", () => {
  const text = [
    "##TITLE=prueba", "##JCAMP-DX=5.0", "##XUNITS=HZ", "##.OBSERVE FREQUENCY=100",
    "##FIRSTX=900", "##LASTX=0", "##NPOINTS=10", "##YFACTOR=2", "##XYDATA=(X++(Y..Y))",
    // cada línea nueva repite el último punto de la anterior como control
    "900A0KT", "700A4KT", "500A8KTK", "200B4B6B8", "##END=",
  ].join("\n");
  const s = R.parseJcamp(text);
  assert.strictEqual(s.re.length, 10);
  assert.strictEqual(s.ppm[0], 9);
  assert.strictEqual(s.re[0], 20);
});

test("Bruker: lee enteros, eje y núcleo", () => {
  const buf = new ArrayBuffer(16 * 4);
  const view = new DataView(buf);
  for (let i = 0; i < 16; i++) view.setInt32(i * 4, i, true);
  const acqus = "##$TD= 16\n##$SW_h= 4000\n##$SFO1= 400.0016\n##$BF1= 400\n##$O1= 1600\n##$BYTORDA= 0\n##$DTYPA= 0\n##$GRPDLY= -1\n##$NUC1= <1H>\n";
  const fid = R.parseBruker(buf, acqus);
  assert.strictEqual(fid.re.length, 8);
  assert.strictEqual(fid.im[1], 3);
  assert.strictEqual(fid.centerPpm, 4);
  assert.strictEqual(fid.nucleus, "1H");
  assert.strictEqual(fid.groupDelay, 0);
});

test("el retardo del filtro digital se compensa", () => {
  const n = 1024, delay = 20;
  const hz = (820 * 1000) / 4096; // justo sobre un punto del espectro
  const fid = { re: new Float64Array(n), im: new Float64Array(n), swHz: 1000, sfMHz: 100, centerPpm: 0, groupDelay: delay };
  for (let i = delay; i < n; i++) {
    const t = (i - delay) / 1000, d = Math.exp(-t / 0.1);
    fid.re[i] = d * Math.cos(2 * Math.PI * hz * t);
    fid.im[i] = d * Math.sin(2 * Math.PI * hz * t);
  }
  const spec = R.processFid(fid, { lb: 0 });
  const top = R.strongestPoint(spec);
  assert.ok(Math.abs(spec.ppm[top] - 2) < 0.02, "ppm " + spec.ppm[top]);
  assert.ok(spec.re[top] > 0 && Math.abs(spec.im[top]) < 0.1 * spec.re[top], "fase tras compensar");
});
