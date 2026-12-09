// Interfaz: formulario, comandas y guardado en el navegador.
(function () {
  'use strict';

  const { CAJAS_POR_FILA, FORMATOS, PANES, CLIENTES, calcular, recomendar, proximaHora, comparar } = window.Panaderia;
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
      && (p.pan !== 'marraquetas' || Object.hasOwn(FORMATOS, p.formato)
        || (p.formato === 'mixta' && calcular(p) !== null))
      && Number.isFinite(p.creado);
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

  // Ej.: "9 filas de 5 kg + 1 fila de 4 kg con 9 cajas"
  function textoPila(p) {
    const partes = [];
    if (p.completas) partes.push(`${plural(p.completas, 'fila', 'filas')} de ${p.kilosCaja} kg`);
    if (p.resto) partes.push(`1 fila de ${p.kilosCaja} kg con ${textoCajas(p.resto)}`);
    return partes.join(' + ');
  }

  const textoFilas = (r) => r.pilas.map(textoPila).join(' + ');

  // ---------- Elementos ----------

  function crear(etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
  }

  // Una fila dibujada: 10 espacios, pintados los que llevan caja.
  function dibujoFila(cajas, kilos) {
    const fila = crear('div', 'pila');
    for (let i = 0; i < CAJAS_POR_FILA; i++) fila.append(crear('span', i < cajas ? 'caja' : 'caja hueco'));
    fila.append(crear('b', '', `${kilos} kg`));
    return fila;
  }

  function resumenFilas(r) {
    const bloque = crear('div', 'filas');
    r.pilas.forEach((p) => {
      const grupo = crear('div', 'grupo');
      const titulo = crear('p', 'grupo-titulo');
      if (p.completas) {
        titulo.append(crear('strong', '', plural(p.completas, 'fila', 'filas')), ` de ${p.kilosCaja} kg`);
      }
      if (p.resto) {
        titulo.append(p.completas ? ' + ' : '', crear('strong', '', '1 fila'),
          ` de ${p.kilosCaja} kg con `, crear('strong', '', textoCajas(p.resto)));
      }
      const dibujo = crear('div', 'pilas');
      dibujo.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < p.completas; i++) dibujo.append(dibujoFila(CAJAS_POR_FILA, p.kilosCaja));
      if (p.resto) dibujo.append(dibujoFila(p.resto, p.kilosCaja));
      grupo.append(titulo, dibujo);
      bloque.append(grupo);
    });
    return bloque;
  }

  // Dibujo de un piso dentro de la caja: lado, medio y lado.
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
    if (c.pisos) partes.push(plural(c.pisos, 'piso', 'pisos'));
    if (c.sueltas) partes.push(`${c.sueltas} más`);
    return partes.join(' + ');
  }

  const unidades = (n, aprox) => `${aprox ? 'aprox. ' : ''}${plural(n, 'marraqueta', 'marraquetas')}`;

  function bloqueArmado(formato, titulo, lineas) {
    const bloque = crear('div', 'detalle');
    const texto = crear('div');
    texto.append(crear('p', 'detalle-titulo', titulo), ...lineas.map((l) => crear('p', '', l)));
    bloque.append(dibujoPiso(formato), texto);
    return bloque;
  }

  function detalleCajas(r) {
    const partes = [];
    if (r.marraquetas) {
      r.grupos.forEach((g) => {
        const f = g.formato;
        partes.push(bloqueArmado(f,
          `Caja de ${f.kilos} kg · armado ${f.lateral}-${f.medio}-${f.lateral}`,
          [`Lleva ${unidades(g.caja.unidades, f.aproximado)}`, textoReparto(g.caja)]));
      });
    }
    if (r.parcial) {
      const p = r.parcial;
      const caja = crear('div', 'incompleta');
      caja.append(crear('p', 'detalle-titulo', `Ojo: 1 caja de ${p.kilosCaja} kg va incompleta`));
      let texto = `Poner solo ${numero(p.kilos)} kg`;
      if (r.marraquetas) {
        texto += ` = ${unidades(p.caja.unidades, p.formato.aproximado)} (${textoReparto(p.caja)})`;
      }
      caja.append(crear('p', '', texto));
      partes.push(caja);
    }
    return partes;
  }

  function tarjeta(pedido) {
    const cliente = CLIENTES[pedido.cliente];
    const r = calcular(pedido);
    const el = crear('article', `comanda color-${cliente.color}${pedido.lista ? ' terminada' : ''}`);
    el.dataset.id = pedido.id;

    const cabecera = crear('header');
    cabecera.append(crear('h3', '', cliente.nombre), crear('span', 'etiqueta-color', `Cajas ${cliente.cajas}`));

    const pan = crear('p', 'tipo-pan');
    const formato = pedido.formato === 'mixta' ? 'cajas mixtas (5 y 4 kg)' : `cajas de ${pedido.formato || 5} kg`;
    pan.append(crear('strong', '', PANES[pedido.pan].nombre), ` · ${numero(pedido.kilos)} kg · ${formato}`);

    const reloj = crear('div', 'reloj');
    if (!pedido.lista) {
      reloj.dataset.creado = pedido.creado;
      reloj.dataset.hora = cliente.horaLimite;
      reloj.append(
        crear('span', 'reloj-titulo', `Falta para las ${cliente.horaLimite}:00 a. m.`),
        crear('span', 'reloj-tiempo'),
        crear('span', 'reloj-atraso'));
    }

    el.append(cabecera);
    if (!pedido.lista) el.append(reloj);
    el.append(pan, resumenFilas(r));
    el.append(...detalleCajas(r));
    if (r.marraquetas) {
      const m = r.marraquetas;
      el.append(crear('p', 'total', `Total: ${unidades(m.total, m.aproximado)}`));
    }

    const pie = crear('footer');
    pie.append(crear('span', 'estado', pedido.lista ? '✓ Lista' : 'No lista'));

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

  // ---------- Reloj y contadores ----------

  const dos = (n) => String(n).padStart(2, '0');

  function actualizarRelojes() {
    const ahora = Date.now();
    $('hora-actual').textContent = new Date(ahora).toLocaleString('es-CL',
      { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

    document.querySelectorAll('.reloj').forEach((reloj) => {
      const hora = Number(reloj.dataset.hora);
      const segundos = Math.ceil((proximaHora(ahora, hora) - ahora) / 1000);
      reloj.querySelector('.reloj-tiempo').textContent =
        `${dos(Math.floor(segundos / 3600))}:${dos(Math.floor(segundos / 60) % 60)}:${dos(segundos % 60)}`;

      // Si la primera hora límite ya pasó y sigue pendiente, se avisa.
      const primera = proximaHora(Number(reloj.dataset.creado), hora);
      const atrasada = ahora >= primera;
      reloj.classList.toggle('atrasada', atrasada);
      reloj.classList.toggle('urgente', !atrasada && segundos <= 3600);
      reloj.querySelector('.reloj-atraso').textContent = atrasada
        ? `Atrasada: debía estar lista el ${new Date(primera).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric' })} a las ${hora}:00`
        : '';
    });
  }

  // Se repite justo al cambiar cada segundo del reloj del dispositivo.
  function tic() {
    actualizarRelojes();
    setTimeout(tic, 1000 - (Date.now() % 1000));
  }

  function pintarResumen(pendientes) {
    const resumen = $('resumen');
    resumen.replaceChildren();
    Object.entries(PANES).forEach(([clave, pan]) => {
      const lista = pendientes.filter((p) => p.pan === clave);
      if (!lista.length) return;
      const kilos = lista.reduce((s, p) => s + Math.round(p.kilos * 1000), 0) / 1000;
      const filas = lista.reduce((s, p) => s + calcular(p).filas, 0);
      resumen.append(crear('p', '', `${pan.nombre}: ${numero(kilos)} kg · ${plural(filas, 'fila', 'filas')}`));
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
    actualizarRelojes();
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
    if (p.pan === 'marraquetas' && !p.formato) return 'Elige qué caja se usará.';
    if (!(p.kilos >= 0.5)) return 'Escribe los kilos (mínimo 0,5).';
    if (p.kilos > KILOS_MAXIMOS) return `Revisa los kilos: el máximo es ${numero(KILOS_MAXIMOS)}.`;
    return '';
  }

  const formatoElegido = (valor) => (valor === 'mixta' ? 'mixta' : Number(valor));

  // Muestra en cada opción de caja cómo quedaría el pedido y cuál conviene.
  function actualizarOpciones(kilos, valido) {
    const mejor = valido ? recomendar(kilos) : null;
    [4, 5, 'mixta'].forEach((formato) => {
      const opcion = formulario.querySelector(`input[name="formato"][value="${formato}"]`);
      const label = opcion.closest('label');
      const r = valido ? calcular({ pan: 'marraquetas', formato, kilos }) : null;

      if (formato === 'mixta') {
        label.hidden = !r;
        if (!r) opcion.checked = false;
      }

      let texto = r ? textoFilas(r) : '';
      if (r && r.parcial) texto += ` (1 caja lleva solo ${numero(r.parcial.kilos)} kg)`;
      label.querySelector('small').textContent = texto;
      label.querySelector('em').hidden = formato !== mejor;
    });
  }

  function actualizarFormulario() {
    const kilos = Number($('kilos').value);
    const valido = kilos >= 0.5 && kilos <= KILOS_MAXIMOS;
    const pan = leerFormulario().pan;
    $('campo-formato').hidden = pan !== 'marraquetas';
    $('error').textContent = '';
    actualizarOpciones(kilos, valido);

    const p = leerFormulario();
    const vista = $('vista-previa');
    if (!valido || !p.pan || (p.pan === 'marraquetas' && !p.formato)) {
      vista.textContent = '';
      return;
    }
    const r = calcular({ ...p, formato: formatoElegido(p.formato) });
    let texto = textoFilas(r);
    if (r.parcial) texto += ` · 1 caja incompleta con ${numero(r.parcial.kilos)} kg`;
    if (r.parcial && r.marraquetas) texto += ` (${unidades(r.parcial.caja.unidades, r.parcial.formato.aproximado)})`;
    vista.textContent = texto;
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
      formato: p.pan === 'marraquetas' ? formatoElegido(p.formato) : null,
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
  tic();
  document.addEventListener('visibilitychange', actualizarRelojes);
})();

