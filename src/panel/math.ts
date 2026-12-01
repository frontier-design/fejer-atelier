// Arithmetic in number fields, as in Figma: type 1080/2, 1280*0.75, (1920-40)/2, or start with an
// operator (*2, /3, +100, -20) to work on the value that's there (also × and ÷). Only numbers, + − × ÷ and brackets
// are read; anything else is not a number.

/** the value of what was typed, or null if it isn't a sum */
export function evalMath(input: string, current: number): number | null {
  let src = input.trim().replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.').replace(/\s+/g, '');
  if (!src) return null;
  // a leading operator works on what's there now: these fields never go below zero, so -20 means
  // twenty less, not minus twenty
  if (/^[*/+\-]/.test(src)) src = `${current}${src}`;
  if (!/^[\d.+\-*/()]+$/.test(src)) return null;

  let i = 0;
  const peek = () => src[i];
  const number = (): number | null => {
    const m = /^\d*\.?\d+|^\d+\.?/.exec(src.slice(i));
    if (!m) return null;
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const factor = (): number | null => {
    if (peek() === '-') {
      i++;
      const v = factor();
      return v === null ? null : -v;
    }
    if (peek() === '+') {
      i++;
      return factor();
    }
    if (peek() === '(') {
      i++;
      const v = sum();
      if (v === null || peek() !== ')') return null;
      i++;
      return v;
    }
    return number();
  };
  const product = (): number | null => {
    let v = factor();
    while (v !== null && (peek() === '*' || peek() === '/')) {
      const op = src[i++];
      const r = factor();
      if (r === null) return null;
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const sum = (): number | null => {
    let v = product();
    while (v !== null && (peek() === '+' || peek() === '-')) {
      const op = src[i++];
      const r = product();
      if (r === null) return null;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  const v = sum();
  return v !== null && i === src.length && Number.isFinite(v) ? v : null;
}
