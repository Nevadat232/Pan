// Reglas de la panadería. Si algo cambia, se edita solo este archivo.
(function (global) {
  'use strict';

  const CAJAS_POR_FILA = 10; // máximo de cajas en una fila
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
    canuto: { nombre: 'Canuto', color: 'amarillo', cajas: 'amarillas', orden: 1, horaLimite: 5 },
    karen: { nombre: 'Sra. Karen', color: 'verde', cajas: 'verdes', orden: 2, horaLimite: 4 },
    gaston: { nombre: 'Gastón', color: 'gris', cajas: 'grises', orden: 3, horaLimite: 5 },
    daniel: { nombre: 'Daniel Pinto', color: 'rosado', cajas: 'rosadas', orden: 4, horaLimite: 5 }
  };

  // Reparte las marraquetas de una caja en pisos completos y sueltas.
  function repartirCaja(unidades, formato) {
    const porPiso = formato.lateral * 2 + formato.medio;
    const pisos = Math.floor(unidades / porPiso);
    return { unidades, porPiso, pisos, filas: pisos * 3, sueltas: unidades - pisos * porPiso };
  }

  // Para comparar opciones: menos filas, menos filas a medias y menos cajas.
  function esMejor(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] < b[i];
    }
    return false;
  }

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

  function calcular(pedido) {
    // Se calcula en gramos para evitar errores con decimales.
    const gramos = Math.round(pedido.kilos * 1000);
    const esMarraqueta = pedido.pan === 'marraquetas';

    // grupos: cajas llenas de cada tamaño. parcial: la caja incompleta, si hay.
    let grupos;
    let parcial = null;

    if (esMarraqueta && pedido.formato === 'mixta') {
      const mezcla = combinar(gramos / 1000);
      if (!mezcla) return null;
      grupos = [{ kilosCaja: 5, llenas: mezcla.cinco }, { kilosCaja: 4, llenas: mezcla.cuatro }];
    } else {
      const kilosCaja = esMarraqueta ? FORMATOS[pedido.formato].kilos : KILOS_CAJA_HALLULLAS;
      const resto = gramos % (kilosCaja * 1000);
      grupos = [{ kilosCaja, llenas: Math.floor(gramos / (kilosCaja * 1000)) }];
      if (resto) parcial = { kilosCaja, kilos: resto / 1000 };
    }

    const cajas = grupos.reduce((s, g) => s + g.llenas, 0) + (parcial ? 1 : 0);
    const resultado = {
      grupos: grupos.filter((g) => g.llenas),
      parcial,
      cajas,
      pilas: [],
      filas: 0,
      marraquetas: null
    };

    // pilas: las filas de cajas que hay que armar, separadas por tamaño.
    resultado.pilas = grupos.map((g) => {
      const total = g.llenas + (parcial && parcial.kilosCaja === g.kilosCaja ? 1 : 0);
      return { kilosCaja: g.kilosCaja, completas: Math.floor(total / CAJAS_POR_FILA), resto: total % CAJAS_POR_FILA };
    });
    resultado.filas = resultado.pilas.reduce((s, p) => s + p.completas + (p.resto ? 1 : 0), 0);

    if (esMarraqueta) {
      const total = { total: 0, filas: 0, sueltas: 0, aproximado: false };
      const sumar = (caja, veces) => {
        total.total += caja.unidades * veces;
        total.filas += caja.filas * veces;
        total.sueltas += caja.sueltas * veces;
      };
      resultado.grupos.forEach((g) => {
        const formato = FORMATOS[g.kilosCaja];
        g.formato = formato;
        g.caja = repartirCaja(formato.porCaja, formato);
        total.aproximado = total.aproximado || formato.aproximado;
        sumar(g.caja, g.llenas);
      });
      if (parcial) {
        const formato = FORMATOS[parcial.kilosCaja];
        parcial.formato = formato;
        parcial.caja = repartirCaja(Math.ceil(parcial.kilos * formato.porCaja / formato.kilos), formato);
        total.aproximado = total.aproximado || formato.aproximado;
        sumar(parcial.caja, 1);
      }
      resultado.marraquetas = total;
    }

    return resultado;
  }

  // Mejor opción: primero peso exacto en cajas llenas; luego la que menos filas
  // arma y menos cajas obliga a contar. Si empatan, un solo tamaño.
  function recomendar(kilos) {
    const opciones = [5, 4, 'mixta']
      .map((formato) => ({ formato, r: calcular({ pan: 'marraquetas', formato, kilos }) }))
      .filter((o) => o.r);
    const nota = (r) => [r.parcial ? 1 : 0, ...puntaje(r.grupos.map((g) => g.llenas + (r.parcial ? 1 : 0)))];
    return opciones.reduce((mejor, o) => (esMejor(nota(o.r), nota(mejor.r)) ? o : mejor)).formato;
  }

  // Próxima vez que el reloj del dispositivo marque esa hora, después de "desde".
  function proximaHora(desde, hora) {
    const limite = new Date(desde);
    limite.setHours(hora, 0, 0, 0);
    if (limite.getTime() <= desde) {
      limite.setDate(limite.getDate() + 1);
      limite.setHours(hora, 0, 0, 0);
    }
    return limite.getTime();
  }

  // Primero tipo de pan, luego color de caja, y al final el más antiguo.
  function comparar(a, b) {
    return PANES[a.pan].orden - PANES[b.pan].orden
      || CLIENTES[a.cliente].orden - CLIENTES[b.cliente].orden
      || a.creado - b.creado;
  }

  global.Panaderia = { CAJAS_POR_FILA, FORMATOS, PANES, CLIENTES, calcular, recomendar, proximaHora, comparar };
})(window);

