// Substitui os handlers inline (onclick/onchange), que a CSP das demos bloqueia.
// data-on-click="fn('a', 1, this, event)" chama a função global fn com argumentos
// literais: texto entre aspas, números, true/false/null, this (o elemento) e event.
// Nada é avaliado como código; uma expressão fora deste formato é ignorada.
(function () {
  'use strict';
  const CALL = /^\s*([A-Za-z_$][\w$]*)\s*\(([\s\S]*)\)\s*;?\s*$/;
  const NUMBER = /^-?\d+(?:\.\d+)?$/;

  function parseArgs(source, element, event) {
    const values = [];
    let i = 0;
    const skip = () => { while (i < source.length && /\s/.test(source[i])) i++; };
    skip();
    if (i >= source.length) return values;
    for (;;) {
      skip();
      const quote = source[i];
      if (quote === "'" || quote === '"') {
        let text = '';
        i++;
        while (i < source.length && source[i] !== quote) {
          if (source[i] === '\\' && i + 1 < source.length) i++;
          text += source[i++];
        }
        if (source[i] !== quote) return null;
        i++;
        values.push(text);
      } else {
        const start = i;
        while (i < source.length && source[i] !== ',') i++;
        const token = source.slice(start, i).trim();
        if (NUMBER.test(token)) values.push(Number(token));
        else if (token === 'this') values.push(element);
        else if (token === 'event') values.push(event);
        else if (token === 'true' || token === 'false') values.push(token === 'true');
        else if (token === 'null') values.push(null);
        else return null;
      }
      skip();
      if (i >= source.length) return values;
      if (source[i] !== ',') return null;
      i++;
    }
  }

  function run(code, element, event) {
    const match = CALL.exec(code || '');
    if (!match) return;
    const fn = window[match[1]];
    const args = parseArgs(match[2], element, event);
    if (typeof fn === 'function' && args) fn.apply(element, args);
  }

  // Como os handlers inline, corre o do elemento e os dos antepassados, até stopPropagation.
  for (const type of ['click', 'change']) {
    const attribute = `data-on-${type}`;
    document.addEventListener(type, (event) => {
      let element = event.target instanceof Element ? event.target.closest(`[${attribute}]`) : null;
      while (element && !event.cancelBubble) {
        run(element.getAttribute(attribute), element, event);
        element = element.parentElement && element.parentElement.closest(`[${attribute}]`);
      }
    });
  }
})();
