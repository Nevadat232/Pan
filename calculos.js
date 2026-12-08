// Reglas de la panadería. Si algo cambia, se edita solo este archivo.
(function (global) {
  'use strict';

  const CAJAS_POR_TORRE = 10;
  const KILOS_CAJA_HALLULLAS = 5;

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
    karen: { nombre: 'Sr. Karen', color: 'verde', cajas: 'verdes', orden: 2 },
    gaston: { nombre: 'Gastón', color: 'gris', cajas: 'grises', orden: 3 },
    daniel: { nombre: 'Daniel Pinto', color: 'rosado', cajas: 'rosadas', orden: 4 }
  };

  // Reparte las marraquetas de una caja en pisos completos y sueltas.
  function repartirCaja(unidades, formato) {
    const porPiso = formato.lateral * 2 + formato.medio;
    const pisos = Math.floor(unidades / porPiso);
    return { unidades, porPiso, pisos, filas: pisos * 3, sueltas: unidades - pisos * porPiso };
  }

  function calcular(pedido) {
    const formato = pedido.pan === 'marraquetas' ? FORMATOS[pedido.formato] : null;
    const kilosCaja = formato ? formato.kilos : KILOS_CAJA_HALLULLAS;

    // Se calcula en gramos para evitar errores con decimales.
    const gramos = Math.round(pedido.kilos * 1000);
    const gramosCaja = kilosCaja * 1000;
    const cajas = Math.ceil(gramos / gramosCaja);
    const cajasLlenas = Math.floor(gramos / gramosCaja);
    const gramosResto = gramos % gramosCaja;

    const resultado = {
      kilosCaja,
      cajas,
      cajasLlenas,
      kilosUltima: gramosResto / 1000, // 0 si todas las cajas van llenas
      torres: Math.floor(cajas / CAJAS_POR_TORRE),
      cajasSueltas: cajas % CAJAS_POR_TORRE,
      marraquetas: null
    };

    if (formato) {
      const llena = repartirCaja(formato.porCaja, formato);
      const parcial = gramosResto
        ? repartirCaja(Math.ceil(gramosResto * formato.porCaja / gramosCaja), formato)
        : null;

      resultado.marraquetas = {
        formato,
        llena,
        parcial,
        total: cajasLlenas * llena.unidades + (parcial ? parcial.unidades : 0),
        filas: cajasLlenas * llena.filas + (parcial ? parcial.filas : 0),
        sueltas: cajasLlenas * llena.sueltas + (parcial ? parcial.sueltas : 0)
      };
    }

    return resultado;
  }

  // Primero tipo de pan, luego color de caja, y al final el más antiguo.
  function comparar(a, b) {
    return PANES[a.pan].orden - PANES[b.pan].orden
      || CLIENTES[a.cliente].orden - CLIENTES[b.cliente].orden
      || a.creado - b.creado;
  }

  global.Panaderia = { CAJAS_POR_TORRE, FORMATOS, PANES, CLIENTES, calcular, comparar };
})(window);
