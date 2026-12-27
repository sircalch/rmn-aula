/* RMN Aula - incertidumbre por decisiones de procesamiento.
   Reprocesa el mismo dato con todas las combinaciones de decisiones razonables
   (diseño factorial completo) y reparte la varianza entre ellas. */
(function (root) {
  "use strict";
  const R = typeof require === "function" ? require("./core.js") : root.RMN;

  /* Variaciones que se prueban alrededor de lo que hizo el usuario.
     Son supuestos declarados, no mediciones de analistas reales. */
  const PRESETS = {
    estrecha: { lb: [-0.2, 0, 0.3], ph0: [-1, 0, 1], ph1: [0], baseline: [1, 3], width: [0.9, 1, 1.1] },
    normal: { lb: [-0.3, 0, 0.7], ph0: [-3, -1.5, 0, 1.5, 3], ph1: [-5, 0, 5], baseline: [0, 1, 3, 5], width: [0.75, 1, 1.3] },
    // incluye todos los niveles de "normal"
    amplia: { lb: [-0.3, 0, 0.7, 1, 2], ph0: [-6, -3, -1.5, 0, 1.5, 3, 6], ph1: [-10, -5, 0, 5, 10], baseline: ["sin", 0, 1, 3, 5], width: [0.5, 0.75, 1, 1.3, 1.6] },
  };

  const NAMES = { lb: "Ensanchamiento", ph0: "Fase de orden 0", ph1: "Fase de orden 1", baseline: "Línea base", width: "Límites de integración" };

  const strideFor = (n) => Math.max(1, Math.floor(n / 4096));

  function scaled(it, factor) {
    const c = (it.hi + it.lo) / 2, h = ((it.hi - it.lo) / 2) * factor;
    return { hi: c + h, lo: c - h };
  }

  function quantile(sorted, q) {
    const i = (sorted.length - 1) * q, a = Math.floor(i), b = Math.ceil(i);
    return sorted[a] + (sorted[b] - sorted[a]) * (i - a);
  }

  /* Desviación del área debida al ruido: integra ventanas del mismo ancho donde no hay señal.
     Así se respeta la correlación entre puntos que dejan el relleno con ceros y el LB. */
  function noiseArea(ppm, y, width) {
    const noise = R.noiseLevel(y) || 1e-12;
    const dppm = Math.abs(ppm[0] - ppm[ppm.length - 1]) / (ppm.length - 1);
    const len = Math.max(2, Math.round(width / dppm));
    const areas = [];
    for (let start = 0; start + len < y.length; start += len) {
      let quiet = true, sum = 0, ends = 0;
      for (let i = start; i < start + len; i++) {
        if (Math.abs(y[i]) > 6 * noise) { quiet = false; break; }
        sum += y[i];
      }
      if (quiet) areas.push(sum * dppm);
    }
    if (areas.length < 8) return noise * dppm * Math.sqrt(len);
    // Diferencias entre ventanas vecinas: no las infla una línea base residual
    const d = [];
    for (let i = 1; i < areas.length; i++) d.push(Math.abs(areas[i] - areas[i - 1]));
    return (1.4826 * R.median(d)) / Math.SQRT2;
  }

  /* input: { fid } o { spec }. base: { lb, ph0, ph1, pivot, baseline: "sin" o grado }.
     integrals: [{hi, lo}]; ref: índice de la integral de referencia; refValue: sus núcleos.
     Es un generador: entrega el avance (0 a 1) y devuelve el resultado. */
  function* run(input, base, integrals, ref, refValue, preset) {
    if (integrals.length < 2) throw new Error("Hacen falta al menos dos integrales: una de referencia y otra para comparar.");
    const p = PRESETS[preset || "normal"];
    const complex = !!(input.fid || input.spec.im);
    const unique = (a) => Array.from(new Set(a));
    const levels = {
      lb: input.fid ? unique(p.lb.map((d) => +Math.max(0, base.lb + d).toFixed(2))) : [null],
      ph0: complex ? p.ph0.map((d) => base.ph0 + d) : [null],
      ph1: complex ? p.ph1.map((d) => base.ph1 + d) : [null],
      baseline: p.baseline,
      width: p.width,
    };
    const others = integrals.map((_, i) => i).filter((i) => i !== ref);
    const total = Object.values(levels).reduce((n, a) => n * a.length, 1);
    const runs = [];
    let done = 0;

    for (const lb of levels.lb) {
      const spec = input.fid ? R.processFid(input.fid, { lb }) : input.spec;
      const stride = strideFor(spec.re.length);
      for (const ph0 of levels.ph0) {
        for (const ph1 of levels.ph1) {
          const phased = complex ? R.applyPhase(spec, ph0, ph1, base.pivot) : spec.re;
          for (const bl of levels.baseline) {
            let y = phased;
            if (bl !== "sin") {
              const line = R.baseline(phased, bl, stride);
              y = phased.map((v, i) => v - line[i]);
            }
            for (const width of levels.width) {
              const areas = integrals.map((it) => {
                const s = scaled(it, width);
                return R.integrate(spec.ppm, y, s.hi, s.lo);
              });
              runs.push({ lb, ph0, ph1, baseline: bl, width, values: others.map((i) => (areas[i] / areas[ref]) * refValue) });
              done++;
            }
            yield done / total;
          }
        }
      }
    }

    // Ruido, con el procesamiento del usuario
    const spec = input.fid ? R.processFid(input.fid, { lb: base.lb }) : input.spec;
    let y = complex ? R.applyPhase(spec, base.ph0, base.ph1, base.pivot) : spec.re;
    const line = R.baseline(y, base.baseline === "sin" ? 0 : base.baseline, strideFor(y.length));
    const corrected = y.map((v, i) => v - line[i]);
    if (base.baseline !== "sin") y = corrected;
    const area = integrals.map((it) => R.integrate(spec.ppm, y, it.hi, it.lo));
    const sigma = integrals.map((it) => noiseArea(spec.ppm, corrected, it.hi - it.lo));

    const results = others.map((i, k) => {
      const values = runs.map((r) => r.values[k]);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const total = values.reduce((a, v) => a + (v - mean) ** 2, 0);
      const sorted = values.slice().sort((a, b) => a - b);
      const value = (area[i] / area[ref]) * refValue;
      // Suma de cuadrados de los grupos que comparten nivel en las decisiones dadas
      const between = (keys) => {
        const groups = new Map();
        for (const r of runs) {
          const id = keys.map((key) => r[key]).join("|");
          const g = groups.get(id) || [0, 0];
          g[0] += r.values[k];
          g[1]++;
          groups.set(id, g);
        }
        let ss = 0;
        for (const [sum, n] of groups.values()) ss += n * (sum / n - mean) ** 2;
        return ss;
      };
      const varied = Object.keys(levels).filter((key) => levels[key].length > 1);
      const main = {};
      for (const key of varied) main[key] = between([key]);
      const parts = varied.map((key) => ({ key, name: NAMES[key], ss: main[key] }));
      const pairs = [];
      for (let a = 0; a < varied.length; a++) {
        for (let b = a + 1; b < varied.length; b++) {
          const x = varied[a], y = varied[b];
          pairs.push({ key: x + "*" + y, name: NAMES[x] + " × " + NAMES[y].toLowerCase(), ss: between([x, y]) - main[x] - main[y] });
        }
      }
      pairs.sort((a, b) => b.ss - a.ss);
      const shown = pairs.filter((q) => total && q.ss / total >= 0.05).slice(0, 3);
      const listed = parts.concat(shown).sort((a, b) => b.ss - a.ss);
      const explained = listed.reduce((a, q) => a + q.ss, 0);
      const shares = listed.map((q) => ({ key: q.key, name: q.name, share: total ? Math.max(0, q.ss) / total : 0 }));
      shares.push({ key: "mix", name: "Otras combinaciones", share: total ? Math.max(0, 1 - explained / total) : 0 });
      return {
        index: i,
        value,
        median: quantile(sorted, 0.5),
        low: quantile(sorted, 0.025),
        high: quantile(sorted, 0.975),
        uProcessing: Math.sqrt(total / values.length),
        uNoise: Math.abs(value) * Math.hypot(sigma[i] / area[i], sigma[ref] / area[ref]),
        shares,
        values,
      };
    });
    return { results, runs, levels, others, count: runs.length, preset: preset || "normal" };
  }

  function runSync(...args) {
    const it = run(...args);
    let step = it.next();
    while (!step.done) step = it.next();
    return step.value;
  }

  const api = { PRESETS, NAMES, run, runSync, noiseArea };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MV = api;
})(this);
