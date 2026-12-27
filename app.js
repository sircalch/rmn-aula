/* RMN Aula - interfaz */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const { T, lang } = I18N;
  const canvas = $("plot"), ctx = canvas.getContext("2d");
  const M = { left: 24, right: 24, top: 96, bottom: 62 };
  const SANS = "'Segoe UI', system-ui, sans-serif";

  const state = {
    name: "", fid: null, spec: null, y: null, pivot: 0,
    view: null, gain: 1, tool: "zoom", drag: null,
    integrals: [], unit: null, ref: null, refValue: 1, peaks: [], job: 0, analysis: null,
  };

  function status(text, isError) {
    $("status").textContent = text;
    $("status").className = isError ? "error" : "";
  }

  /* ---------- Datos del espectro ---------- */

  function showInfo() {
    const s = state.spec, fid = state.fid;
    if (!s) return;
    const n = s.ppm.length;
    const parts = [state.name];
    if (fid && fid.nucleus && !state.name.endsWith(fid.nucleus)) parts.push(fid.nucleus);
    if (fid) parts.push(fid.sfMHz.toFixed(2) + " MHz", T("ancho {0} ppm", (fid.swHz / fid.sfMHz).toFixed(2)));
    else parts.push(T("{0} a {1} ppm", s.ppm[0].toFixed(2), s.ppm[n - 1].toFixed(2)));
    parts.push(T("{0} puntos", n.toLocaleString(lang === "en" ? "en-US" : "es-MX")));
    $("info").textContent = parts.join("  ·  ");
  }

  /* ---------- Carga ---------- */

  function setData(name, fid, spec) {
    if (/^(measured|simulated|ejemplo)-/.test(name)) $("experiment").hidden = true;
    Object.assign(state, { name, fid, integrals: [], unit: null, ref: null, refValue: 1, gain: 1, view: null });
    $("fid-controls").hidden = !fid;
    $("baseline").checked = false;
    $("show-peaks").checked = false;
    if (fid) transform(true);
    else {
      state.spec = spec;
      $("phase-controls").hidden = true;
      update();
    }
    showInfo();
  }

  function transform(rephase) {
    state.spec = RMN.processFid(state.fid, { lb: Number($("lb").value) });
    $("phase-controls").hidden = false;
    if (rephase) {
      state.pivot = RMN.strongestPoint(state.spec);
      setPhase(0, 0);
    }
    update();
  }

  function setPhase(ph0, ph1) {
    $("ph0").value = ph0;
    $("ph1").value = ph1;
  }

  /* Un espectro recién abierto de tu archivo llega ya con la fase ajustada. */
  function phaseNow() {
    const p = state.fid ? RMN.autoPhaseFid(state.fid) : RMN.autoPhase(state.spec);
    state.pivot = p.pivot;
    setPhase(p.ph0, p.ph1);
    update();
  }

  async function openBruker(files, found, label) {
    const procs = found.procs === null ? "" : await files[found.procs].text();
    const fid = RMN.parseBruker(await files[found.fid].arrayBuffer(), await files[found.acqus].text(), procs);
    setData(label || "bruker-" + (fid.nucleus || "1d"), fid, null);
    phaseNow();
    status(fid.missingDelay
      ? T("Aviso: acqus no trae GRPDLY; la fase puede quedar mal en este equipo.")
      : T("FID de Bruker abierto, con fase automática. Revísala a ojo.") + (fid.referenced ? "" : " " + T("Falta procs y el eje de ppm puede quedar corrido: abre la carpeta del experimento.")), fid.missingDelay);
  }

  /* files: File[]; paths: la ruta de cada uno dentro de lo que se abrió. */
  async function openFiles(files, paths) {
    const list = Array.from(files);
    if (!list.length) return;
    const where = paths || list.map((f) => f.webkitRelativePath || f.name);
    const picker = $("experiment");
    picker.hidden = true;
    try {
      const found = RMN.findExperiments(where);
      if (found.length) {
        const label = (e) => e.dir || "bruker";
        const load = (i) => openBruker(list, found[i], found[i].dir).catch((e) => status(T(e.message), true));
        picker.textContent = "";
        found.forEach((e, i) => picker.add(new Option(label(e), i)));
        picker.onchange = () => load(Number(picker.value));
        picker.hidden = found.length < 2;
        await load(0);
        return;
      }
      const names = where.map((p) => p.split("/").pop().toLowerCase());
      if (names.includes("fid") || names.includes("acqus")) throw new Error(T("Para Bruker selecciona juntos los archivos fid y acqus."));
      const i = list.findIndex((f) => /\.(csv|txt|tsv|dx|jdx|jcamp)$/i.test(f.name));
      if (i < 0 && list.length > 1) throw new Error(T("En esa carpeta no encontré un experimento 1D (fid y acqus) ni un espectro."));
      const file = list[Math.max(0, i)];
      const text = await file.text();
      const spec = /##JCAMP/i.test(text) ? RMN.parseJcamp(text) : RMN.parseDelimited(text);
      setData(file.name.replace(/\.[^.]+$/, ""), null, spec);
      status(T("Abierto: {0}", file.name));
    } catch (e) {
      status(T(e.message), true);
    }
  }

  /* Recorre lo que se arrastró, incluidas las carpetas. */
  async function openDrop(transfer) {
    const entries = Array.from(transfer.items || []).map((it) => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
    if (!entries.some((e) => e.isDirectory)) return openFiles(transfer.files);
    const files = [], paths = [];
    const walk = async (entry) => {
      if (entry.isFile) {
        files.push(await new Promise((ok, no) => entry.file(ok, no)));
        paths.push(entry.fullPath.replace(/^\//, ""));
        return;
      }
      const reader = entry.createReader();
      for (;;) { // el navegador entrega el contenido por tandas
        const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
        if (!batch.length) break;
        for (const child of batch) await walk(child);
      }
    };
    try {
      for (const e of entries) await walk(e);
      await openFiles(files, paths);
    } catch (e) {
      status(T("No pude leer la carpeta."), true);
    }
  }

  /* ---------- Procesamiento y dibujo ---------- */

  function update() {
    const s = state.spec;
    if (!s) return draw();
    let y = s.im ? RMN.applyPhase(s, Number($("ph0").value), Number($("ph1").value), state.pivot) : Float64Array.from(s.re);
    if ($("baseline").checked) {
      const base = RMN.baseline(y, Number($("order").value), Math.max(1, Math.floor(y.length / 4096)));
      y = y.map((v, i) => v - base[i]);
    }
    state.y = y;
    state.peaks = $("show-peaks").checked ? RMN.pickPeaks(s.ppm, y, Number($("threshold").value)) : [];
    $("lb-out").textContent = Number($("lb").value).toFixed(1) + " Hz";
    $("ph0-out").textContent = Number($("ph0").value).toFixed(1) + "°";
    $("ph1-out").textContent = Number($("ph1").value).toFixed(0) + "°";
    renderTable();
    draw();
  }

  const full = () => [state.spec.ppm[0], state.spec.ppm[state.spec.ppm.length - 1]];
  const view = () => state.view || full();

  function scales() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const [hi, lo] = view();
    let max = 0;
    for (const v of state.y) if (v > max) max = v;
    const zero = h - M.bottom - (h - M.top - M.bottom) * 0.08;
    const k = ((zero - M.top) / (max || 1)) * state.gain;
    return {
      w, h, hi, lo,
      x: (p) => M.left + ((hi - p) / (hi - lo)) * (w - M.left - M.right),
      ppm: (px) => hi - ((px - M.left) / (w - M.left - M.right)) * (hi - lo),
      y: (v) => zero - v * k,
    };
  }

  function draw() {
    const ratio = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.font = "12px " + SANS;
    ctx.textAlign = "center";
    if (!state.spec) {
      ctx.fillStyle = "#607080";
      ctx.fillText(T("Arrastra aquí un espectro, o abre un ejemplo."), w / 2, h / 2);
      return;
    }
    const s = scales(), { ppm } = state.spec, y = state.y;

    // Eje
    const axisY = h - M.bottom;
    ctx.strokeStyle = "#252a30";
    ctx.fillStyle = "#252a30";
    ctx.beginPath();
    ctx.moveTo(M.left, axisY);
    ctx.lineTo(w - M.right, axisY);
    const raw = (s.hi - s.lo) / Math.max(4, w / 90);
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= raw);
    const digits = Math.max(0, -Math.floor(Math.log10(step)));
    for (let t = Math.ceil(s.lo / (step / 5)) * (step / 5); t <= s.hi; t += step / 5) {
      ctx.moveTo(s.x(t), axisY);
      ctx.lineTo(s.x(t), axisY + 3);
    }
    for (let t = Math.ceil(s.lo / step) * step; t <= s.hi + step / 1e6; t += step) {
      ctx.moveTo(s.x(t), axisY);
      ctx.lineTo(s.x(t), axisY + 6);
      ctx.fillText(t.toFixed(digits), s.x(t), axisY + 18);
    }
    ctx.stroke();
    ctx.fillText("δ (ppm)", w / 2, h - 6);

    ctx.save();
    ctx.beginPath();
    ctx.rect(M.left, 0, w - M.left - M.right, axisY);
    ctx.clip();

    // Intervalos integrados
    ctx.fillStyle = "rgba(22,125,131,0.07)";
    for (const it of state.integrals) ctx.fillRect(s.x(it.hi), 10, s.x(it.lo) - s.x(it.hi), axisY - 10);
    if (state.drag) {
      ctx.fillStyle = state.tool === "zoom" ? "rgba(90,100,110,0.18)" : "rgba(22,125,131,0.20)";
      ctx.fillRect(state.drag.from, M.top, state.drag.to - state.drag.from, axisY - M.top);
    }

    // Espectro: mínimo y máximo por columna de píxeles, para no perder picos
    ctx.strokeStyle = "#0b1f33";
    ctx.lineWidth = 1;
    ctx.beginPath();
    let column = null, min = 0, max = 0, started = false;
    const flush = () => {
      if (column === null) return;
      if (!started) { ctx.moveTo(column, s.y(min)); started = true; }
      ctx.lineTo(column, s.y(min));
      ctx.lineTo(column, s.y(max));
    };
    for (let i = 0; i < y.length; i++) {
      if (ppm[i] > s.hi || ppm[i] < s.lo) continue;
      const c = Math.round(s.x(ppm[i]) * 2) / 2;
      if (c !== column) { flush(); column = c; min = max = y[i]; }
      else { if (y[i] < min) min = y[i]; if (y[i] > max) max = y[i]; }
    }
    flush();
    ctx.stroke();

    // Etiquetas de picos, sin encimarlas
    ctx.fillStyle = "#b3261e";
    const used = [];
    const visible = state.peaks.filter((p) => p.ppm <= s.hi && p.ppm >= s.lo).sort((a, b) => b.intensity - a.intensity);
    for (const p of visible) {
      const px = s.x(p.ppm);
      if (used.some((u) => Math.abs(u - px) < 13)) continue;
      used.push(px);
      ctx.save();
      ctx.translate(px + 4, Math.max(M.top + 8, s.y(p.intensity) - 6));
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "left";
      ctx.fillText(p.ppm.toFixed(3).replace("-0.000", "0.000"), 0, 0);
      ctx.restore();
    }

    // Curva integral sobre cada señal, como en el papel de un espectrómetro
    ctx.strokeStyle = "#167d83";
    ctx.lineWidth = 1.5;
    const rise = 48; // zona propia arriba, para no chocar con los rótulos de picos
    for (const it of state.integrals) {
      const inside = [];
      let total = 0;
      for (let i = 0; i < y.length; i++) if (ppm[i] <= it.hi && ppm[i] >= it.lo) inside.push(i);
      for (const i of inside) total += y[i];
      if (!(total > 0)) continue;
      let sum = 0;
      ctx.beginPath();
      inside.forEach((i, k) => {
        sum += y[i];
        const px = s.x(ppm[i]), py = 14 + rise * (1 - sum / total);
        if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      });
      ctx.stroke();
    }
    ctx.restore();

    // Valor de cada integral bajo el eje, con su corchete
    ctx.strokeStyle = "#167d83";
    ctx.fillStyle = "#167d83";
    ctx.lineWidth = 1;
    for (const it of state.integrals) {
      const a = Math.max(M.left, s.x(it.hi)), b = Math.min(w - M.right, s.x(it.lo));
      if (b <= a) continue;
      ctx.beginPath();
      ctx.moveTo(a, axisY + 24);
      ctx.lineTo(a, axisY + 28);
      ctx.lineTo(b, axisY + 28);
      ctx.lineTo(b, axisY + 24);
      ctx.stroke();
      ctx.fillText(label(it), (a + b) / 2, axisY + 42);
    }
  }

  /* ---------- Integrales ---------- */

  const area = (it) => RMN.integrate(state.spec.ppm, state.y, it.lo, it.hi);

  /* unit = área que corresponde a 1 H. Sin calibrar, la primera integral vale 1. */
  function value(it) {
    const unit = state.unit || (state.integrals[0] && area(state.integrals[0])) || 1;
    return area(it) / unit;
  }
  const label = (it) => value(it).toFixed(2);

  function renderTable() {
    clearResults(); // cambió algo: el análisis anterior ya no corresponde
    const body = $("integrals").tBodies[0];
    body.textContent = "";
    state.integrals.forEach((it, index) => {
      const tr = body.insertRow();
      tr.insertCell().textContent = it.hi.toFixed(2) + " – " + it.lo.toFixed(2);
      const input = document.createElement("input");
      input.type = "number";
      input.step = "any"; // acepta cualquier número de protones
      input.value = label(it);
      input.setAttribute("aria-label", T("Valor de la integral {0}", index + 1));
      input.addEventListener("change", () => {
        const n = Number(input.value);
        if (n > 0 && area(it) > 0) {
          state.unit = area(it) / n;
          state.ref = it;
          state.refValue = n;
          status(T("Integrales calibradas."));
        } else {
          status(T("Escribe un número mayor que cero sobre una señal positiva."), true);
        }
        renderTable();
        draw();
      });
      tr.insertCell().appendChild(input);
      const remove = document.createElement("button");
      remove.textContent = "×";
      remove.title = T("Quitar integral");
      remove.addEventListener("click", () => {
        state.integrals.splice(index, 1);
        if (state.ref === it) { state.ref = null; state.unit = null; state.refValue = 1; }
        renderTable();
        draw();
      });
      tr.insertCell().appendChild(remove);
    });
  }

  /* ---------- Incertidumbre por procesamiento ---------- */

  function clearResults() {
    state.job++;
    state.analysis = null;
    $("results").hidden = true;
    $("results").textContent = "";
    $("analyze").disabled = false;
  }

  function element(tag, text, parent) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  }

  function analyze() {
    if (!state.spec) return status(T("Primero abre un espectro."), true);
    const integrals = state.integrals.map((it) => ({ hi: it.hi, lo: it.lo }));
    const ref = Math.max(0, state.integrals.indexOf(state.ref));
    const base = {
      lb: Number($("lb").value), ph0: Number($("ph0").value), ph1: Number($("ph1").value),
      pivot: state.pivot, baseline: $("baseline").checked ? Number($("order").value) : "sin",
    };
    const input = state.fid ? { fid: state.fid } : { spec: state.spec };
    clearResults();
    const job = state.job;
    const run = MV.run(input, base, integrals, ref, state.ref ? state.refValue : 1, $("preset").value);
    $("analyze").disabled = true;
    const tick = () => {
      if (job !== state.job) return; // se canceló
      try {
        const step = run.next();
        if (step.done) {
          $("analyze").disabled = false;
          state.analysis = { out: step.value, integrals, ref, base };
          status(T("{0} reprocesamientos terminados.", step.value.count));
          showResults();
          $("results").scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          status(T("Analizando… {0} %", Math.round(step.value * 100)));
          setTimeout(tick, 0);
        }
      } catch (e) {
        $("analyze").disabled = false;
        status(T(e.message), true);
      }
    };
    tick();
  }

  const range = (it) => it.hi.toFixed(2) + " – " + it.lo.toFixed(2);
  const fmt = (v) => (Math.abs(v) >= 0.01 ? v.toFixed(3) : v.toPrecision(2));

  function histogram(values, current) {
    const c = document.createElement("canvas");
    c.className = "histogram";
    c.width = 600;
    c.height = 90;
    const g = c.getContext("2d");
    let lo = current, hi = current;
    for (const v of values) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const span = hi - lo || 1;
    const bins = new Array(40).fill(0);
    for (const v of values) bins[Math.min(39, Math.floor(((v - lo) / span) * 40))]++;
    const top = Math.max(...bins);
    g.fillStyle = "#9bbfc2";
    bins.forEach((n, i) => g.fillRect(i * 15, 70 - (n / top) * 66, 13, (n / top) * 66));
    g.fillStyle = "#b3261e"; // tu resultado
    g.fillRect(Math.min(598, ((current - lo) / span) * 600), 0, 2, 70);
    g.fillStyle = "#252a30";
    g.font = "12px " + SANS;
    g.fillText(fmt(lo), 0, 86);
    g.textAlign = "right";
    g.fillText(fmt(hi), 600, 86);
    c.setAttribute("aria-label", T("Distribución de resultados entre {0} y {1}", fmt(lo), fmt(hi)));
    return c;
  }

  const CAVEAT = "Las variaciones probadas son supuestos (ver README), no mediciones de cómo procesan distintas personas. No incluye preparación de la muestra, relajación ni equipo.";

  const shareName = (s) => (s.key === "mix" ? T("Otras combinaciones")
    : s.key.split("*").map((k) => T(MV.NAMES[k])).join(" × "));

  const escapeHtml = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  /* Hoja imprimible con lo necesario para repetir el resultado. */
  function report() {
    const { out, integrals, ref, base } = state.analysis;
    const row = (cells, tag) => "<tr>" + cells.map((c) => `<${tag || "td"}>${escapeHtml(c)}</${tag || "td"}>`).join("") + "</tr>";
    const choices = [];
    if (state.fid) choices.push("LB " + base.lb + " Hz");
    if (state.spec.im) choices.push("PH0 " + base.ph0.toFixed(1) + "°", "PH1 " + base.ph1.toFixed(0) + "°");
    choices.push(T("Línea base") + ": " + (base.baseline === "sin" ? T("sin corrección") : T("polinomio de grado {0}", base.baseline)));
    const body = out.results.map((r) => {
      const top = r.shares.slice().sort((a, b) => b.share - a.share)[0];
      return row([range(integrals[r.index]), fmt(r.value), fmt(r.low) + " – " + fmt(r.high), fmt(r.uProcessing), fmt(r.uNoise),
        shareName(top) + " " + Math.round(top.share * 100) + " %"]);
    }).join("");
    return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${T("Reporte de procesamiento")}</title>
<style>body{max-width:720px;margin:24px auto;padding:0 16px;font:13px/1.5 system-ui,sans-serif}table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:3px 6px;text-align:left}</style></head><body>
<h1>${T("Reporte de procesamiento")}</h1>
<p>${T("Nombre")}: ______________________________ &nbsp; ${T("Fecha")}: ${new Date().toLocaleDateString(lang === "en" ? "en-US" : "es-MX")}</p>
<p><strong>${T("Datos")}:</strong> ${escapeHtml($("info").textContent)}</p>
<p><strong>${T("Decisiones de procesamiento")}:</strong> ${escapeHtml(choices.join(" · "))}</p>
<p>${escapeHtml(T("Referencia: {0} ppm. {1} combinaciones, variación {2}.", range(integrals[ref]), out.count, T(out.preset)))}</p>
<table>${row([T("Señal (ppm)"), T("Valor"), T("Intervalo 95 %"), T("Desv. por proceso"), T("Desv. por ruido"), T("Lo que más pesa")], "th")}${body}</table>
<p>${escapeHtml(T(CAVEAT))}</p>
<p>RMN Aula · doi:10.5281/zenodo.25672468</p></body></html>`;
  }

  function showResults() {
    const { out, integrals, ref } = state.analysis;
    const box = $("results");
    box.hidden = false;
    element("h2", T("Sensibilidad al procesamiento"), box);
    element("p", T("Referencia: {0} ppm. {1} combinaciones, variación {2}.", range(integrals[ref]), out.count, T(out.preset)), box);
    for (const r of out.results) {
      const card = element("article", undefined, box);
      element("h3", T("{0} ppm: tú obtuviste {1}", range(integrals[r.index]), fmt(r.value)), card);
      element("p", T("El 95 % de las combinaciones da entre {0} y {1} (mediana {2}).", fmt(r.low), fmt(r.high), fmt(r.median)), card);
      element("p", T("Desviación por procesamiento: {0}. Por ruido: {1}.", fmt(r.uProcessing), fmt(r.uNoise)), card).className = "strong";
      card.appendChild(histogram(r.values, r.value));
      const list = element("ul", undefined, card);
      for (const s of r.shares) {
        const item = element("li", undefined, list);
        element("span", shareName(s) + " " + Math.round(s.share * 100) + " %", item);
        element("i", undefined, item).style.width = (s.share * 100).toFixed(1) + "%";
      }
    }
    element("p", T(CAVEAT), box).className = "note";
    const actions = element("div", undefined, box);
    actions.className = "actions";
    element("button", T("Reporte para entregar"), actions).addEventListener("click", () => {
      download(state.name + "-reporte.html", new Blob([report()], { type: "text/html" }));
    });
    const save = element("button", T("Todas las combinaciones CSV"), actions);
    save.addEventListener("click", () => {
      const rows = [["lb", "ph0", "ph1", "linea_base", "factor_ancho"].concat(out.others.map((i) => '"' + range(integrals[i]) + ' ppm"'))];
      for (const r of out.runs) rows.push([r.lb ?? "", r.ph0 ?? "", r.ph1 ?? "", r.baseline, r.width].concat(r.values));
      download(state.name + "-combinaciones.csv", csv(rows));
    });
  }

  /* ---------- Ratón y teclado ---------- */

  const posX = (e) => e.clientX - canvas.getBoundingClientRect().left;

  canvas.addEventListener("pointerdown", (e) => {
    if (!state.spec) return;
    canvas.setPointerCapture(e.pointerId);
    state.drag = { from: posX(e), to: posX(e) };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!state.spec) return;
    $("cursor").textContent = scales().ppm(posX(e)).toFixed(3) + " ppm";
    if (state.drag) { state.drag.to = posX(e); draw(); }
  });
  canvas.addEventListener("pointerup", () => {
    const d = state.drag;
    if (!d) return;
    state.drag = null;
    if (Math.abs(d.to - d.from) > 4) {
      const s = scales();
      const a = s.ppm(d.from), b = s.ppm(d.to);
      const hi = Math.min(Math.max(a, b), full()[0]), lo = Math.max(Math.min(a, b), full()[1]);
      if (state.tool === "zoom") state.view = [hi, lo];
      else {
        state.integrals.push({ hi, lo });
        state.integrals.sort((p, q) => q.hi - p.hi);
        renderTable();
      }
    }
    draw();
  });
  canvas.addEventListener("pointercancel", () => { state.drag = null; draw(); });
  canvas.addEventListener("dblclick", () => { state.view = null; if (state.spec) draw(); });

  function setTool(tool) {
    state.tool = tool; // la herramienta se queda activa hasta que elijas otra
    $("tool-zoom").classList.toggle("active", tool === "zoom");
    $("tool-integrate").classList.toggle("active", tool === "integrate");
  }
  function scaleBy(f) { state.gain *= f; if (state.spec) draw(); }
  function showAll() { state.view = null; state.gain = 1; if (state.spec) draw(); }

  // e.code identifica la tecla física: funciona con cualquier distribución de teclado
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    const actions = {
      KeyZ: () => setTool("zoom"), KeyI: () => setTool("integrate"), KeyF: showAll,
      ArrowUp: () => scaleBy(1.5), ArrowDown: () => scaleBy(1 / 1.5),
    };
    if (actions[e.code]) { e.preventDefault(); actions[e.code](); }
  });

  /* ---------- Exportar ---------- */

  function download(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const csv = (rows) => new Blob([rows.map((r) => r.join(",")).join("\r\n")], { type: "text/csv" });
  const need = (fn) => () => (state.spec ? fn() : status(T("Primero abre un espectro."), true));

  $("save-png").addEventListener("click", need(() => canvas.toBlob((b) => download(state.name + ".png", b))));
  $("save-spectrum").addEventListener("click", need(() => {
    const rows = [["ppm", "intensidad"]];
    state.y.forEach((v, i) => rows.push([state.spec.ppm[i].toFixed(6), v]));
    download(state.name + "-espectro.csv", csv(rows));
  }));
  $("save-report").addEventListener("click", need(() => {
    const rows = [["tipo", "ppm_inicio", "ppm_fin", "valor"]];
    for (const p of state.peaks) rows.push(["pico", p.ppm.toFixed(4), "", p.intensity.toFixed(1)]);
    for (const it of state.integrals) rows.push(["integral", it.hi.toFixed(4), it.lo.toFixed(4), label(it)]);
    download(state.name + "-picos-integrales.csv", csv(rows));
  }));

  /* ---------- Controles ---------- */

  $("example").addEventListener("click", () => {
    setData(T("ejemplo-simulado"), RMN.exampleFid(), null);
    status(T("Ejemplo simulado (parecido al acetato de etilo), con la fase mal a propósito. No es una medición."));
  });
  $("example-real").addEventListener("click", () => {
    const e = EJEMPLO_REAL;
    const bytes = Uint8Array.from(atob(e.fid), (c) => c.charCodeAt(0));
    const fid = RMN.parseBruker(bytes.buffer, e.acqus, e.procs);
    setData(T("ejemplo-medido"), fid, null);
    const p = RMN.autoPhaseFid(fid);
    state.pivot = p.pivot;
    setPhase(p.ph0, p.ph1);
    state.view = [9, -0.5];
    state.integrals = e.integrals.map((it) => ({ ...it }));
    update();
    status(T("Espectro medido: datos de Jingyi Hu, doi:10.5281/zenodo.17083860, CC BY 4.0. Las integrales son de muestra, sin asignación química."));
  });
  for (const id of ["file", "folder"]) {
    $(id).addEventListener("change", (e) => { openFiles(Array.from(e.target.files)); e.target.value = ""; });
  }
  $("lb").addEventListener("change", () => transform(false));
  $("lb").addEventListener("input", () => { $("lb-out").textContent = Number($("lb").value).toFixed(1) + " Hz"; });
  ["ph0", "ph1"].forEach((id) => $(id).addEventListener("input", update));
  $("autophase").addEventListener("click", () => {
    const p = state.fid ? RMN.autoPhaseFid(state.fid) : RMN.autoPhase(state.spec);
    state.pivot = p.pivot;
    setPhase(p.ph0, p.ph1);
    update();
    status(T("Fase automática aplicada. Revísala a ojo."));
  });
  ["baseline", "order", "show-peaks", "threshold"].forEach((id) => $(id).addEventListener("change", update));
  $("analyze").addEventListener("click", analyze);
  $("preset").addEventListener("change", clearResults);
  $("tool-zoom").addEventListener("click", () => setTool("zoom"));
  $("tool-integrate").addEventListener("click", () => setTool("integrate"));
  $("full").addEventListener("click", showAll);
  $("taller").addEventListener("click", () => scaleBy(1.5));
  $("shorter").addEventListener("click", () => scaleBy(1 / 1.5));

  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => { e.preventDefault(); openDrop(e.dataTransfer); });
  if (lang === "en") Object.assign($("lang"), { textContent: "Español", href: location.pathname });
  window.addEventListener("resize", draw);
  draw();

  // Punto de extensión para otras páginas que usen el programa
  window.APP = { state, setData, setPhase, update, renderTable, status };
})();
