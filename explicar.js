// Explica paso a paso cómo se obtuvo cada comanda (botón "?").
(function (global) {
  'use strict';

  const P = global.Panaderia;
  const {
    CAJAS_POR_FILA: FILA, PESO_CONTROL_HALLULLAS, PANES, CLIENTES,
    numero: n, plural, textoCajas, textoFilas, textoLatas, textoLatasUnidades, kilosFila, calcular, recomendar
  } = P;

  const kg = (x) => `${n(x)} kg`;
  const op = (texto) => ({ texto, op: true }); // línea con una operación
  const txt = (texto) => ({ texto });          // línea de explicación
  const ETIQUETA = { 4: 'Caja de 4 kg', 5: 'Caja de 5 kg', mixta: 'Mixta: cajas de 5 y 4 kg', gaston: 'Cajas de 4 kg' };
  const cajasDe = (r, kc) => r.filas.filter((f) => f.kilosCaja === kc).reduce((s, f) => s + f.cajas, 0);

  function pasoTamanos(r) {
    const lineas = [txt(`Cada fila lleva como máximo ${FILA} cajas, todas del mismo tamaño.`)];
    r.tamanos.forEach((t) => lineas.push(op(`Fila de cajas de ${t.kilosCaja} kg: ${FILA} × ${t.kilosCaja} = ${kg(FILA * t.kilosCaja)}`)));
    return { titulo: 'Tamaño de caja y de fila', lineas };
  }

  // Un solo tamaño de caja (hallullas o marraquetas con caja de 4 o 5 kg).
  function pasoCajas(pedido, r) {
    const kc = r.filas[0].kilosCaja;
    const K = pedido.kilos;
    const llenas = Math.floor(Math.round(K * 1000) / (kc * 1000));
    const usado = llenas * kc;
    const sobra = Math.round((K - usado) * 1000) / 1000;
    const lineas = [
      op(`${n(K)} kg ÷ ${kc} kg por caja = ${n(K / kc)}`),
      op(`Cajas llenas: ${n(llenas)} (${n(llenas)} × ${kc} = ${kg(usado)})`)
    ];
    if (sobra) {
      lineas.push(
        op(`Sobran ${n(K)} − ${n(usado)} = ${kg(sobra)}`),
        txt(`Esos ${kg(sobra)} van en una caja incompleta, que se marca en rojo.`),
        op(`Cajas en total: ${n(llenas)} + 1 = ${n(llenas + 1)}`));
    } else {
      lineas.push(txt('No sobra nada: todas las cajas van llenas.'), op(`Cajas en total: ${n(llenas)}`));
    }
    return { titulo: 'Cajas necesarias', lineas };
  }

  // Mezcla de cajas de 5 y 4 kg.
  function pasoMezcla(pedido, r) {
    const K = pedido.kilos;
    const a = r.tamanos.find((t) => t.kilosCaja === 5).llenas;
    const b = r.tamanos.find((t) => t.kilosCaja === 4).llenas;
    return {
      titulo: 'Mezcla de cajas de 5 y 4 kg',
      lineas: [
        txt(`Se busca cuántas cajas de 5 kg (a) y de 4 kg (b) suman exactamente ${kg(K)}, todas llenas:`),
        op(`5 × a + 4 × b = ${n(K)}`),
        op(`a = ${n(a)} cajas de 5 kg → ${n(a)} × 5 = ${kg(5 * a)}`),
        op(`${n(K)} − ${n(5 * a)} = ${kg(K - 5 * a)} → ${n(K - 5 * a)} ÷ 4 = ${n(b)} cajas de 4 kg`),
        op(`Comprobación: ${n(5 * a)} + ${n(4 * b)} = ${kg(5 * a + 4 * b)}`),
        txt('De todas las combinaciones exactas se eligió la que arma menos filas y menos filas a medias.')
      ]
    };
  }

  // Gastón: cajas de 4 kg, con las de 5 kg que él pide intercaladas.
  function pasoGaston(pedido, r) {
    const K = pedido.kilos;
    const c5 = pedido.cincos;
    const usado5 = c5 * 5;
    const resto = Math.round((K - usado5) * 1000) / 1000;
    const llenas = Math.floor(Math.round(resto * 1000) / 4000);
    const sobra = Math.round((resto - llenas * 4) * 1000) / 1000;
    const lineas = [
      txt('Gastón usa cajas de 4 kg y decide cuántas de 5 kg van entremedio.'),
      op(`Cajas de 5 kg pedidas: ${n(c5)} → ${n(c5)} × 5 = ${kg(usado5)}`),
      op(`Quedan ${n(K)} − ${n(usado5)} = ${kg(resto)} para cajas de 4 kg`),
      op(`${n(resto)} ÷ 4 = ${n(resto / 4)} → ${n(llenas)} cajas llenas de 4 kg (${kg(llenas * 4)})`)
    ];
    if (sobra) {
      lineas.push(
        op(`Sobran ${n(resto)} − ${n(llenas * 4)} = ${kg(sobra)}`),
        txt(`Esos ${kg(sobra)} van en una caja de 4 kg incompleta, que se marca en rojo.`));
    }
    lineas.push(txt('Las filas de 5 kg se colocan entremedio de las filas de 4 kg.'));
    return { titulo: 'Cajas de 4 kg y de 5 kg', lineas };
  }

  function pasoFilas(r) {
    const lineas = [];
    r.tamanos.forEach((t) => {
      const T = cajasDe(r, t.kilosCaja);
      const completas = Math.floor(T / FILA);
      const resto = T - completas * FILA;
      lineas.push(txt(`Cajas de ${t.kilosCaja} kg: ${n(T)}`), op(`${n(T)} ÷ ${FILA} = ${n(T / FILA)}`));
      if (completas) lineas.push(op(`Filas completas: ${n(completas)} (${n(completas)} × ${FILA} = ${n(completas * FILA)} cajas)`));
      if (resto) lineas.push(op(`Sobran ${n(T)} − ${n(completas * FILA)} = ${resto} cajas → 1 fila con ${textoCajas(resto)}`));
      lineas.push(txt(`Filas de ${t.kilosCaja} kg: ${n(completas + (resto ? 1 : 0))}`));
    });
    return { titulo: `Filas de ${FILA} cajas`, lineas };
  }

  // Filas definidas a mano.
  function pasoManual(pedido, r) {
    const lineas = [];
    const totales = [];
    pedido.manual.grupos.forEach((g, i) => {
      const porFila = kilosFila(g);
      const base = g.incompleta != null
        ? `${g.cajas - 1} × ${g.kilosCaja} + ${n(g.incompleta)}`
        : `${g.cajas} × ${g.kilosCaja}`;
      const total = Math.round(porFila * g.veces * 1000) / 1000;
      totales.push(total);
      lineas.push(
        txt(`Grupo ${i + 1}: ${plural(g.veces, 'fila', 'filas')} de ${textoCajas(g.cajas)} de ${g.kilosCaja} kg`
          + (g.incompleta != null ? `, con 1 caja incompleta de ${kg(g.incompleta)}` : '')),
        op(`${base} = ${kg(porFila)} por fila` + (g.veces > 1 ? ` → ${g.veces} × ${n(porFila)} = ${kg(total)}` : '')));
    });
    lineas.push(op(`Total: ${totales.map(n).join(' + ')} = ${kg(r.kilos)}`));
    return { titulo: 'Filas armadas a mano', lineas };
  }

  function pasoOperaciones(pedido) {
    const ops = (pedido.manual && pedido.manual.operaciones) || [];
    if (!ops.length) return null;
    return {
      titulo: 'Operaciones hechas en la calculadora',
      lineas: ops.map((o) => op(o))
    };
  }

  function pasoUnidades(r) {
    const lineas = [];
    const partes = [];
    r.tamanos.forEach((t) => {
      const f = t.formato;
      const piso = f.lateral * 2 + f.medio;
      lineas.push(
        op(`Un piso de la caja de ${f.kilos} kg: ${f.lateral} + ${f.medio} + ${f.lateral} = ${piso} marraquetas`),
        op(`Caja llena de ${f.kilos} kg = ${f.aproximado ? 'aprox. ' : ''}${f.porCaja} marraquetas → ${f.porCaja} ÷ ${piso} = ${t.caja.pisos} pisos (${t.caja.pisos} × ${piso} = ${t.caja.pisos * piso}) + ${t.caja.sueltas} más`));
      if (t.llenas) {
        lineas.push(op(`${n(t.llenas)} cajas × ${f.porCaja} = ${n(t.llenas * f.porCaja)} marraquetas`));
        partes.push(t.llenas * f.porCaja);
      }
    });

    const iguales = new Map();
    r.incompletas.forEach((x) => {
      const clave = `${x.kilosCaja}|${x.kilos}`;
      const g = iguales.get(clave) || { x, veces: 0 };
      g.veces++;
      iguales.set(clave, g);
    });
    iguales.forEach(({ x, veces }) => {
      const f = x.formato;
      lineas.push(op(`Caja incompleta de ${kg(x.kilos)} (caja de ${f.kilos} kg): ${n(x.kilos)} ÷ ${f.kilos} × ${f.porCaja} = ${n(x.kilos * f.porCaja / f.kilos)} → ${x.caja.unidades} marraquetas (se redondea hacia arriba)`));
      partes.push(veces * x.caja.unidades);
      if (veces > 1) lineas.push(op(`${veces} cajas incompletas × ${x.caja.unidades} = ${n(veces * x.caja.unidades)} marraquetas`));
    });

    lineas.push(op(`Total: ${partes.map(n).join(' + ')} = ${n(r.marraquetas.total)} marraquetas`));
    return { titulo: 'Marraquetas por caja', lineas };
  }

  // Pan rosita, coliza y bollos: equivalencia en latas.
  function pasoLatas(r) {
    const L = r.latas;
    const lineas = [op(`${textoLatas(L.porCaja)} = ${L.kilosCaja} kg (una caja llena)`)];
    if (L.unidadesLata) {
      const porCaja = Math.round(L.porCaja * L.unidadesLata);
      lineas.push(
        txt(`Una lata lleva ${L.unidadesLata} un.; media lata son ${L.unidadesLata / 2} un.`),
        op(`Caja de ${L.kilosCaja} kg = ${textoLatasUnidades(porCaja, L.unidadesLata)} = ${porCaja} un.`));
    }
    const partes = [];
    const partesUn = [];
    r.tamanos.forEach((t) => {
      if (!t.llenas) return;
      lineas.push(op(`${n(t.llenas)} cajas llenas × ${n(t.latas)} = ${n(t.llenas * t.latas)} latas`));
      partes.push(t.llenas * t.latas);
      if (L.unidadesLata) partesUn.push(t.llenas * t.unidades);
    });
    r.incompletas.forEach((x) => {
      lineas.push(op(`Caja incompleta: ${n(x.kilos)} ÷ ${x.kilosCaja} × ${n(L.porCaja)} = ${textoLatas(x.latas)}`
        + (L.unidadesLata ? ` → ${x.unidades} un. (se redondea hacia arriba)` : '')));
      partes.push(x.latas);
      if (L.unidadesLata) partesUn.push(x.unidades);
    });
    if (partes.length > 1) lineas.push(op(`Total: ${partes.map(n).join(' + ')} = ${n(L.total)} latas`));
    if (L.unidadesLata) {
      lineas.push(op(`Unidades: ${partesUn.map(n).join(' + ')} = ${n(L.unidades)} un. → ${textoLatasUnidades(L.unidades, L.unidadesLata)}`));
    }
    return { titulo: 'Latas', lineas };
  }

  function pasoComparacion(pedido) {
    const mejor = recomendar(pedido.kilos);
    const lineas = [txt('Así quedaría el mismo pedido con cada tipo de caja:')];
    [4, 5, 'mixta'].forEach((formato) => {
      const r2 = calcular({ pan: 'marraquetas', formato, kilos: pedido.kilos });
      if (!r2) return;
      const marcas = [];
      if (formato === mejor) marcas.push('recomendada');
      if (formato === pedido.formato) marcas.push('elegida');
      const incompleta = r2.incompletas.length
        ? `, con 1 caja incompleta de ${kg(r2.incompletas[0].kilos)}`
        : ', todas las cajas llenas';
      lineas.push(op(`${ETIQUETA[formato]}: ${textoFilas(r2)} → ${plural(r2.filas.length, 'fila', 'filas')}${incompleta}${marcas.length ? ` (${marcas.join(' y ')})` : ''}`));
    });
    return { titulo: 'Comparación con las otras cajas', lineas };
  }

  function explicar(pedido) {
    const r = calcular(pedido);
    if (!r) return null;
    const cliente = CLIENTES[pedido.cliente];
    const esMarraqueta = pedido.pan === 'marraquetas';
    const manual = pedido.modo === 'manual';

    const datos = [
      ['Cliente', `${cliente.nombre} (cajas ${cliente.cajas})`],
      ['Pan', PANES[pedido.pan].nombre],
      ['Cálculo', manual ? 'Manual' : 'Rápido'],
      [manual ? 'Kilos (suma de las filas)' : 'Kilos pedidos', kg(manual ? r.kilos : pedido.kilos)]
    ];
    if (!manual && esMarraqueta) {
      datos.push(['Caja elegida', ETIQUETA[pedido.formato]]);
    }
    if (!manual && pedido.formato === 'gaston') datos.push(['Cajas de 5 kg entremedio', n(pedido.cincos)]);
    if (esMarraqueta && cliente.regla) datos.push(['Regla del cliente', cliente.regla]);
    if (r.latas) datos.push(['Equivalencia', `${textoLatas(r.latas.porCaja)} = ${r.latas.kilosCaja} kg`]);
    datos.push(['Máximo por fila', `${FILA} cajas`]);

    const pasos = [];
    if (manual) {
      pasos.push(pasoManual(pedido, r));
      const operaciones = pasoOperaciones(pedido);
      if (operaciones) pasos.push(operaciones);
    } else {
      pasos.push(pasoTamanos(r));
      if (esMarraqueta && pedido.formato === 'gaston') pasos.push(pasoGaston(pedido, r));
      else pasos.push(pedido.formato === 'mixta' && esMarraqueta ? pasoMezcla(pedido, r) : pasoCajas(pedido, r));
      pasos.push(pasoFilas(r));
    }
    if (esMarraqueta) pasos.push(pasoUnidades(r));
    if (r.latas) pasos.push(pasoLatas(r));
    if (!manual && esMarraqueta && !cliente.formatos) pasos.push(pasoComparacion(pedido));

    const resultado = [
      `${textoCajas(r.cajas)} en total, ${kg(r.kilos)}`,
      `${plural(r.filas.length, 'fila', 'filas')}: ${textoFilas(r)}`
    ];
    r.incompletas.forEach((x) => {
      resultado.push(`Caja incompleta (roja) en la fila ${x.fila + 1}: solo ${kg(x.kilos)}`);
    });
    if (r.marraquetas) {
      resultado.push(`${r.marraquetas.aproximado ? 'Aprox. ' : ''}${n(r.marraquetas.total)} marraquetas`);
    }
    if (r.latas) {
      resultado.push(r.latas.unidadesLata
        ? `Latas: ${textoLatasUnidades(r.latas.unidades, r.latas.unidadesLata)} (${n(r.latas.unidades)} un.)`
        : `Latas: ${textoLatas(r.latas.total)}`);
    }
    if (pedido.pan === 'hallullas') {
      resultado.push(`Referencia de pesaje: al terminar todas las filas, pesar el conjunto y dejarlo en ${kg(PESO_CONTROL_HALLULLAS)}. No cambia el cálculo.`);
    }
    return { datos, pasos, resultado };
  }

  global.Panaderia.explicar = explicar;
})(window);
