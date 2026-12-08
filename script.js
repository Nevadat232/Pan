// Interfaz: formulario, comandas y guardado en el navegador.
(function () {
  'use strict';

  const { FORMATOS, PANES, CLIENTES, calcular, comparar } = window.Panaderia;
  const CLAVE = 'panaderia.comandas.v1';
  const KILOS_MAXIMOS = 5000;

  const $ = (id) => document.getElementById(id);
  const formulario = $('formulario');

  let pedidos = cargar();

  // ---------- Guardado ----------

  function esValido(p) {
    return p && typeof p.id === 'string'
      && Object.hasOwn(CLIENTES, p.cliente)
      && Object.hasOwn(PANES, p.pan)
      && Number.isFinite(p.kilos) && p.kilos > 0
      && (p.pan !== 'marraquetas' || Object.hasOwn(FORMATOS, p.formato));
  }

  function avisar(texto) {
    $('aviso').textContent = texto;
    $('aviso').hidden = false;
  }

  function cargar() {
    let texto = null;
    try {
      texto = localStorage.getItem(CLAVE);
      const datos = JSON.parse(texto || '[]');
      if (!Array.isArray(datos)) throw new Error('formato inesperado');
      return datos.filter(esValido);
    } catch (e) {
      // Se conserva una copia antes de que se sobrescriba.
      try { if (texto) localStorage.setItem(CLAVE + '.respaldo', texto); } catch (_) { /* sin almacenamiento */ }
      avisar('No se pudieron leer las comandas guardadas en este navegador.');
      return [];
    }
  }

  function guardar() {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(pedidos));
    } catch (e) {
      avisar('Atención: este navegador no permite guardar. Las comandas se perderán al cerrar la página.');
    }
  }

  // ---------- Textos ----------

  const numero = (n) => n.toLocaleString('es-CL', { maximumFractionDigits: 3 });
  const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
  const textoCajas = (n) => plural(n, 'caja', 'cajas');

  function textoTorres(r) {
    const partes = [];
    if (r.torres) partes.push(plural(r.torres, 'torre', 'torres'));
    if (r.cajasSueltas) partes.push(textoCajas(r.cajasSueltas));
    return partes.join(' + ');
  }

  // ---------- Elementos ----------

  function crear(etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
  }

  function dato(titulo, valor) {
    const caja = crear('div', 'dato');
    caja.append(crear('dt', '', titulo), crear('dd', '', valor));
    return caja;
  }

  // Dibujo de un piso: fila lateral, fila central, fila lateral.
  function dibujoPiso(formato) {
    const dibujo = crear('div', 'piso');
    dibujo.setAttribute('role', 'img');
    dibujo.setAttribute('aria-label',
      `Un piso: ${formato.lateral} a un lado, ${formato.medio} al medio y ${formato.lateral} al otro lado`);
    [formato.lateral, formato.medio, formato.lateral].forEach((cantidad) => {
      const fila = crear('div', 'fila');
      for (let i = 0; i < cantidad; i++) fila.append(crear('span', 'pan'));
      fila.append(crear('b', '', String(cantidad)));
      dibujo.append(fila);
    });
    return dibujo;
  }

  function textoReparto(c) {
    const partes = [];
    if (c.pisos) partes.push(`${plural(c.pisos, 'piso', 'pisos')} (${plural(c.filas, 'fila', 'filas')})`);
    if (c.sueltas) partes.push(`${c.sueltas} más`);
    return partes.join(' + ');
  }

  function detalleMarraquetas(r) {
    const m = r.marraquetas;
    const f = m.formato;
    const bloque = crear('div', 'detalle');
    const texto = crear('div');

    texto.append(crear('p', 'detalle-titulo', `Armado: ${f.lateral} – ${f.medio} – ${f.lateral}`));
    if (r.cajasLlenas) {
      const aprox = f.aproximado ? 'aprox. ' : '';
      texto.append(crear('p', '', `Cada caja llena (${aprox}${m.llena.unidades} un.): ${textoReparto(m.llena)}`));
    }
    if (m.parcial) {
      texto.append(crear('p', 'destacado',
        `Última caja, ${numero(r.kilosUltima)} kg (${m.parcial.unidades} un.): ${textoReparto(m.parcial)}`));
    }
    texto.append(crear('p', 'suave', `Total: ${f.aproximado ? 'aprox. ' : ''}${plural(m.total, 'marraqueta', 'marraquetas')}`));

    bloque.append(dibujoPiso(f), texto);
    return bloque;
  }

  function tarjeta(pedido) {
    const cliente = CLIENTES[pedido.cliente];
    const r = calcular(pedido);
    const el = crear('article', `comanda color-${cliente.color}`);
    el.dataset.id = pedido.id;

    const cabecera = crear('header');
    cabecera.append(crear('h3', '', cliente.nombre), crear('span', 'etiqueta-color', `Cajas ${cliente.cajas}`));

    const pan = crear('p', 'tipo-pan');
    pan.append(crear('strong', '', PANES[pedido.pan].nombre), ` · ${numero(pedido.kilos)} kg · cajas de ${r.kilosCaja} kg`);

    const datos = crear('dl', 'datos');
    datos.append(dato('Cajas', numero(r.cajas)), dato('Torres', textoTorres(r)));
    if (r.marraquetas) {
      const extra = r.marraquetas.sueltas ? ` + ${numero(r.marraquetas.sueltas)} un.` : '';
      datos.append(dato('Filas', numero(r.marraquetas.filas) + extra));
    }

    el.append(cabecera, pan, datos);

    if (r.marraquetas) {
      el.append(detalleMarraquetas(r));
    } else if (r.kilosUltima) {
      el.append(crear('p', 'destacado', `La última caja lleva solo ${numero(r.kilosUltima)} kg`));
    }

    const pie = crear('footer');
    pie.append(crear('span', 'estado', `Estado: ${pedido.lista ? 'Lista' : 'No lista'}`));

    const borrar = crear('button', 'boton boton-borrar', 'Eliminar');
    borrar.type = 'button';
    borrar.dataset.accion = 'eliminar';

    const cambiar = crear('button', pedido.lista ? 'boton' : 'boton boton-principal',
      pedido.lista ? 'Marcar como No lista' : 'Marcar como Lista');
    cambiar.type = 'button';
    cambiar.dataset.accion = 'cambiar';

    pie.append(borrar, cambiar);
    el.append(pie);
    return el;
  }

  function pintarResumen(pendientes) {
    const resumen = $('resumen');
    resumen.replaceChildren();
    Object.entries(PANES).forEach(([clave, pan]) => {
      const lista = pendientes.filter((p) => p.pan === clave);
      if (!lista.length) return;
      const kilos = lista.reduce((s, p) => s + Math.round(p.kilos * 1000), 0) / 1000;
      const cajas = lista.reduce((s, p) => s + calcular(p).cajas, 0);
      resumen.append(crear('p', '', `${pan.nombre}: ${numero(kilos)} kg · ${textoCajas(cajas)}`));
    });
  }

  function pintar() {
    const ordenados = [...pedidos].sort(comparar);
    const pendientes = ordenados.filter((p) => !p.lista);
    const completados = ordenados.filter((p) => p.lista);

    $('num-pendientes').textContent = pendientes.length;
    $('num-completados').textContent = completados.length;
    pintarResumen(pendientes);

    $('pendientes').replaceChildren(...(pendientes.length
      ? pendientes.map(tarjeta)
      : [crear('p', 'vacio', 'No hay pedidos pendientes.')]));
    $('completados').replaceChildren(...(completados.length
      ? completados.map(tarjeta)
      : [crear('p', 'vacio', 'Todavía no hay pedidos completados.')]));
  }

  // ---------- Formulario ----------

  function leerFormulario() {
    const datos = new FormData(formulario);
    return {
      cliente: datos.get('cliente'),
      pan: datos.get('pan'),
      formato: datos.get('formato'),
      kilos: Number($('kilos').value)
    };
  }

  function revisar(p) {
    if (!p.cliente) return 'Elige quién hizo el pedido.';
    if (!p.pan) return 'Elige el tipo de pan.';
    if (p.pan === 'marraquetas' && !p.formato) return 'Elige la caja de 4 o 5 kg.';
    if (!(p.kilos >= 0.5)) return 'Escribe los kilos (mínimo 0,5).';
    if (p.kilos > KILOS_MAXIMOS) return `Revisa los kilos: el máximo es ${numero(KILOS_MAXIMOS)}.`;
    return '';
  }

  function actualizarFormulario() {
    const p = leerFormulario();
    $('campo-formato').hidden = p.pan !== 'marraquetas';
    $('error').textContent = '';

    const listo = p.pan && (p.pan === 'hallullas' || p.formato) && p.kilos >= 0.5 && p.kilos <= KILOS_MAXIMOS;
    if (!listo) {
      $('vista-previa').textContent = '';
      return;
    }
    const r = calcular({ ...p, formato: Number(p.formato) });
    let texto = `${textoCajas(r.cajas)} = ${textoTorres(r)}`;
    if (r.marraquetas) {
      texto += ` · ${plural(r.marraquetas.filas, 'fila', 'filas')}`;
      if (r.marraquetas.sueltas) texto += ` + ${numero(r.marraquetas.sueltas)} un.`;
    }
    if (r.kilosUltima) texto += ` · última caja con ${numero(r.kilosUltima)} kg`;
    $('vista-previa').textContent = texto;
  }

  formulario.addEventListener('input', actualizarFormulario);
  formulario.addEventListener('change', actualizarFormulario);

  formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const p = leerFormulario();
    const error = revisar(p);
    if (error) {
      $('error').textContent = error;
      return;
    }
    pedidos.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      cliente: p.cliente,
      pan: p.pan,
      formato: p.pan === 'marraquetas' ? Number(p.formato) : null,
      kilos: Math.round(p.kilos * 1000) / 1000,
      lista: false,
      creado: Date.now()
    });
    guardar();
    pintar();
    formulario.reset();
    actualizarFormulario();
    $('vista-previa').textContent = `Comanda de ${CLIENTES[p.cliente].nombre} registrada.`;
  });

  // ---------- Botones de las comandas ----------

  document.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-accion]');
    if (!boton) return;
    const id = boton.closest('.comanda').dataset.id;
    const pedido = pedidos.find((p) => p.id === id);
    if (!pedido) return;

    if (boton.dataset.accion === 'cambiar') {
      pedido.lista = !pedido.lista;
    } else {
      const nombre = CLIENTES[pedido.cliente].nombre;
      if (!confirm(`¿Eliminar la comanda de ${nombre} (${numero(pedido.kilos)} kg)?`)) return;
      pedidos = pedidos.filter((p) => p.id !== id);
    }
    guardar();
    pintar();
  });

  // Mantiene al día otras pestañas abiertas en el mismo navegador.
  window.addEventListener('storage', (evento) => {
    if (evento.key === CLAVE || evento.key === null) {
      pedidos = cargar();
      pintar();
    }
  });

  pintar();
  actualizarFormulario();
})();
