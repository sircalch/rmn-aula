/* RMN Aula - procesamiento de RMN 1D. Sin dependencias; sirve en navegador y en Node. */
(function (root) {
  "use strict";

  /* ---------- FFT y preparación ---------- */

  function fft(re, im) {
    const n = re.length;
    if (n & (n - 1)) throw new Error("La FFT necesita una longitud potencia de 2.");
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
        for (let a = k; a < n; a += len) {
          const b = a + len / 2;
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  }

  /* FID -> espectro complejo. Índice 0 = ppm más alto. */
  function processFid(fid, opts) {
    const lb = opts && opts.lb !== undefined ? opts.lb : 0.3;
    const n = fid.re.length;
    let size = 1;
    while (size < n) size <<= 1;
    size <<= 1; // un nivel de relleno con ceros
    const re = new Float64Array(size), im = new Float64Array(size);

    // Corrección DC con el último cuarto de la señal
    let dr = 0, di = 0;
    const tail = Math.max(1, Math.floor(n / 4));
    for (let i = n - tail; i < n; i++) { dr += fid.re[i]; di += fid.im[i]; }
    dr /= tail; di /= tail;

    const delay = fid.groupDelay || 0;
    for (let i = 0; i < n; i++) {
      const t = Math.max(0, i - delay) / fid.swHz;
      const w = Math.exp(-Math.PI * lb * t);
      re[i] = (fid.re[i] - dr) * w;
      im[i] = (fid.im[i] - di) * w;
    }
    if (!delay) { re[0] *= 0.5; im[0] *= 0.5; }
    fft(re, im);

    // Retardo del filtro digital (Bruker): rampa de fase sobre la frecuencia con signo
    if (delay) {
      for (let k = 0; k < size; k++) {
        const f = k < size / 2 ? k : k - size;
        const a = (2 * Math.PI * f * delay) / size;
        const c = Math.cos(a), s = Math.sin(a);
        const r = re[k], q = im[k];
        re[k] = r * c - q * s;
        im[k] = r * s + q * c;
      }
    }

    // fftshift + inversión: de ppm alto a ppm bajo
    const outRe = new Float64Array(size), outIm = new Float64Array(size);
    const ppm = new Float64Array(size);
    for (let i = 0; i < size; i++) {
      const f = size / 2 - 1 - i; // frecuencia con signo, descendente
      const k = (f + size) % size;
      outRe[i] = re[k];
      outIm[i] = im[k];
      ppm[i] = fid.centerPpm + (f * fid.swHz) / size / fid.sfMHz;
    }
    return { ppm, re: outRe, im: outIm };
  }

  /* ---------- Fase ---------- */

  function applyPhase(spec, ph0, ph1, pivot) {
    const n = spec.re.length;
    const out = new Float64Array(n);
    const p = pivot || 0;
    for (let i = 0; i < n; i++) {
      const a = ((ph0 + (ph1 * (i - p)) / n) * Math.PI) / 180;
      out[i] = spec.re[i] * Math.cos(a) - spec.im[i] * Math.sin(a);
    }
    return out;
  }

  function strongestPoint(spec) {
    let best = 0, idx = 0;
    for (let i = 0; i < spec.re.length; i++) {
      const m = spec.re[i] * spec.re[i] + spec.im[i] * spec.im[i];
      if (m > best) { best = m; idx = i; }
    }
    return idx;
  }

  /* Fase automática por mínima entropía (idea de ACME, Chen y cols., 2002): la derivada de un
     espectro bien faseado está concentrada, y además se castiga lo negativo. Solo mira ventanas
     alrededor de las señales. ph1 se limita a ±60° porque el retardo del filtro ya se compensa. */
  function autoPhase(spec) {
    const n = spec.re.length;
    const pivot = strongestPoint(spec);
    const mag = new Float64Array(n);
    for (let i = 0; i < n; i++) mag[i] = Math.hypot(spec.re[i], spec.im[i]);
    const top = mag[pivot];
    const limit = Math.max(8 * median(mag), 0.01 * top);
    const pad = Math.max(4, Math.round(n / 328));
    const mask = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (mag[i] <= limit) continue;
      for (let k = Math.max(0, i - pad); k <= Math.min(n - 1, i + pad); k++) mask[k] = 1;
    }
    const idx = [];
    for (let i = 1; i < n; i++) if (mask[i]) idx.push(i);
    if (!idx.length) return { ph0: 0, ph1: 0, pivot };
    let total = 0;
    for (const i of idx) total += mag[i] * mag[i];
    const d = new Float64Array(idx.length);

    function cost(ph0, ph1) {
      if (Math.abs(ph1) > 60) return Infinity;
      let neg = 0, sum = 0, prev = 0, last = -9;
      const value = (i) => {
        const a = ((ph0 + (ph1 * (i - pivot)) / n) * Math.PI) / 180;
        return spec.re[i] * Math.cos(a) - spec.im[i] * Math.sin(a);
      };
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k];
        const v = value(i);
        d[k] = Math.abs(v - (i === last + 1 ? prev : value(i - 1)));
        sum += d[k];
        if (v < 0) neg += v * v;
        prev = v;
        last = i;
      }
      let entropy = 0;
      for (const x of d) if (x > 0) entropy -= (x / sum) * Math.log(x / sum);
      // ante empate (p. ej. una sola señal), la menor corrección de orden 1
      return entropy + (1000 * neg) / total + 1e-5 * Math.abs(ph1);
    }

    let best = { ph0: 0, ph1: 0, c: cost(0, 0) };
    for (let ph1 = -60; ph1 <= 60; ph1 += 15) {
      for (let ph0 = -180; ph0 < 180; ph0 += 8) {
        const c = cost(ph0, ph1);
        if (c < best.c) best = { ph0, ph1, c };
      }
    }
    for (let step = 8; step > 0.1; step /= 2) {
      let moved = true;
      while (moved) {
        moved = false;
        for (const [a, b] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
          const c = cost(best.ph0 + a, best.ph1 + b);
          if (c < best.c) { best = { ph0: best.ph0 + a, ph1: best.ph1 + b, c }; moved = true; }
        }
      }
    }
    return { ph0: ((best.ph0 + 540) % 360) - 180, ph1: best.ph1, pivot };
  }

  /* Fase automática de un FID. Se calcula siempre con el mismo ensanchamiento interno para que
     el resultado no cambie con el LB que elija la persona (los errores de fase no dependen de él).
     El punto de giro sirve para cualquier LB porque el espectro tiene el mismo tamaño. */
  function autoPhaseFid(fid) {
    return autoPhase(processFid(fid, { lb: 1 }));
  }

  /* ---------- Estadística, línea base, picos, integrales ---------- */

  function median(values) {
    const a = Float64Array.from(values).sort();
    const n = a.length;
    if (!n) return 0;
    return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
  }

  /* Ruido estimado con diferencias entre puntos separados (no le afecta la línea base).
     No se usan vecinos inmediatos: el relleno con ceros y el LB los dejan correlacionados. */
  function noiseLevel(y) {
    const lag = Math.max(1, Math.min(16, Math.floor(y.length / 64)));
    const d = new Float64Array(y.length - lag);
    for (let i = lag; i < y.length; i++) d[i - lag] = Math.abs(y[i] - y[i - lag]);
    return (1.4826 * median(d)) / Math.SQRT2;
  }

  function solve(A, b) {
    const n = b.length;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      [b[c], b[p]] = [b[p], b[c]];
      for (let r = c + 1; r < n; r++) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) {
      let s = b[r];
      for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
      x[r] = s / A[r][r];
    }
    return x;
  }

  /* Polinomio ajustado solo a los puntos que no son señal. Devuelve la línea base.
     Con stride > 1 ajusta con un punto de cada tantos (más rápido en espectros largos). */
  function baseline(y, order, stride) {
    const n = y.length;
    const m = (order === undefined ? 3 : order) + 1;
    const use = new Uint8Array(n).fill(1);
    const base = new Float64Array(n);
    const jump = stride || 1;
    const noise = noiseLevel(y) || 1e-12;
    for (let iter = 0; iter < 30; iter++) {
      const A = Array.from({ length: m }, () => new Array(m).fill(0));
      const b = new Array(m).fill(0);
      for (let i = 0; i < n; i += jump) {
        if (!use[i]) continue;
        const x = (2 * i) / (n - 1) - 1;
        const p = [1];
        for (let k = 1; k < m; k++) p.push(p[k - 1] * x);
        for (let r = 0; r < m; r++) {
          b[r] += p[r] * y[i];
          for (let c = 0; c < m; c++) A[r][c] += p[r] * p[c];
        }
      }
      const coef = solve(A, b);
      let changed = 0, kept = 0;
      for (let i = 0; i < n; i++) {
        const x = (2 * i) / (n - 1) - 1;
        let v = 0;
        for (let k = m - 1; k >= 0; k--) v = v * x + coef[k];
        base[i] = v;
        const keep = Math.abs(y[i] - v) < 3 * noise || (iter < 5 && y[i] < v) ? 1 : 0;
        if (keep !== use[i]) changed++;
        use[i] = keep;
        if (i % jump === 0) kept += keep;
      }
      if (!changed || kept < m * 4) break;
    }
    return base;
  }

  /* Máximos locales sobre el umbral (en múltiplos del ruido). */
  function pickPeaks(ppm, y, threshold, minSepPpm) {
    const noise = noiseLevel(y);
    let max = 0;
    for (const v of y) if (v > max) max = v;
    const limit = Math.max(noise * (threshold || 12), max * 0.005);
    const sep = minSepPpm === undefined ? 0.004 : minSepPpm;
    const found = [];
    for (let i = 1; i < y.length - 1; i++) {
      if (y[i] > limit && y[i] > y[i - 1] && y[i] >= y[i + 1]) found.push(i);
    }
    found.sort((a, b) => y[b] - y[a]);
    const kept = [];
    for (const i of found) {
      if (kept.every((k) => Math.abs(ppm[k] - ppm[i]) >= sep)) kept.push(i);
    }
    return kept.map((i) => refinePeak(ppm, y, i)).sort((a, b) => b.ppm - a.ppm);
  }

  /* Ajuste parabólico con los vecinos para afinar la posición. */
  function refinePeak(ppm, y, i) {
    const l = y[i - 1], c = y[i], r = y[i + 1];
    const den = l - 2 * c + r;
    let d = den ? (0.5 * (l - r)) / den : 0;
    if (!(Math.abs(d) <= 1)) d = 0;
    const step = d >= 0 ? ppm[i + 1] - ppm[i] : ppm[i] - ppm[i - 1];
    return { ppm: ppm[i] + d * step, intensity: c };
  }

  function integrate(ppm, y, from, to) {
    const lo = Math.min(from, to), hi = Math.max(from, to);
    let sum = 0;
    for (let i = 1; i < y.length; i++) {
      const mid = (ppm[i] + ppm[i - 1]) / 2;
      if (mid >= lo && mid <= hi) sum += ((y[i] + y[i - 1]) / 2) * Math.abs(ppm[i - 1] - ppm[i]);
    }
    return sum;
  }

  /* ---------- Lectura de archivos ---------- */

  function parseDelimited(text) {
    const rows = [];
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (!t) continue;
      let parts;
      if (t.includes("\t")) parts = t.split("\t");
      else if (t.includes(";")) parts = t.split(";");
      else if (/^-?\d+,\d+\s+-?\d/.test(t)) parts = t.split(/\s+/);
      else parts = t.split(/[,\s]+/);
      const x = Number(parts[0].trim().replace(",", "."));
      const y = Number((parts[1] || "").trim().replace(",", "."));
      if (parts.length >= 2 && parts[0].trim() && parts[1].trim() && isFinite(x) && isFinite(y)) rows.push([x, y]);
    }
    if (rows.length < 8) throw new Error("No encontré dos columnas numéricas (ppm e intensidad).");
    return toSpectrum(rows);
  }

  function toSpectrum(rows) {
    rows.sort((a, b) => b[0] - a[0]);
    return { ppm: Float64Array.from(rows, (r) => r[0]), re: Float64Array.from(rows, (r) => r[1]), im: null };
  }

  const SQZ = "@ABCDEFGHI", SQZN = "abcdefghi", DIF = "%JKLMNOPQR", DIFN = "jklmnopqr", DUP = "STUVWXYZs";

  /* Decodifica una línea de datos JCAMP-DX (AFFN, PAC, SQZ, DIF, DUP). */
  function decodeAsdf(line) {
    const tokens = line.match(/[@A-Ia-i%J-Rj-rS-Zs][0-9.]*|[+-]?[0-9.]+/g) || [];
    const values = [];
    let lastDiff = null, endsInDif = false;
    for (const tok of tokens) {
      const ch = tok[0];
      let k;
      if ((k = DUP.indexOf(ch)) >= 0) {
        const count = Number(String(k + 1) + tok.slice(1));
        for (let i = 1; i < count; i++) {
          const prev = values[values.length - 1];
          values.push(lastDiff === null ? prev : prev + lastDiff);
        }
        continue;
      }
      let kind = "abs", num;
      if ((k = SQZ.indexOf(ch)) >= 0) num = Number(k + tok.slice(1));
      else if ((k = SQZN.indexOf(ch)) >= 0) num = -Number(k + 1 + tok.slice(1));
      else if ((k = DIF.indexOf(ch)) >= 0) { num = Number(k + tok.slice(1)); kind = "dif"; }
      else if ((k = DIFN.indexOf(ch)) >= 0) { num = -Number(k + 1 + tok.slice(1)); kind = "dif"; }
      else num = Number(tok);
      if (kind === "dif") {
        values.push(values[values.length - 1] + num);
        lastDiff = num;
        endsInDif = true;
      } else {
        values.push(num);
        lastDiff = null;
        endsInDif = false;
      }
    }
    return { values, endsInDif };
  }

  function parseJcamp(text) {
    const meta = {};
    const data = [];
    let mode = null;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.split("$$")[0].trim();
      if (!line) continue;
      if (line.startsWith("##")) {
        const eq = line.indexOf("=");
        const key = line.slice(2, eq).trim().toUpperCase().replace(/[\s\-_/]/g, "");
        const value = line.slice(eq + 1).trim();
        if (key === "NTUPLES") throw new Error("Este JCAMP-DX guarda el FID (NTUPLES). Por ahora solo abro espectros ya transformados.");
        if (key === "END" && data.length) break;
        if (key === "XYDATA" || key === "XYPOINTS") { mode = key; continue; }
        mode = null;
        meta[key] = value;
      } else if (mode) {
        data.push(line);
      }
    }
    if (!data.length) throw new Error("El archivo JCAMP-DX no tiene datos XYDATA ni XYPOINTS.");

    const xf = Number(meta.XFACTOR || 1), yf = Number(meta.YFACTOR || 1);
    let rows = [];
    if ("FIRSTX" in meta && "LASTX" in meta) {
      const ys = [];
      let checkNext = false;
      for (const line of data) {
        const m = line.match(/^\s*[+-]?[0-9.]+(?:[Ee][+-]?\d+)?/);
        if (!m) continue;
        const { values, endsInDif } = decodeAsdf(line.slice(m[0].length));
        // En formato DIF el primer valor de cada línea repite el último de la anterior
        if (checkNext) values.shift();
        for (const v of values) ys.push(v * yf);
        checkNext = endsInDif;
      }
      const first = Number(meta.FIRSTX), last = Number(meta.LASTX);
      const expected = Number(meta.NPOINTS || ys.length);
      if (ys.length !== expected) throw new Error("JCAMP-DX incompleto: esperaba " + expected + " puntos y leí " + ys.length + ".");
      rows = ys.map((y, i) => [first + ((last - first) * i) / (ys.length - 1), y]);
    } else {
      const nums = data.join(" ").split(/[;,\s]+/).filter(Boolean).map(Number);
      for (let i = 0; i + 1 < nums.length; i += 2) rows.push([nums[i] * xf, nums[i + 1] * yf]);
    }

    if (/HZ/i.test(meta.XUNITS || "")) {
      const sf = Number(meta[".OBSERVEFREQUENCY"]);
      if (!sf) throw new Error("El eje está en Hz y falta ##.OBSERVE FREQUENCY para pasarlo a ppm.");
      let shift = 0;
      if (meta.$OFFSET !== undefined) shift = Number(meta.$OFFSET) - Math.max(rows[0][0], rows[rows.length - 1][0]) / sf;
      rows = rows.map(([x, y]) => [x / sf + shift, y]);
    }
    return toSpectrum(rows);
  }

  function brukerParam(text, name) {
    const m = text.match(new RegExp("##\\$" + name + "=\\s*(.*)"));
    return m ? m[1].trim().replace(/^<|>$/g, "") : undefined;
  }

  /* Lee un experimento 1D de Bruker: fid y acqus. Con pdata/1/procs usa además la referencia
     de ppm del equipo (SF); sin ella el eje puede quedar corrido. */
  function parseBruker(buffer, acqus, procs) {
    const num = (name) => Number(brukerParam(acqus, name));
    const td = num("TD"), swHz = num("SW_h"), sfo1 = num("SFO1"), o1 = num("O1");
    const bf1 = num("BF1") || sfo1;
    if (!td || !swHz || !bf1) throw new Error("El archivo acqus no trae TD, SW_h o BF1.");
    const little = num("BYTORDA") === 0;
    const isFloat = num("DTYPA") === 2;
    const bytes = isFloat ? 8 : 4;
    const view = new DataView(buffer);
    const n = Math.floor(Math.min(td, buffer.byteLength / bytes) / 2);
    const read = (i) => (isFloat ? view.getFloat64(i * 8, little) : view.getInt32(i * 4, little));
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) { re[i] = read(2 * i); im[i] = read(2 * i + 1); }
    const delay = num("GRPDLY");
    const sf = procs ? Number(brukerParam(procs, "SF")) : 0;
    const referenced = sf > 0 && sfo1 > 0;
    return {
      re, im, swHz, referenced,
      sfMHz: referenced ? sf : bf1,
      centerPpm: referenced ? ((sfo1 - sf) / sf) * 1e6 : o1 / bf1,
      groupDelay: delay > 0 ? delay : 0,
      nucleus: brukerParam(acqus, "NUC1") || "",
      missingDelay: !(delay > 0) && num("DSPFVS") >= 10,
    };
  }

  /* Busca los experimentos 1D de Bruker en una lista de rutas (una carpeta abierta o arrastrada).
     Cada experimento es la carpeta que contiene fid y acqus; procs está en pdata/<n>/procs
     (se prefiere el n más bajo) o suelto junto al fid. Devuelve índices de la lista. */
  function findExperiments(paths) {
    const files = paths.map((p, i) => {
      const parts = p.replace(/\\/g, "/").split("/");
      const name = parts.pop().toLowerCase();
      return { i, name, dir: parts.join("/") };
    });
    const order = (a, b) => a.localeCompare(b, "en", { numeric: true });
    return files.filter((f) => f.name === "fid")
      .map((fid) => {
        const same = (name) => files.find((f) => f.dir === fid.dir && f.name === name);
        const acqus = same("acqus");
        if (!acqus) return null;
        const prefix = (fid.dir ? fid.dir + "/" : "") + "pdata/";
        const nested = files
          .filter((f) => f.name === "procs" && f.dir.startsWith(prefix) && /^\d+$/.test(f.dir.slice(prefix.length)))
          .sort((a, b) => order(a.dir, b.dir))[0];
        const procs = nested || same("procs");
        return { dir: fid.dir, fid: fid.i, acqus: acqus.i, procs: procs ? procs.i : null };
      })
      .filter(Boolean)
      .sort((a, b) => order(a.dir, b.dir));
  }

  /* ---------- Ejemplo simulado ---------- */

  /* FID sintético parecido al acetato de etilo a 400 MHz. No es una medición. */
  function exampleFid(opts) {
    const o = opts || {};
    const noise = o.noise === undefined ? 2 : o.noise;
    const sfMHz = 400, swHz = 4000, centerPpm = 4, n = 16384, J = 7.1;
    const lines = [];
    const multiplet = (ppm, protons, weights) => {
      const total = weights.reduce((a, b) => a + b, 0);
      weights.forEach((w, k) => {
        const hz = (ppm - centerPpm) * sfMHz + (k - (weights.length - 1) / 2) * J;
        lines.push({ hz, amp: (protons * w) / total });
      });
    };
    multiplet(7.26, 0.15, [1]);
    multiplet(4.12, 2, [1, 3, 3, 1]);
    multiplet(2.04, 3, [1]);
    multiplet(1.26, 3, [1, 2, 1]);
    multiplet(0.0, 0.3, [1]);

    let seed = o.seed || 12345;
    const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const gauss = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());

    const re = new Float64Array(n), im = new Float64Array(n);
    const phase = (55 * Math.PI) / 180; // error de fase a propósito, para practicar
    for (let i = 0; i < n; i++) {
      const t = i / swHz;
      const decay = Math.exp(-t / 0.6);
      for (const l of lines) {
        const a = 2 * Math.PI * l.hz * t + phase;
        re[i] += 1000 * l.amp * decay * Math.cos(a);
        im[i] += 1000 * l.amp * decay * Math.sin(a);
      }
      re[i] += noise * gauss();
      im[i] += noise * gauss();
    }
    return { re, im, swHz, sfMHz, centerPpm, groupDelay: 0, nucleus: "1H" };
  }

  const api = {
    fft, processFid, applyPhase, autoPhase, autoPhaseFid, strongestPoint, median, noiseLevel, baseline,
    pickPeaks, integrate, parseDelimited, parseJcamp, decodeAsdf, parseBruker, findExperiments, exampleFid,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RMN = api;
})(this);
