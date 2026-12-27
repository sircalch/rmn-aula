# RMN Aula

Procesador de RMN 1D en español para aprender y enseñar, que además muestra cuánto cambia un resultado según cómo se procesa. *Andrés Monreal Ciencia.* Versión 0.3.

**[Usarlo en el navegador](https://sircalch.github.io/rmn-aula/)** · [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25672468.svg)](https://doi.org/10.5281/zenodo.25672468)

También puedes descargarlo y abrir `index.html`. No instala nada y tus archivos no salen de tu computadora.

**Para clase:** [práctica de dos páginas](https://sircalch.github.io/rmn-aula/practica.html) ([PDF](practica.pdf)).

**In English:** [open the app](https://sircalch.github.io/rmn-aula/?lang=en).

## Qué hace

- Abre la **carpeta** de un experimento de Bruker (con botón o arrastrándola) y busca `fid`, `acqus` y `pdata/1/procs`.
- **Reporte para entregar:** tras el análisis, descarga una hoja con las decisiones de procesamiento y los intervalos.
- Interfaz en español e inglés.
- Abre FID de Bruker (`fid` + `acqus`), JCAMP-DX ya transformado y CSV (ppm, intensidad).
- Transformada de Fourier, ensanchamiento, fase manual y automática, línea base.
- Picos, integrales calibrables y exportación a PNG y CSV.
- Trae un ejemplo **medido** (datos de Jingyi Hu, doi:10.5281/zenodo.17083860, CC BY 4.0, en `ejemplo-real.js`) y uno **simulado**.

## Incertidumbre por decisiones de procesamiento

Reprocesa el mismo dato con todas las combinaciones (diseño factorial completo) y reparte la varianza de cada proporción de integrales entre las decisiones. La compara con la desviación por ruido, medida en ventanas sin señal.

| Variación | LB (Hz, respecto al tuyo) | Fase 0 (°) | Fase 1 (°) | Línea base (grado) | Ancho de integral |
|---|---|---|---|---|---|
| estrecha | -0.2, 0, +0.3 | 0, ±1 | 0 | 1, 3 | ×0.9, 1, 1.1 |
| normal | -0.3, 0, +0.7 | 0, ±1.5, ±3 | 0, ±5 | 0, 1, 3, 5 | ×0.75, 1, 1.3 |
| amplia | -0.3, 0, +0.7, +1, +2 | 0, ±1.5, ±3, ±6 | 0, ±5, ±10 | ninguna, 0, 1, 3, 5 | ×0.5, 0.75, 1, 1.3, 1.6 |

«Amplia» incluye todas las combinaciones de «normal», así que sus valores extremos nunca son más estrechos. La desviación y el intervalo del 95 % sí pueden salir menores, porque cambian las proporciones de cada caso.

**Estos rangos son supuestos.** El resultado depende de ellos. No se han medido con distintas personas procesando los mismos espectros, así que el intervalo sirve para explorar la sensibilidad del resultado y no es una incertidumbre validada.

## Comparación con datos reales (diciembre de 2026)

Datos: Jingyi Hu, *qNMRrawdata_EnhancingPolyketideProduction*, Zenodo, doi:10.5281/zenodo.17083860, CC BY 4.0. Ocho experimentos <sup>1</sup>H de Bruker a 400 MHz. Se comparó contra el espectro procesado por TopSpin (`pdata/1/1r`, fase y línea base automáticas). Los datos no se incluyen aquí.

- Eje de ppm: el pico mayor coincide a 0.0006 ppm o menos.
- Proporciones de área con fase automática: mediana de la diferencia por experimento entre 0.7 y 5.3 %, máximo 12 %. Con el primer criterio de fase (solo área negativa) llegaba a 97 %.
- Análisis de incertidumbre, variación normal, 24 proporciones: mediana 9.5 % por procesamiento (3.3 % con los límites de integración fijos) y 0.04 % por ruido. El valor de TopSpin cae dentro del intervalo del 95 % en 18 de 24.

    node validacion/comparar.js "<carpeta de datos>"
    node validacion/analizar.js "<carpeta de datos>"

**Límites de esta comparación.** Un solo equipo y un solo estudio. La fase automática se eligió probando métodos contra estos mismos ocho espectros, así que falta probarla con datos independientes. Las regiones se detectaron solas, sin asignación química. La referencia es el procesamiento automático de TopSpin, no la integración de un analista.

## Pruebas

    node --test tests/core.test.js tests/multiverse.test.js

Las pruebas automáticas usan datos sintéticos.

## Limitaciones

- No se ha probado con datos independientes de otros equipos ni con JCAMP-DX reales.
- La fase automática usa un ensanchamiento interno de 1 Hz, así que no cambia con el que elijas.
- No compara dos espectros ni analiza multipletes o constantes de acoplamiento.

## Licencia y cita

Código bajo licencia MIT (`LICENSE`). Los datos de `ejemplo-real.js` son de Jingyi Hu, bajo CC BY 4.0. Para citarlo: doi:10.5281/zenodo.25672468 (ver `CITATION.cff`).
