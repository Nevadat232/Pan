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
  const PANES = {
    hallullas: { nombre: 'Hallullas', orden: 1 },
    marraquetas: { nombre: 'Marraquetas', orden: 2 }
  };

  const CLIENTES = {
    canuto: { nombre: 'Canuto', color: 'amarillo', cajas: 'amarillas', orden: 1 },
    karen: { nombre: 'Sra. Karen', color: 'verde', cajas: 'verdes', orden: 2 },
    gaston: { nombre: 'Gastón', color: 'gris', cajas: 'grises', orden: 3 },
    daniel: { nombre: 'Daniel Pinto', color: 'rosado', cajas: 'rosadas', orden: 4 }
  };

  // ---------- Textos ----------

  const numero = (n) => n.toLocaleString('es-CL', { maximumFractionDigits: 3 });
  const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
  const textoCajas = (n) => plural(n, 'caja', 'cajas');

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
  function resumir(filas, esMarraqueta) {
    const r = { filas, cajas: 0, kilos: 0, tamanos: [], incompletas: [], marraquetas: null };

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
    return r;
  }

  // Filas armadas a mano: pedido.manual.grupos = [{ veces, cajas, kilosCaja, incompleta }]
  function calcularManual(pedido) {
    const grupos = pedido.manual && pedido.manual.grupos;
    if (!Array.isArray(grupos) || !grupos.length) return null;
    const esMarraqueta = pedido.pan === 'marraquetas';
    const permitidos = esMarraqueta ? [4, 5] : [KILOS_CAJA_HALLULLAS];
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
    return resumir(filas, esMarraqueta);
  }

  function calcular(pedido) {
    if (pedido.modo === 'manual') return calcularManual(pedido);

    // Se calcula en gramos para evitar errores con decimales.
    const gramos = Math.round(pedido.kilos * 1000);
    const esMarraqueta = pedido.pan === 'marraquetas';
    let tamanos;

    if (esMarraqueta && pedido.formato === 'mixta') {
      const mezcla = combinar(gramos / 1000);
      if (!mezcla) return null;
      tamanos = [{ kilosCaja: 5, cajas: mezcla.cinco }, { kilosCaja: 4, cajas: mezcla.cuatro }];
    } else {
      const kilosCaja = esMarraqueta ? FORMATOS[pedido.formato].kilos : KILOS_CAJA_HALLULLAS;
      const resto = gramos % (kilosCaja * 1000);
      const llenas = Math.floor(gramos / (kilosCaja * 1000));
      tamanos = [{ kilosCaja, cajas: llenas + (resto ? 1 : 0), incompleta: resto ? resto / 1000 : null }];
    }
    return resumir(armarFilas(tamanos), esMarraqueta);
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
    numero, plural, textoCajas, textoFilas, agruparFilas, kilosFila, repartirCaja,
    calcular, recomendar, comparar
  };
})(window);

