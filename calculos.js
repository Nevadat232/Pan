// Reglas de la panadería. Si algo cambia, se edita solo este archivo.
(function (global) {
  'use strict';

  const CAJAS_POR_FILA = 10; // máximo de cajas en una fila
  const KILOS_CAJA_HALLULLAS = 5;
  // Referencia de pesaje de las hallullas: solo se muestra, no entra en ningún cálculo.
  const PESO_CONTROL_HALLULLAS = 630;

  // porCaja: marraquetas de una caja llena.
  // lateral / medio: distribución de un piso (fila lateral, fila central, fila lateral).
  const FORMATOS = {
    4: { kilos: 4, porCaja: 20, lateral: 3, medio: 2, aproximado: false },
    5: { kilos: 5, porCaja: 25, lateral: 4, medio: 1, aproximado: true }
  };

  // El orden de estas listas es el orden de preparación.
  // kilosCaja: caja usada por los panes que no son marraquetas.
  // latas: cuántas latas equivalen a una caja llena (y unidades por lata, si se cuentan).
  const PANES = {
    hallullas: { nombre: 'Hallullas', orden: 1, kilosCaja: 5 },
    marraquetas: { nombre: 'Marraquetas', orden: 2 },
    rosita: { nombre: 'Pan rosita', orden: 3, kilosCaja: 5, latas: { porCaja: 2.5, unidadesLata: 20 } },
    coliza: { nombre: 'Pan coliza', orden: 4, kilosCaja: 5, latas: { porCaja: 2 } },
    bollos: { nombre: 'Pan bollos', orden: 5, kilosCaja: 5, latas: { porCaja: 3 } },
    amasado: { nombre: 'Pan amasado', orden: 6, kilosCaja: 4, latas: { porCaja: 2 } },
    integral: { nombre: 'Amasado integral', orden: 7, kilosCaja: 4, latas: { porCaja: 2 } }
  };

  // formatos: cajas permitidas para las marraquetas de ese cliente (si no se indica, todas).
  const CLIENTES = {
    canuto: { nombre: 'Canuto', color: 'amarillo', cajas: 'amarillas', orden: 1 },
    karen: { nombre: 'Sra. Karen', color: 'verde', cajas: 'verdes', orden: 2 },
    // Gastón: marraquetas en cajas de 4 kg; él decide cuántas de 5 kg van entremedio.
    gaston: { nombre: 'Gastón', color: 'gris', cajas: 'plomas', orden: 3, formatos: ['gaston'], regla: 'cajas de 4 kg, con las de 5 kg que pida entremedio' },
    daniel: { nombre: 'Daniel Pinto', color: 'rosado', cajas: 'rosadas', orden: 4 }
  };

  // Cajas que se pueden usar según cliente y pan.
  function formatosPermitidos(cliente, pan) {
    if (pan !== 'marraquetas') return [(PANES[pan] && PANES[pan].kilosCaja) || KILOS_CAJA_HALLULLAS];
    const c = CLIENTES[cliente];
    return c && c.formatos ? c.formatos.slice() : [4, 5, 'mixta'];
  }

  // ---------- Textos ----------

  const numero = (n) => n.toLocaleString('es-CL', { maximumFractionDigits: 3 });
  const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
  const textoCajas = (n) => plural(n, 'caja', 'cajas');

  // 2,5 → "2½ latas"; 0,8 → "0,8 latas"
  function textoLatas(v) {
    const total = Math.round(v * 100) / 100;
    const entero = Math.floor(total);
    const resto = Math.round((total - entero) * 100) / 100;
    if (!resto) return plural(entero, 'lata', 'latas');
    const fraccion = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[resto];
    if (fraccion) return `${entero || ''}${fraccion} ${total > 1 ? 'latas' : 'lata'}`;
    return `${numero(total)} ${total === 1 ? 'lata' : 'latas'}`;
  }

  // 50 unidades con latas de 20 → "2 latas + 10 un."
  function textoLatasUnidades(unidades, porLata) {
    const latas = Math.floor(unidades / porLata);
    const sueltas = unidades - latas * porLata;
    if (!latas) return `${numero(sueltas)} un.`;
    return `${plural(latas, 'lata', 'latas')}${sueltas ? ` + ${numero(sueltas)} un.` : ''}`;
  }

  // ---------- Cálculo ----------

  // Reparte las marraquetas de una caja en pisos completos y sueltas.
  function repartirCaja(unidades, formato) {
    const porPiso = formato.lateral * 2 + formato.medio;
    const pisos = Math.floor(unidades / porPiso);
    return { unidades, porPiso, pisos, filas: pisos * 3, sueltas: unidades - pisos * porPiso };
  }

  // Compara listas de números: la primera diferencia decide, menor es mejor.
  function esMejor(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] < b[i];
    }
    return false;
  }

  // Para comparar opciones: menos filas, menos filas a medias y menos cajas.
  function puntaje(cajasPorTamano) {
    return [
      cajasPorTamano.reduce((s, n) => s + Math.ceil(n / CAJAS_POR_FILA), 0),
      cajasPorTamano.filter((n) => n % CAJAS_POR_FILA).length,
      cajasPorTamano.reduce((s, n) => s + n, 0)
    ];
  }

  // Mejor mezcla de cajas llenas de 5 y 4 kg (cada fila de un solo tamaño).
  // Devuelve null si no se puede llegar al peso exacto usando ambos tamaños.
  function combinar(kilos) {
    if (!Number.isInteger(kilos)) return null;
    let mejor = null;
    for (let cinco = 1; cinco * 5 < kilos; cinco++) {
      const resto = kilos - cinco * 5;
      if (resto % 4) continue;
      const opcion = { cinco, cuatro: resto / 4 };
      if (!mejor || esMejor(puntaje([cinco, opcion.cuatro]), puntaje([mejor.cinco, mejor.cuatro]))) mejor = opcion;
    }
    return mejor;
  }

  // Kilos que lleva una fila: { cajas, kilosCaja, incompleta }. "incompleta" son los
  // kilos de la única caja que no va llena (o null si todas van llenas).
  function kilosFila(f) {
    const kilos = f.incompleta != null
      ? (f.cajas - 1) * f.kilosCaja + f.incompleta
      : f.cajas * f.kilosCaja;
    return Math.round(kilos * 1000) / 1000;
  }

  // Convierte cajas por tamaño en filas de máximo 10 cajas.
  // tamanos: [{ kilosCaja, cajas (con la incompleta incluida), incompleta }]
  // La caja incompleta queda siempre al final de la última fila de su tamaño.
  function armarFilas(tamanos) {
    const filas = [];
    tamanos.forEach((t) => {
      let quedan = t.cajas;
      while (quedan > 0) {
        const cajas = Math.min(CAJAS_POR_FILA, quedan);
        quedan -= cajas;
        filas.push({ kilosCaja: t.kilosCaja, cajas, incompleta: quedan === 0 ? (t.incompleta ?? null) : null });
      }
    });
    return filas;
  }

  // Totales a partir de la lista de filas (sirve para el cálculo rápido y el manual).
  function resumir(filas, pan) {
    const esMarraqueta = pan === 'marraquetas';
    const r = { filas, cajas: 0, kilos: 0, tamanos: [], incompletas: [], marraquetas: null, latas: null };

    filas.forEach((f, i) => {
      r.cajas += f.cajas;
      r.kilos += kilosFila(f);
      let t = r.tamanos.find((x) => x.kilosCaja === f.kilosCaja);
      if (!t) {
        t = { kilosCaja: f.kilosCaja, llenas: 0 };
        r.tamanos.push(t);
      }
      t.llenas += f.cajas - (f.incompleta != null ? 1 : 0);
      if (f.incompleta != null) r.incompletas.push({ fila: i, kilosCaja: f.kilosCaja, kilos: f.incompleta });
    });
    r.kilos = Math.round(r.kilos * 1000) / 1000;

    if (esMarraqueta) {
      let total = 0;
      let aproximado = false;
      r.tamanos.forEach((t) => {
        const formato = FORMATOS[t.kilosCaja];
        t.formato = formato;
        t.caja = repartirCaja(formato.porCaja, formato);
        total += t.llenas * formato.porCaja;
        aproximado = aproximado || formato.aproximado;
      });
      r.incompletas.forEach((x) => {
        const formato = FORMATOS[x.kilosCaja];
        // En gramos enteros para que un decimal no suba una marraqueta de más.
        const unidades = Math.ceil(Math.round(x.kilos * 1000) * formato.porCaja / (formato.kilos * 1000));
        x.formato = formato;
        x.caja = repartirCaja(unidades, formato);
        total += unidades;
        aproximado = aproximado || formato.aproximado;
      });
      r.marraquetas = { total, aproximado };
    }

    // Latas (pan rosita, coliza y bollos). Se calcula en gramos para no arrastrar decimales.
    const lat = PANES[pan] && PANES[pan].latas;
    if (lat) {
      const latasDe = (kilos, kilosCaja) => Math.round(Math.round(kilos * 1000) * lat.porCaja * 1000 / (kilosCaja * 1000)) / 1000;
      r.latas = { porCaja: lat.porCaja, kilosCaja: PANES[pan].kilosCaja, unidadesLata: lat.unidadesLata || null, total: 0, unidades: null };
      let total = 0;
      let unidades = 0;
      r.tamanos.forEach((t) => {
        t.latas = latasDe(t.kilosCaja, t.kilosCaja);
        total += t.llenas * t.latas;
        if (lat.unidadesLata) {
          t.unidades = Math.round(t.latas * lat.unidadesLata);
          unidades += t.llenas * t.unidades;
        }
      });
      r.incompletas.forEach((x) => {
        x.latas = latasDe(x.kilos, x.kilosCaja);
        total += x.latas;
        if (lat.unidadesLata) {
          // Se redondea hacia arriba: nunca falta un pan.
          x.unidades = Math.ceil(Math.round(x.latas * 1000) * lat.unidadesLata / 1000);
          unidades += x.unidades;
        }
      });
      r.latas.total = Math.round(total * 1000) / 1000;
      if (lat.unidadesLata) r.latas.unidades = unidades;
    }
    return r;
  }

  // Filas armadas a mano: pedido.manual.grupos = [{ veces, cajas, kilosCaja, incompleta }]
  function calcularManual(pedido) {
    const grupos = pedido.manual && pedido.manual.grupos;
    if (!Array.isArray(grupos) || !grupos.length) return null;
    if (!Object.hasOwn(PANES, pedido.pan)) return null;
    const esMarraqueta = pedido.pan === 'marraquetas';
    const permitidos = esMarraqueta ? [4, 5] : [PANES[pedido.pan].kilosCaja || KILOS_CAJA_HALLULLAS];
    const filas = [];

    for (const g of grupos) {
      if (!g || typeof g !== 'object') return null;
      if (!permitidos.includes(g.kilosCaja)) return null;
      if (!Number.isInteger(g.cajas) || g.cajas < 1 || g.cajas > CAJAS_POR_FILA) return null;
      if (!Number.isInteger(g.veces) || g.veces < 1) return null;
      if (g.incompleta != null && !(g.incompleta > 0 && g.incompleta < g.kilosCaja)) return null;
      for (let i = 0; i < g.veces; i++) {
        filas.push({ kilosCaja: g.kilosCaja, cajas: g.cajas, incompleta: g.incompleta ?? null });
      }
      if (filas.length > 500) return null;
    }
    return resumir(filas, pedido.pan);
  }

  function calcular(pedido) {
    if (pedido.modo === 'manual') return calcularManual(pedido);
    if (!Object.hasOwn(PANES, pedido.pan)) return null;

    // Se calcula en gramos para evitar errores con decimales.
    const gramos = Math.round(pedido.kilos * 1000);
    const esMarraqueta = pedido.pan === 'marraquetas';
    let tamanos;

    // Gastón: el resto en cajas de 4 kg y sus cajas de 5 kg intercaladas entremedio.
    if (esMarraqueta && pedido.formato === 'gaston') {
      const cincos = pedido.cincos;
      if (!Number.isInteger(cincos) || cincos < 0 || cincos * 5000 > gramos) return null;
      const resto4 = gramos - cincos * 5000;
      const sobra = resto4 % 4000;
      const llenas4 = Math.floor(resto4 / 4000);
      const filas4 = armarFilas([{ kilosCaja: 4, cajas: llenas4 + (sobra ? 1 : 0), incompleta: sobra ? sobra / 1000 : null }]);
      const filas5 = armarFilas([{ kilosCaja: 5, cajas: cincos, incompleta: null }]);
      const corte = Math.ceil(filas4.length / 2);
      return resumir([...filas4.slice(0, corte), ...filas5, ...filas4.slice(corte)], pedido.pan);
    }

    if (esMarraqueta && pedido.formato === 'mixta') {
      const mezcla = combinar(gramos / 1000);
      if (!mezcla) return null;
      tamanos = [{ kilosCaja: 5, cajas: mezcla.cinco }, { kilosCaja: 4, cajas: mezcla.cuatro }];
    } else {
      const kilosCaja = esMarraqueta ? FORMATOS[pedido.formato].kilos : (PANES[pedido.pan].kilosCaja || KILOS_CAJA_HALLULLAS);
      const resto = gramos % (kilosCaja * 1000);
      const llenas = Math.floor(gramos / (kilosCaja * 1000));
      tamanos = [{ kilosCaja, cajas: llenas + (resto ? 1 : 0), incompleta: resto ? resto / 1000 : null }];
    }
    return resumir(armarFilas(tamanos), pedido.pan);
  }

  // Agrupa filas seguidas del mismo tamaño de caja (para escribirlas en texto).
  function agruparFilas(filas) {
    const grupos = [];
    filas.forEach((f, i) => {
      let g = grupos[grupos.length - 1];
      if (!g || g.kilosCaja !== f.kilosCaja) {
        g = { kilosCaja: f.kilosCaja, completas: 0, restos: [], indices: [] };
        grupos.push(g);
      }
      g.indices.push(i);
      if (f.cajas === CAJAS_POR_FILA) g.completas++;
      else g.restos.push(f.cajas);
    });
    return grupos;
  }

  // Ej.: "9 filas de 5 kg + 1 fila de 4 kg con 9 cajas"
  function textoFilas(r) {
    return agruparFilas(r.filas).map((g) => {
      const partes = [];
      if (g.completas) partes.push(`${plural(g.completas, 'fila', 'filas')} de ${g.kilosCaja} kg`);
      g.restos.forEach((c) => partes.push(`1 fila de ${g.kilosCaja} kg con ${textoCajas(c)}`));
      return partes.join(' + ');
    }).join(' + ');
  }

  // Mejor opción: primero peso exacto en cajas llenas; luego la que menos filas
  // arma y menos cajas obliga a contar. Si empatan, un solo tamaño.
  function recomendar(kilos) {
    const cajasPorTamano = (r) => {
      const total = {};
      r.filas.forEach((f) => { total[f.kilosCaja] = (total[f.kilosCaja] || 0) + f.cajas; });
      return Object.values(total);
    };
    const nota = (r) => [r.incompletas.length ? 1 : 0, ...puntaje(cajasPorTamano(r))];
    const opciones = [5, 4, 'mixta']
      .map((formato) => ({ formato, r: calcular({ pan: 'marraquetas', formato, kilos }) }))
      .filter((o) => o.r);
    return opciones.reduce((mejor, o) => (esMejor(nota(o.r), nota(mejor.r)) ? o : mejor)).formato;
  }

  // Primero tipo de pan, luego color de caja, y al final el más antiguo.
  function comparar(a, b) {
    return PANES[a.pan].orden - PANES[b.pan].orden
      || CLIENTES[a.cliente].orden - CLIENTES[b.cliente].orden
      || a.creado - b.creado;
  }

  global.Panaderia = {
    CAJAS_POR_FILA, KILOS_CAJA_HALLULLAS, PESO_CONTROL_HALLULLAS, FORMATOS, PANES, CLIENTES,
    numero, plural, textoCajas, textoFilas, textoLatas, textoLatasUnidades, agruparFilas, kilosFila, repartirCaja,
    formatosPermitidos, calcular, recomendar, comparar
  };
})(window);
