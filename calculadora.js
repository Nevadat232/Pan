// Calculadora del modo manual: suma, resta, multiplicación y división, con paréntesis.
// No usa eval: analiza la operación con reglas propias.
(function (global) {
  'use strict';

  function normalizar(texto) {
    return String(texto)
      .replace(/[×xX*]/g, '*')
      .replace(/[÷/]/g, '/')
      .replace(/[−–—]/g, '-')
      .replace(/,/g, '.')
      .replace(/\s+/g, '');
  }

  function evaluar(texto) {
    const s = normalizar(texto);
    if (!s) return { ok: false, error: 'Escribe una operación' };
    // "2 3" no debe leerse como 23.
    if (/[\d.,]\s+[\d.,]/.test(String(texto))) return { ok: false, error: 'Falta un signo entre los números' };
    let i = 0;
    const fallo = (mensaje) => { throw new Error(mensaje); };

    function leerNumero() {
      const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
      if (!m) fallo('Operación no válida');
      i += m[0].length;
      return parseFloat(m[0]);
    }
    function primario() {
      if (s[i] === '(') {
        i++;
        const v = suma();
        if (s[i] !== ')') fallo('Falta cerrar un paréntesis');
        i++;
        return v;
      }
      return leerNumero();
    }
    function unario() {
      if (s[i] === '-') { i++; return -unario(); }
      if (s[i] === '+') { i++; return unario(); }
      return primario();
    }
    function producto() {
      let v = unario();
      while (s[i] === '*' || s[i] === '/') {
        const o = s[i++];
        const d = unario();
        if (o === '*') v *= d;
        else {
          if (d === 0) fallo('No se puede dividir por cero');
          v /= d;
        }
      }
      return v;
    }
    function suma() {
      let v = producto();
      while (s[i] === '+' || s[i] === '-') {
        const o = s[i++];
        const d = producto();
        v = o === '+' ? v + d : v - d;
      }
      return v;
    }

    try {
      const v = suma();
      if (i < s.length) fallo(s[i] === ')' ? 'Sobra un paréntesis' : 'Operación no válida');
      if (!Number.isFinite(v)) fallo('Operación no válida');
      return { ok: true, valor: Math.round(v * 1e9) / 1e9 };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  // Deja la operación escrita con símbolos claros: "486 − 450".
  function formatearOperacion(texto) {
    return normalizar(texto)
      .replace(/\*/g, '×')
      .replace(/\//g, '÷')
      .replace(/(?<=[\d)])-/g, '−')
      .replace(/\./g, ',')
      .replace(/([+−×÷])/g, ' $1 ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const formatoResultado = (v) => v.toLocaleString('es-CL', { maximumFractionDigits: 6 });

  Object.assign(global.Panaderia, { evaluar, formatearOperacion, formatoResultado });
})(window);
