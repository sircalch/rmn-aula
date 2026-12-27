/* RMN Aula - español e inglés. El español es el texto original; ?lang=en usa este diccionario. */
(function (root) {
  "use strict";
  const EN = {
    // Página
    "Práctica de clase": "Class worksheet (Spanish)",
    "Ejemplo medido": "Measured example",
    "Ejemplo simulado": "Simulated example",
    "Abrir archivo…": "Open file…",
    "Abrir carpeta Bruker…": "Open Bruker folder…",
    "Experimento": "Experiment",
    "Apodización": "Apodization",
    "Fase": "Phase",
    "Ajustar automáticamente": "Auto-phase",
    "Línea base": "Baseline",
    "Restar polinomio de grado": "Subtract polynomial of degree",
    "Picos": "Peaks",
    "Rotular desplazamientos": "Label chemical shifts",
    "Umbral": "Threshold",
    "Integrales": "Integrals",
    "Pulsa I y arrastra sobre una señal. Edita un valor para calibrar.": "Press I and drag across a signal. Edit a value to calibrate.",
    "ppm": "ppm",
    "Área rel.": "Rel. area",
    "Sensibilidad al procesamiento": "Processing sensitivity",
    "Cuánto cambian las integrales si se procesa de otra manera. Pide dos o más.": "How much integrals change under other processing choices. Needs two or more.",
    "Variación": "Variation",
    "estrecha": "narrow",
    "normal": "normal",
    "amplia": "wide",
    "Calcular": "Run",
    "Exportar": "Export",
    "Figura PNG": "PNG figure",
    "Espectro CSV": "Spectrum CSV",
    "Tabla CSV": "Table CSV",
    "Acercar": "Zoom",
    "Integrar": "Integrate",
    "Ver todo": "Full view",
    "Más alto (flecha arriba)": "Taller (up arrow)",
    "Más bajo (flecha abajo)": "Shorter (down arrow)",
    "Espectro de RMN": "NMR spectrum",
    "nota-formatos": "Formats: CSV (ppm, intensity), processed JCAMP-DX, or Bruker <code>fid</code> + <code>acqus</code> (+ <code>procs</code>). Your files never leave your computer.",
    // Mensajes
    "ejemplo-medido": "measured-example",
    "ejemplo-simulado": "simulated-example",
    "ancho {0} ppm": "width {0} ppm",
    "{0} a {1} ppm": "{0} to {1} ppm",
    "{0} puntos": "{0} points",
    "Para Bruker selecciona juntos los archivos fid y acqus.": "For Bruker, select the fid and acqus files together.",
    "Aviso: acqus no trae GRPDLY; la fase puede quedar mal en este equipo.": "Warning: acqus has no GRPDLY; phase may be wrong for this instrument.",
    "FID de Bruker abierto, con fase automática. Revísala a ojo.": "Bruker FID opened, auto-phased. Check it by eye.",
    "Falta procs y el eje de ppm puede quedar corrido: abre la carpeta del experimento.": "procs is missing and the ppm axis may be shifted: open the experiment folder.",
    "En esa carpeta no encontré un experimento 1D (fid y acqus) ni un espectro.": "No 1D experiment (fid and acqus) or spectrum found in that folder.",
    "No pude leer la carpeta.": "Could not read the folder.",
    "Abierto: {0}": "Opened: {0}",
    "Arrastra aquí un espectro, o abre un ejemplo.": "Drop a spectrum here, or open an example.",
    "Escribe un número mayor que cero sobre una señal positiva.": "Enter a number above zero on a positive signal.",
    "Integrales calibradas.": "Integrals calibrated.",
    "Valor de la integral {0}": "Value of integral {0}",
    "Quitar integral": "Remove integral",
    "Primero abre un espectro.": "Open a spectrum first.",
    "{0} reprocesamientos terminados.": "{0} reprocessings finished.",
    "Analizando… {0} %": "Running… {0} %",
    "Fase automática aplicada. Revísala a ojo.": "Auto-phase applied. Check it by eye.",
    "Ejemplo simulado (parecido al acetato de etilo), con la fase mal a propósito. No es una medición.": "Simulated example (similar to ethyl acetate), deliberately out of phase. Not a measurement.",
    "Espectro medido: datos de Jingyi Hu, doi:10.5281/zenodo.17083860, CC BY 4.0. Las integrales son de muestra, sin asignación química.": "Measured spectrum: data by Jingyi Hu, doi:10.5281/zenodo.17083860, CC BY 4.0. Sample integrals, no chemical assignment.",
    // Resultados
    "Referencia: {0} ppm. {1} combinaciones, variación {2}.": "Reference: {0} ppm. {1} combinations, {2} variation.",
    "{0} ppm: tú obtuviste {1}": "{0} ppm: you got {1}",
    "El 95 % de las combinaciones da entre {0} y {1} (mediana {2}).": "95 % of the combinations fall between {0} and {1} (median {2}).",
    "Desviación por procesamiento: {0}. Por ruido: {1}.": "Deviation from processing: {0}. From noise: {1}.",
    "Distribución de resultados entre {0} y {1}": "Distribution of results between {0} and {1}",
    "Las variaciones probadas son supuestos (ver README), no mediciones de cómo procesan distintas personas. No incluye preparación de la muestra, relajación ni equipo.": "The variations tested are assumptions (see README), not measurements of how different people process. Sample preparation, relaxation and instrument are not included.",
    "Todas las combinaciones CSV": "All combinations CSV",
    "Reporte para entregar": "Report to hand in",
    "Ensanchamiento": "Line broadening",
    "Fase de orden 0": "Zero-order phase",
    "Fase de orden 1": "First-order phase",
    "Límites de integración": "Integration limits",
    "Otras combinaciones": "Other combinations",
    // Reporte
    "Reporte de procesamiento": "Processing report",
    "Nombre": "Name",
    "Fecha": "Date",
    "Datos": "Data",
    "Decisiones de procesamiento": "Processing choices",
    "sin corrección": "none",
    "polinomio de grado {0}": "polynomial of degree {0}",
    "Señal (ppm)": "Signal (ppm)",
    "Valor": "Value",
    "Intervalo 95 %": "95 % interval",
    "Desv. por proceso": "Processing dev.",
    "Desv. por ruido": "Noise dev.",
    "Lo que más pesa": "Largest factor",
    // Errores de lectura
    "Hacen falta al menos dos integrales: una de referencia y otra para comparar.": "At least two integrals are needed: a reference and one to compare.",
    "No encontré dos columnas numéricas (ppm e intensidad).": "No two numeric columns (ppm and intensity) found.",
    "Este JCAMP-DX guarda el FID (NTUPLES). Por ahora solo abro espectros ya transformados.": "This JCAMP-DX stores the FID (NTUPLES). Only processed spectra can be opened for now.",
    "El archivo JCAMP-DX no tiene datos XYDATA ni XYPOINTS.": "The JCAMP-DX file has no XYDATA or XYPOINTS data.",
    "El eje está en Hz y falta ##.OBSERVE FREQUENCY para pasarlo a ppm.": "The axis is in Hz and ##.OBSERVE FREQUENCY is missing to convert it to ppm.",
    "El archivo acqus no trae TD, SW_h o BF1.": "The acqus file lacks TD, SW_h or BF1.",
  };

  const lang = root.location && /[?&]lang=en\b/.test(root.location.search) ? "en" : "es";

  function T(text, ...args) {
    const out = lang === "en" && EN[text] !== undefined ? EN[text] : text;
    return out.replace(/\{(\d)\}/g, (_, i) => args[i]);
  }

  function translatePage(doc) {
    if (lang !== "en") return;
    doc.documentElement.lang = "en";
    const walker = doc.createTreeWalker(doc.body, 4 /* solo texto */);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const key = node.nodeValue.trim();
      if (EN[key] !== undefined) node.nodeValue = node.nodeValue.replace(key, EN[key]);
    }
    for (const el of doc.querySelectorAll("[title], [aria-label]")) {
      for (const a of ["title", "aria-label"]) {
        const v = el.getAttribute(a);
        if (v && EN[v] !== undefined) el.setAttribute(a, EN[v]);
      }
    }
    const note = doc.querySelector(".work .note");
    if (note) note.innerHTML = EN["nota-formatos"]; // texto fijo de este archivo
  }

  const api = { EN, T, lang, translatePage };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else {
    root.I18N = api;
    if (root.document) translatePage(root.document);
  }
})(this);
