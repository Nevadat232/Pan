// Interfaz: formulario, comandas, explicación y guardado en el navegador.
(function () {
  'use strict';

  const {
    CAJAS_POR_FILA, PESO_CONTROL_HALLULLAS, FORMATOS, PANES, CLIENTES,
    numero, plural, textoCajas, textoFilas, textoLatas, textoLatasUnidades, agruparFilas, kilosFila,
    formatosPermitidos, calcular, recomendar, comparar,
    evaluar, formatearOperacion, formatoResultado, explicar
  } = window.Panaderia;

  const CLAVE = 'panaderia.comandas.v1';
  const KILOS_MAXIMOS = 5000;
  const MAX_FILAS_MANUAL = 500;
  const RETRASO_MOVER = 420; // ms que se ve la comanda antes de pasar a otra sección

  const $ = (id) => document.getElementById(id);
  const formulario = $('formulario');
  const sinAnimacion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let pedidos = cargar();
  let animar = null;       // comanda que entra con animación
  let manualGrupos = [];   // filas definidas a mano para la comanda en preparación
  let historial = [];      // operaciones hechas en la calculadora
  let campoActivo = 'm-cajas';

  // ---------- Guardado ----------

  function esValido(p) {
    if (!(p && typeof p.id === 'string'
      && Object.hasOwn(CLIENTES, p.cliente)
      && Object.hasOwn(PANES, p.pan)
      && Number.isFinite(p.kilos) && p.kilos > 0
      && Number.isFinite(p.creado))) return false;
    if (p.modo === 'manual') return calcular(p) !== null;
    return p.pan !== 'marraquetas'
      || Object.hasOwn(FORMATOS, p.formato)
      || ((p.formato === 'mixta' || p.formato === 'gaston') && calcular(p) !== null);
  }

  // Deja "hechas" (filas terminadas) y "lista" coherentes entre sí. También
  // adapta las comandas guardadas con versiones anteriores, que no tenían filas marcadas.
  function normalizar(p) {
    const total = calcular(p).filas.length;
    let hechas = Array.isArray(p.hechas)
      ? p.hechas.filter((i) => Number.isInteger(i) && i >= 0 && i < total)
      : null;
    if (!hechas) hechas = p.lista ? [...Array(total).keys()] : [];
    p.hechas = [...new Set(hechas)].sort((a, b) => a - b);
    p.lista = p.hechas.length === total;
    return p;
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
      return datos.filter(esValido).map(normalizar);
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

  // ---------- Elementos ----------

  function crear(etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
  }

  function boton(clase, texto, accion) {
    const b = crear('button', clase, texto);
    b.type = 'button';
    if (accion) b.dataset.accion = accion;
    return b;
  }

  // Icono del pan (dibujado en index.html, se elige solo según el tipo de pan).
  const SVG = 'http://www.w3.org/2000/svg';
  function iconoPan(pan, clase = 'icono-pan') {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', clase);
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', `#pan-${pan}`);
    svg.append(use);
    return svg;
  }

  // Latas en texto: rosita en latas + unidades; coliza y bollos en latas.
  function textoLatasTotal(L) {
    return L.unidadesLata ? textoLatasUnidades(L.unidades, L.unidadesLata) : textoLatas(L.total);
  }
  function textoLatasIncompleta(x, L) {
    return L.unidadesLata ? textoLatasUnidades(x.unidades, L.unidadesLata) : textoLatas(x.latas);
  }

  const unidades = (n, aprox) => `${aprox ? 'aprox. ' : ''}${plural(n, 'marraqueta', 'marraquetas')}`;

  function textoReparto(c) {
    const partes = [];
    if (c.pisos) partes.push(plural(c.pisos, 'piso', 'pisos'));
    if (c.sueltas) partes.push(`${c.sueltas} más`);
    return partes.join(' + ');
  }

  // Dibujo de un piso dentro de la caja: lado, medio y lado.
  function dibujoPiso(formato) {
    const dibujo = crear('div', 'piso');
    dibujo.setAttribute('role', 'img');
    dibujo.setAttribute('aria-label',
      `Un piso: ${formato.lateral} a un lado, ${formato.medio} al medio y ${formato.lateral} al otro lado`);
    [formato.lateral, formato.medio, formato.lateral].forEach((cantidad) => {
      const fila = crear('div', 'fila-pan');
      for (let i = 0; i < cantidad; i++) fila.append(crear('span', 'pan'));
      fila.append(crear('b', '', String(cantidad)));
      dibujo.append(fila);
    });
    return dibujo;
  }

  function detalleArmado(r) {
    const tamanos = r.tamanos.filter((t) => t.llenas > 0);
    if (!tamanos.length) return null;
    const det = crear('details', 'armado');
    det.append(crear('summary', '', 'Cómo armar cada caja'));
    tamanos.forEach((t) => {
      const f = t.formato;
      const bloque = crear('div', 'armado-tipo');
      const texto = crear('div');
      texto.append(
        crear('p', 'armado-titulo', `Caja de ${f.kilos} kg · armado ${f.lateral}-${f.medio}-${f.lateral}`),
        crear('p', '', `Lleva ${unidades(f.porCaja, f.aproximado)}`),
        crear('p', '', textoReparto(t.caja)));
      bloque.append(dibujoPiso(f), texto);
      det.append(bloque);
    });
    return det;
  }

  // ---------- Filas de cajas ----------

  function etiquetaFila(r, i, hecha) {
    const f = r.filas[i];
    const inc = f.incompleta != null ? `, una caja incompleta con ${numero(f.incompleta)} kg` : '';
    return `Fila ${i + 1}: ${textoCajas(f.cajas)} de ${f.kilosCaja} kg${inc}. ${hecha ? 'Terminada' : 'Pendiente'}`;
  }

  function botonFila(r, i, hecha) {
    const f = r.filas[i];
    const b = crear('button', 'fila');
    b.type = 'button';
    b.dataset.accion = 'fila';
    b.dataset.fila = String(i);
    b.setAttribute('aria-pressed', String(hecha));
    b.setAttribute('aria-label', etiquetaFila(r, i, hecha));

    const cuerpo = crear('span', 'fila-cuerpo');
    const pila = crear('span', 'pila-cajas');
    for (let k = 0; k < CAJAS_POR_FILA; k++) {
      let clase = 'caja vacia';
      if (k < f.cajas) clase = f.incompleta != null && k === f.cajas - 1 ? 'caja incompleta' : 'caja';
      pila.append(crear('span', clase));
    }
    cuerpo.append(crear('span', 'fila-num', String(i + 1)), pila, crear('span', 'fila-kg', `${f.kilosCaja} kg`));
    if (f.incompleta != null) cuerpo.append(crear('span', 'fila-kg-inc', `${numero(f.incompleta)} kg`));

    b.append(cuerpo, crear('span', 'fila-ok', '✓'));
    return b;
  }

  function bloqueFilas(r, hechas) {
    const bloque = crear('div', 'filas');
    agruparFilas(r.filas).forEach((g) => {
      const grupo = crear('div', 'grupo');
      const titulo = crear('p', 'grupo-titulo');
      const partes = [];
      if (g.completas) {
        const frag = document.createDocumentFragment();
        frag.append(crear('strong', '', plural(g.completas, 'fila', 'filas')), ` de ${g.kilosCaja} kg`);
        partes.push(frag);
      }
      g.restos.forEach((c) => {
        const frag = document.createDocumentFragment();
        frag.append(crear('strong', '', '1 fila'), ` de ${g.kilosCaja} kg con `, crear('strong', '', textoCajas(c)));
        partes.push(frag);
      });
      partes.forEach((p, i) => {
        if (i) titulo.append(' + ');
        titulo.append(p);
      });

      const pilas = crear('div', 'pilas');
      g.indices.forEach((i) => pilas.append(botonFila(r, i, hechas.has(i))));
      grupo.append(titulo, pilas);
      bloque.append(grupo);
    });
    return bloque;
  }

  function notaIncompletas(r) {
    if (!r.incompletas.length) return null;
    const nota = crear('div', 'nota-roja');
    nota.append(crear('strong', '', r.incompletas.length === 1 ? 'Caja incompleta' : `${r.incompletas.length} cajas incompletas`));
    r.incompletas.slice(0, 4).forEach((x) => {
      // Lo que hay que poner, grande y directo: latas, marraquetas o kilos.
      const poner = crear('p', 'poner');
      poner.append(crear('span', 'poner-etiqueta', `Fila ${x.fila + 1} · poner`));
      if (r.latas) {
        poner.append(crear('strong', 'poner-cantidad', textoLatasIncompleta(x, r.latas)));
        poner.append(crear('span', 'poner-kilos', `= ${numero(x.kilos)} kg`));
      } else if (r.marraquetas) {
        poner.append(crear('strong', 'poner-cantidad', unidades(x.caja.unidades, x.formato.aproximado)));
        poner.append(crear('span', 'poner-kilos', `= ${numero(x.kilos)} kg`));
      } else {
        poner.append(crear('strong', 'poner-cantidad', `${numero(x.kilos)} kg`));
      }
      nota.append(poner);
      let detalle = `En una caja de ${x.kilosCaja} kg`;
      if (r.marraquetas) detalle += `: ${textoReparto(x.caja)}`;
      if (r.latas && r.latas.unidadesLata) detalle += ` (${numero(x.unidades)} un.)`;
      nota.append(crear('p', 'poner-detalle', detalle));
    });
    if (r.incompletas.length > 4) nota.append(crear('p', '', `y ${r.incompletas.length - 4} más (ver el «?»)`));
    if (r.latas) nota.append(crear('p', 'poner-detalle', `1 lata = ${textoKilosLata(r.latas)}`));
    return nota;
  }

  // Cuántos kilos tiene una lata de ese pan (ej.: amasado 2 kg; bollos aprox. 1,67 kg).
  function textoKilosLata(L) {
    const exacto = L.kilosCaja / L.porCaja;
    const redondo = Math.round(exacto * 100) / 100;
    return `${redondo === exacto ? '' : 'aprox. '}${numero(redondo)} kg${L.unidadesLata ? ` (${L.unidadesLata} un.)` : ''}`;
  }

  // ---------- Comandas ----------

  function textoAvance(hechas, total) {
    return `${hechas} de ${plural(total, 'fila', 'filas')} terminadas`;
  }

  function pintarAvance(avance, hechas, total) {
    avance.querySelector('.avance-texto').textContent = textoAvance(hechas, total);
    avance.querySelector('.avance-relleno').style.width = `${total ? (hechas / total) * 100 : 0}%`;
  }

  function tarjeta(pedido) {
    const cliente = CLIENTES[pedido.cliente];
    const r = calcular(pedido);
    const hechas = new Set(pedido.hechas);
    const el = crear('article',
      `comanda color-${cliente.color}${pedido.lista ? ' terminada' : ''}${pedido.id === animar ? ' entra' : ''}`);
    el.dataset.id = pedido.id;

    const cabecera = crear('header');
    const quien = crear('div', 'quien');
    quien.append(crear('h3', '', cliente.nombre), crear('span', 'etiqueta-color', `Cajas ${cliente.cajas}`));
    const ayuda = boton('boton-ayuda', '?', 'explicar');
    ayuda.setAttribute('aria-label', 'Explicar cómo se calculó esta comanda');
    ayuda.title = 'Cómo se calculó';
    cabecera.append(quien, ayuda);

    const cuerpo = crear('div', 'cuerpo');

    let formato = `cajas de ${pedido.formato || (PANES[pedido.pan].kilosCaja || 5)} kg`;
    if (pedido.modo === 'manual') formato = 'filas armadas a mano';
    else if (pedido.formato === 'mixta') formato = 'cajas mixtas (5 y 4 kg)';
    else if (pedido.formato === 'gaston') formato = 'cajas de 4 kg';
    const pan = crear('div', 'tipo-pan');
    const ficha = crear('span', 'ficha-pan');
    ficha.append(iconoPan(pedido.pan));
    const textoPan = crear('div', 'tipo-pan-texto');
    const nombrePan = crear('p', 'tipo-pan-nombre');
    nombrePan.append(crear('strong', '', PANES[pedido.pan].nombre));
    if (pedido.modo === 'manual') nombrePan.append(crear('span', 'chip', 'Manual'));
    if (pedido.formato === 'gaston') {
      nombrePan.append(crear('span', 'chip chip-regla', `${plural(pedido.cincos, 'caja', 'cajas')} de 5 kg entremedio`));
    }
    textoPan.append(nombrePan, crear('p', 'tipo-pan-detalle', `${numero(r.kilos)} kg · ${formato}`));
    pan.append(ficha, textoPan);

    const avance = crear('div', 'avance');
    const barra = crear('span', 'avance-barra');
    barra.append(crear('i', 'avance-relleno'));
    avance.append(crear('span', 'avance-texto'), barra);
    pintarAvance(avance, hechas.size, r.filas.length);

    cuerpo.append(pan, avance, bloqueFilas(r, hechas));

    const nota = notaIncompletas(r);
    if (nota) cuerpo.append(nota);
    if (r.marraquetas) {
      const armado = detalleArmado(r);
      if (armado) cuerpo.append(armado);
      cuerpo.append(crear('p', 'total', `Total: ${unidades(r.marraquetas.total, r.marraquetas.aproximado)}`));
    }
    if (r.latas) {
      const L = r.latas;
      const latas = crear('div', 'latas');
      const total = crear('p', 'latas-total');
      total.append(crear('strong', '', textoLatasTotal(L)));
      if (L.unidadesLata) total.append(crear('span', '', ` · ${numero(L.unidades)} un.`));
      const porCaja = L.unidadesLata
        ? `${textoLatasUnidades(Math.round(L.porCaja * L.unidadesLata), L.unidadesLata)} por caja de ${L.kilosCaja} kg`
        : `${textoLatas(L.porCaja)} por caja de ${L.kilosCaja} kg`;
      latas.append(total, crear('p', 'latas-caja', porCaja));
      cuerpo.append(latas);
    }
    if (pedido.pan === 'hallullas') {
      const control = crear('p', 'control');
      control.append('Pesaje final: al terminar las filas, pesar el conjunto y dejarlo en ',
        crear('strong', '', `${numero(PESO_CONTROL_HALLULLAS)} kg`), '.');
      cuerpo.append(control);
    }

    const pie = crear('footer');
    const estado = crear('span', `estado${pedido.lista ? ' estado-lista' : ''}`, pedido.lista ? '✓ Lista' : 'No lista');
    const borrar = boton('boton boton-borrar', 'Eliminar', 'eliminar');
    const cambiar = boton(pedido.lista ? 'boton' : 'boton boton-principal',
      pedido.lista ? 'Marcar como No lista' : 'Marcar como Lista', 'cambiar');
    pie.append(estado, borrar, cambiar);

    el.append(cabecera, cuerpo, pie);
    return el;
  }

  // Actualiza una comanda sin volver a dibujarla (así no se pierde el foco ni se repite la animación).
  function refrescar(el, pedido) {
    const r = calcular(pedido);
    const hechas = new Set(pedido.hechas);
    el.classList.toggle('terminada', pedido.lista);
    el.querySelectorAll('.fila').forEach((b) => {
      const i = Number(b.dataset.fila);
      b.setAttribute('aria-pressed', String(hechas.has(i)));
      b.setAttribute('aria-label', etiquetaFila(r, i, hechas.has(i)));
    });
    pintarAvance(el.querySelector('.avance'), hechas.size, r.filas.length);
    const estado = el.querySelector('.estado');
    estado.textContent = pedido.lista ? '✓ Lista' : 'No lista';
    estado.classList.toggle('estado-lista', pedido.lista);
    const cambiar = el.querySelector('[data-accion="cambiar"]');
    cambiar.textContent = pedido.lista ? 'Marcar como No lista' : 'Marcar como Lista';
    cambiar.className = pedido.lista ? 'boton' : 'boton boton-principal';
  }

  // La comanda se desvanece un instante y luego aparece en su nueva sección.
  function moverTarjeta(el, id) {
    el.classList.add('saliendo');
    setTimeout(() => {
      animar = id;
      pintar();
    }, sinAnimacion() ? 0 : RETRASO_MOVER);
  }

  function cambiarFila(pedido, i) {
    const total = calcular(pedido).filas.length;
    const hechas = new Set(pedido.hechas);
    if (hechas.has(i)) hechas.delete(i);
    else hechas.add(i);
    pedido.hechas = [...hechas].sort((a, b) => a - b);
    pedido.lista = pedido.hechas.length === total; // todas marcadas = comanda lista
  }

  function marcarLista(pedido, lista) {
    const total = calcular(pedido).filas.length;
    pedido.hechas = lista ? [...Array(total).keys()] : [];
    pedido.lista = lista;
  }

  function pintarResumen(pendientes) {
    const resumen = $('resumen');
    resumen.replaceChildren();
    Object.entries(PANES).forEach(([clave, pan]) => {
      const lista = pendientes.filter((p) => p.pan === clave);
      if (!lista.length) return;
      const kilos = lista.reduce((s, p) => s + Math.round(calcular(p).kilos * 1000), 0) / 1000;
      const faltan = lista.reduce((s, p) => s + calcular(p).filas.length - p.hechas.length, 0);
      const item = crear('p', 'resumen-item');
      item.append(iconoPan(clave, 'icono-pan icono-mini'), crear('strong', '', pan.nombre),
        crear('span', '', `${numero(kilos)} kg · ${plural(faltan, 'fila', 'filas')} por hacer`));
      resumen.append(item);
    });
  }

  // Cambia un contador con un pequeño salto cuando el número cambia.
  function contar(el, n) {
    if (el.textContent === String(n)) return;
    el.textContent = n;
    el.classList.remove('salta');
    void el.offsetWidth; // reinicia la animación
    el.classList.add('salta');
  }

  function pintar() {
    const ordenados = [...pedidos].sort(comparar);
    const pendientes = ordenados.filter((p) => !p.lista);
    const completados = ordenados.filter((p) => p.lista);

    contar($('num-pendientes'), pendientes.length);
    contar($('num-completados'), completados.length);
    pintarResumen(pendientes);

    $('pendientes').replaceChildren(...(pendientes.length
      ? pendientes.map(tarjeta)
      : [crear('p', 'vacio', 'No hay pedidos pendientes.')]));
    $('completados').replaceChildren(...(completados.length
      ? completados.map(tarjeta)
      : [crear('p', 'vacio', 'Todavía no hay pedidos completados.')]));
    animar = null;
  }

  // ---------- Explicación (?) ----------

  const dialogo = $('dialogo');

  function abrirExplicacion(pedido) {
    const ex = explicar(pedido);
    if (!ex) return;
    const cuerpo = $('dialogo-cuerpo');
    cuerpo.replaceChildren();
    $('dialogo-titulo').textContent = `Cómo se calculó · ${CLIENTES[pedido.cliente].nombre}`;

    const datos = crear('section', 'ex-seccion');
    datos.append(crear('h3', '', 'Datos usados'));
    const dl = crear('dl', 'ex-datos');
    ex.datos.forEach(([k, v]) => {
      const par = crear('div');
      par.append(crear('dt', '', k), crear('dd', '', v));
      dl.append(par);
    });
    datos.append(dl);

    const pasos = crear('section', 'ex-seccion');
    pasos.append(crear('h3', '', 'Paso a paso'));
    const lista = crear('ol', 'ex-pasos');
    ex.pasos.forEach((paso) => {
      const li = crear('li');
      li.append(crear('h4', '', paso.titulo));
      paso.lineas.forEach((l) => li.append(crear('p', l.op ? 'ex-op' : 'ex-txt', l.texto)));
      lista.append(li);
    });
    pasos.append(lista);

    const final = crear('section', 'ex-resultado');
    final.append(crear('h3', '', 'Resultado final'));
    ex.resultado.forEach((t) => final.append(crear('p', '', t)));

    cuerpo.append(datos, pasos, final);
    cuerpo.scrollTop = 0;
    dialogo.showModal();
  }

  $('dialogo-cerrar').addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('click', (evento) => {
    if (evento.target === dialogo) dialogo.close(); // clic en el fondo
  });

  // ---------- Botones de las comandas ----------

  document.addEventListener('click', (evento) => {
    const btn = evento.target.closest('.comanda [data-accion]');
    if (!btn) return;
    const el = btn.closest('.comanda');
    const pedido = pedidos.find((p) => p.id === el.dataset.id);
    if (!pedido) return;
    const antes = pedido.lista;

    switch (btn.dataset.accion) {
      case 'fila':
        cambiarFila(pedido, Number(btn.dataset.fila));
        guardar();
        refrescar(el, pedido);
        if (pedido.lista !== antes) moverTarjeta(el, pedido.id);
        else pintarResumen(pedidos.filter((p) => !p.lista).sort(comparar));
        break;
      case 'cambiar':
        marcarLista(pedido, !pedido.lista);
        guardar();
        refrescar(el, pedido);
        moverTarjeta(el, pedido.id);
        break;
      case 'explicar':
        abrirExplicacion(pedido);
        break;
      case 'eliminar': {
        const nombre = CLIENTES[pedido.cliente].nombre;
        if (!confirm(`¿Eliminar la comanda de ${nombre} (${numero(calcular(pedido).kilos)} kg)?`)) return;
        pedidos = pedidos.filter((p) => p.id !== pedido.id);
        guardar();
        pintar();
        break;
      }
    }
  });

  // ---------- Formulario: cálculo rápido ----------

  function leerFormulario() {
    const datos = new FormData(formulario);
    return {
      cliente: datos.get('cliente'),
      pan: datos.get('pan'),
      modo: datos.get('modo') || 'rapido',
      formato: datos.get('formato'),
      cincos: Number($('cincos').value || 0),
      kilos: Number($('kilos').value)
    };
  }

  const formatoElegido = (valor) => (valor === 'mixta' || valor === 'gaston' ? valor : Number(valor));

  // Muestra en cada opción de caja cómo quedaría el pedido y cuál conviene.
  function actualizarOpciones(kilos, valido, cliente, cincos) {
    // Algunos clientes tienen su propia caja (Gastón: 4 kg con las de 5 kg que él pida entremedio).
    const permitidos = formatosPermitidos(cliente, 'marraquetas');
    const fija = permitidos.length === 1 ? permitidos[0] : null;
    const regla = CLIENTES[cliente] && CLIENTES[cliente].regla;
    $('regla-cliente').hidden = !regla;
    $('regla-cliente').textContent = regla ? `${CLIENTES[cliente].nombre}: ${regla}` : '';
    $('campo-cincos').hidden = !permitidos.includes('gaston');

    const mejor = fija || (valido ? recomendar(kilos) : null);
    [4, 5, 'mixta', 'gaston'].forEach((formato) => {
      const opcion = formulario.querySelector(`input[name="formato"][value="${formato}"]`);
      const label = opcion.closest('label');
      const r = valido ? calcular({ pan: 'marraquetas', formato, kilos, cincos }) : null;
      const permitido = permitidos.includes(formato);

      if (formato === 'gaston') {
        label.hidden = !permitido;
        opcion.checked = permitido;
      } else if (formato === 'mixta') {
        label.hidden = !r || !permitido;
        if (!r || !permitido) opcion.checked = false;
      } else {
        label.hidden = !permitido;
        if (!permitido) opcion.checked = false;
        if (formato === fija) opcion.checked = true;
      }

      let texto = r ? textoFilas(r) : '';
      if (r && r.incompletas.length) texto += ` (1 caja lleva solo ${numero(r.incompletas[0].kilos)} kg)`;
      label.querySelector('small').textContent = texto;
      label.querySelector('em').hidden = formato !== mejor || formato === fija;
    });
  }

  function vistaRapida(p, kilos, valido) {
    const vista = $('vista-previa');
    if (!valido || !p.pan || (p.pan === 'marraquetas' && !p.formato)) {
      vista.textContent = '';
      return;
    }
    const r = calcular({ pan: p.pan, formato: formatoElegido(p.formato), kilos, cincos: p.cincos });
    if (!r) {
      vista.textContent = '';
      return;
    }
    let texto = `${plural(r.filas.length, 'fila', 'filas')}: ${textoFilas(r)}`;
    if (r.incompletas.length) {
      texto += ` · 1 caja incompleta con ${numero(r.incompletas[0].kilos)} kg`;
      if (r.marraquetas) texto += ` (${unidades(r.incompletas[0].caja.unidades, r.incompletas[0].formato.aproximado)})`;
      if (r.latas) texto += ` → poner ${textoLatasIncompleta(r.incompletas[0], r.latas)}`;
    }
    if (r.latas) texto += ` · ${textoLatasTotal(r.latas)} en total`;
    vista.textContent = texto;
  }

  // ---------- Formulario: cálculo manual ----------

  const NOMBRES_CAMPO = { 'm-cajas': 'Cajas por fila', 'm-veces': 'Filas iguales', 'm-inc-kilos': 'Kilos de la caja incompleta' };
  const expr = $('calc-expr');
  const salida = $('calc-res');

  function vistaCalculadora() {
    const texto = expr.value.trim();
    salida.classList.remove('calc-error');
    if (!texto) {
      salida.textContent = '0';
      return;
    }
    const r = evaluar(texto);
    salida.textContent = r.ok ? formatoResultado(r.valor) : '…';
  }

  // Calcula, guarda la operación en el historial y deja el resultado para seguir operando.
  function igual() {
    const texto = expr.value.trim();
    if (!texto) return null;
    const r = evaluar(texto);
    if (!r.ok) {
      salida.textContent = r.error;
      salida.classList.add('calc-error');
      return null;
    }
    if (/[+\-−–×÷*/xX]/.test(texto.replace(/^[-−]/, ''))) {
      historial.push(`${formatearOperacion(texto)} = ${formatoResultado(r.valor)}`);
      if (historial.length > 30) historial.shift();
      pintarHistorial();
    }
    expr.value = String(r.valor).replace('.', ',');
    vistaCalculadora();
    return r.valor;
  }

  function pintarHistorial() {
    $('calc-historial').replaceChildren(...historial.slice(-4).reverse().map((h) => crear('li', '', h)));
  }

  function usarResultado() {
    const valor = igual();
    if (valor === null) return;
    if (campoActivo === 'm-inc-kilos') $('m-inc').checked = true;
    const campo = $(campoActivo);
    campo.value = String(valor);
    actualizarFormulario();
    campo.focus();
  }

  const kilosGrupo = (g) => Math.round(kilosFila(g) * g.veces * 1000) / 1000;

  function pintarManual() {
    const lista = $('m-lista');
    lista.replaceChildren();
    manualGrupos.forEach((g, i) => {
      const li = crear('li');
      let texto = `${plural(g.veces, 'fila', 'filas')} · ${textoCajas(g.cajas)} de ${g.kilosCaja} kg`;
      if (g.incompleta != null) texto += ` (1 incompleta: ${numero(g.incompleta)} kg)`;
      const detalle = crear('span', 'lista-texto');
      detalle.append(crear('strong', '', texto), crear('small', '', `= ${numero(kilosGrupo(g))} kg`));
      const quitar = boton('quitar', '✕');
      quitar.dataset.quitar = String(i);
      quitar.setAttribute('aria-label', `Quitar el grupo ${i + 1}`);
      li.append(detalle, quitar);
      lista.append(li);
    });
  }

  function pedidoManual(p) {
    return { pan: p.pan, modo: 'manual', manual: { grupos: manualGrupos } };
  }

  function actualizarManual(p) {
    const fp = formatosPermitidos(p.cliente, p.pan);
    const permitidos = fp.includes('gaston') ? [4, 5] : fp.filter((f) => f !== 'mixta');
    formulario.querySelectorAll('input[name="m-kc"]').forEach((input) => {
      const ok = permitidos.includes(Number(input.value));
      input.closest('label').hidden = !ok;
      if (!ok) input.checked = false;
    });
    if (!formulario.querySelector('input[name="m-kc"]:checked')) {
      formulario.querySelector('input[name="m-kc"][value="5"]').checked = true;
    }
    manualGrupos = manualGrupos.filter((g) => permitidos.includes(g.kilosCaja));

    $('m-inc-campo').hidden = !$('m-inc').checked;
    $('calc-usar').textContent = `Usar resultado en «${NOMBRES_CAMPO[campoActivo]}»`;
    pintarManual();

    const vista = $('vista-previa');
    const r = manualGrupos.length ? calcular(pedidoManual(p)) : null;
    vista.textContent = r
      ? `Total: ${numero(r.kilos)} kg · ${plural(r.filas.length, 'fila', 'filas')} · ${textoCajas(r.cajas)}`
      : '';
  }

  function agregarFila() {
    const error = $('m-error');
    error.textContent = '';
    const cajas = Number($('m-cajas').value);
    const veces = Number($('m-veces').value);
    const kilosCaja = Number(formulario.querySelector('input[name="m-kc"]:checked').value);
    const usaIncompleta = $('m-inc').checked;
    const incompleta = usaIncompleta ? Number($('m-inc-kilos').value) : null;

    if (!Number.isInteger(cajas) || cajas < 1 || cajas > CAJAS_POR_FILA) {
      error.textContent = `Las cajas por fila deben ser un número entero de 1 a ${CAJAS_POR_FILA}.`;
      return;
    }
    if (!Number.isInteger(veces) || veces < 1) {
      error.textContent = 'Escribe cuántas filas iguales son (mínimo 1).';
      return;
    }
    if (usaIncompleta && !(incompleta > 0 && incompleta < kilosCaja)) {
      error.textContent = `Los kilos de la caja incompleta deben ser mayores que 0 y menores que ${kilosCaja}.`;
      return;
    }
    const total = manualGrupos.reduce((s, g) => s + g.veces, 0) + veces;
    if (total > MAX_FILAS_MANUAL) {
      error.textContent = `El máximo es ${MAX_FILAS_MANUAL} filas por comanda.`;
      return;
    }

    manualGrupos.push({ veces, cajas, kilosCaja, incompleta });
    $('m-cajas').value = '';
    $('m-veces').value = '1';
    $('m-inc').checked = false;
    $('m-inc-kilos').value = '';
    campoActivo = 'm-cajas';
    actualizarFormulario();
    $('m-cajas').focus();
  }

  $('m-agregar').addEventListener('click', agregarFila);
  $('m-lista').addEventListener('click', (evento) => {
    const b = evento.target.closest('[data-quitar]');
    if (!b) return;
    manualGrupos.splice(Number(b.dataset.quitar), 1);
    actualizarFormulario();
  });

  $('teclado').addEventListener('click', (evento) => {
    const tecla = evento.target.closest('[data-tecla]');
    if (!tecla) return;
    const t = tecla.dataset.tecla;
    if (t === '=') {
      igual(); // muestra el resultado o el aviso de error por sí misma
      return;
    }
    if (t === 'C') expr.value = '';
    else if (t === '<') expr.value = expr.value.slice(0, -1);
    else expr.value += t;
    vistaCalculadora();
  });
  expr.addEventListener('input', vistaCalculadora);
  $('calc-usar').addEventListener('click', usarResultado);

  formulario.addEventListener('focusin', (evento) => {
    if (NOMBRES_CAMPO[evento.target.id]) {
      campoActivo = evento.target.id;
      $('calc-usar').textContent = `Usar resultado en «${NOMBRES_CAMPO[campoActivo]}»`;
    }
  });

  // Enter no debe registrar la comanda por accidente mientras se arman filas.
  formulario.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Enter' || evento.target.tagName === 'BUTTON') return;
    if (evento.target.id === 'calc-expr') {
      evento.preventDefault();
      igual();
    } else if (evento.target.closest('#bloque-manual')) {
      evento.preventDefault();
      if (evento.target.matches('input[type="number"]')) agregarFila();
    }
  });

  // ---------- Formulario: general ----------

  function actualizarFormulario() {
    const p = leerFormulario();
    const listo = Boolean(p.cliente && p.pan);
    const manual = p.modo === 'manual';

    $('campo-modo').hidden = !listo;
    $('bloque-rapido').hidden = !listo || manual;
    $('bloque-manual').hidden = !listo || !manual;
    $('campo-formato').hidden = p.pan !== 'marraquetas';
    $('error').textContent = '';

    const kilos = p.kilos;
    const valido = kilos >= 0.5 && kilos <= KILOS_MAXIMOS;
    actualizarOpciones(kilos, valido, p.cliente, p.cincos);

    if (listo && manual) actualizarManual(p);
    else vistaRapida(p, kilos, valido);
  }

  function revisar(p) {
    if (!p.cliente) return 'Elige quién hizo el pedido.';
    if (!p.pan) return 'Elige el tipo de pan.';
    if (p.modo === 'manual') {
      if (!manualGrupos.length) return 'Agrega al menos una fila.';
      const r = calcular(pedidoManual(p));
      if (!r) return 'Revisa las filas que agregaste.';
      if (r.kilos > KILOS_MAXIMOS) return `Revisa los kilos: el máximo es ${numero(KILOS_MAXIMOS)}.`;
      return '';
    }
    if (p.pan === 'marraquetas' && !p.formato) return 'Elige qué caja se usará.';
    if (p.pan === 'marraquetas' && !formatosPermitidos(p.cliente, p.pan).includes(formatoElegido(p.formato))) {
      return `${CLIENTES[p.cliente].nombre} lleva ${CLIENTES[p.cliente].regla}.`;
    }
    if (!(p.kilos >= 0.5)) return 'Escribe los kilos (mínimo 0,5).';
    if (p.kilos > KILOS_MAXIMOS) return `Revisa los kilos: el máximo es ${numero(KILOS_MAXIMOS)}.`;
    if (p.pan === 'marraquetas' && p.formato === 'gaston') {
      if (!Number.isInteger(p.cincos) || p.cincos < 0) return 'Las cajas de 5 kg deben ser un número entero (0 o más).';
      if (p.cincos * 5 > p.kilos) return `Con ${numero(p.kilos)} kg caben como máximo ${Math.floor(p.kilos / 5)} cajas de 5 kg.`;
    }
    return '';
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

    const base = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      cliente: p.cliente,
      pan: p.pan,
      hechas: [],
      lista: false,
      creado: Date.now()
    };
    if (p.modo === 'manual') {
      const r = calcular(pedidoManual(p));
      pedidos.push({
        ...base,
        modo: 'manual',
        formato: null,
        kilos: r.kilos,
        manual: { grupos: manualGrupos.map((g) => ({ ...g })), operaciones: historial.slice(-30) }
      });
    } else {
      pedidos.push({
        ...base,
        modo: 'rapido',
        formato: p.pan === 'marraquetas' ? formatoElegido(p.formato) : null,
        ...(p.pan === 'marraquetas' && p.formato === 'gaston' ? { cincos: p.cincos } : {}),
        kilos: Math.round(p.kilos * 1000) / 1000
      });
    }

    animar = base.id;
    guardar();
    pintar();
    formulario.reset();
    manualGrupos = [];
    historial = [];
    campoActivo = 'm-cajas';
    pintarHistorial();
    vistaCalculadora();
    actualizarFormulario();
    $('vista-previa').textContent = `Comanda de ${CLIENTES[p.cliente].nombre} registrada.`;
  });

  // Mantiene al día otras pestañas abiertas en el mismo navegador.
  window.addEventListener('storage', (evento) => {
    if (evento.key === CLAVE || evento.key === null) {
      pedidos = cargar();
      pintar();
    }
  });

  // Al abrir la página las comandas entran escalonadas una sola vez.
  if (!sinAnimacion()) {
    document.body.classList.add('inicio');
    setTimeout(() => document.body.classList.remove('inicio'), 1400);
  }
  pintar();
  actualizarFormulario();
})();
