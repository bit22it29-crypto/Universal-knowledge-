// Safe recursive-descent mathematical expression evaluator (no eval / Function)

type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
};

const FUNCTIONS: Record<string, (a: number, b?: number) => number> = {
  sin: (a) => Math.sin(a),
  cos: (a) => Math.cos(a),
  tan: (a) => Math.tan(a),
  asin: (a) => Math.asin(a),
  acos: (a) => Math.acos(a),
  atan: (a) => Math.atan(a),
  sinh: (a) => Math.sinh(a),
  cosh: (a) => Math.cosh(a),
  tanh: (a) => Math.tanh(a),
  sqrt: (a) => Math.sqrt(a),
  abs: (a) => Math.abs(a),
  exp: (a) => Math.exp(a),
  ln: (a) => Math.log(a),
  log: (a) => Math.log10(a),
  log2: (a) => Math.log2(a),
  floor: (a) => Math.floor(a),
  ceil: (a) => Math.ceil(a),
  round: (a) => Math.round(a),
  pow: (a, b = 1) => Math.pow(a, b),
  max: (a, b = a) => Math.max(a, b),
  min: (a, b = a) => Math.min(a, b),
};

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr.trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < s.length && /[0-9.]/.test(s[i])) {
        numStr += s[i++];
      }
      const val = Number(numStr);
      if (Number.isNaN(val)) throw new Error(`Invalid number "${numStr}"`);
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) {
        id += s[i++];
      }
      tokens.push({ type: 'id', value: id.toLowerCase() });
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected symbol "${ch}"`);
  }
  return tokens;
}

export function compileMathExpression(expr: string): (x: number) => number {
  const tokens = tokenize(expr);
  if (tokens.length === 0) throw new Error('Enter a mathematical expression in terms of x.');

  return (xVal: number): number => {
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr(): number {
      let left = parseTerm();
      while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[+-]$/)) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm(): number {
      let left = parsePower();
      while (true) {
        const p = peek();
        if (p?.type === 'op' && (p.value === '*' || p.value === '/')) {
          consume();
          const right = parsePower();
          left = p.value === '*' ? left * right : left / right;
        } else if (p?.type === 'id' || p?.type === 'lparen') {
          // Support implicit multiplication like 2x or 3sin(x)
          const right = parsePower();
          left = left * right;
        } else {
          break;
        }
      }
      return left;
    }

    function parsePower(): number {
      const base = parseUnary();
      if (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value === '^') {
        consume();
        const exp = parsePower();
        return Math.pow(base, exp);
      }
      return base;
    }

    function parseUnary(): number {
      const p = peek();
      if (p?.type === 'op' && (p.value === '-' || p.value === '+')) {
        consume();
        return p.value === '-' ? -parseUnary() : parseUnary();
      }
      return parsePrimary();
    }

    function parsePrimary(): number {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of expression');
      if (tok.type === 'num') {
        consume();
        return tok.value;
      }
      if (tok.type === 'lparen') {
        consume();
        const val = parseExpr();
        if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis ")"');
        consume();
        return val;
      }
      if (tok.type === 'id') {
        consume();
        if (peek()?.type === 'lparen') {
          const fn = FUNCTIONS[tok.value];
          if (!fn) throw new Error(`Unknown function "${tok.value}"`);
          consume();
          const arg1 = parseExpr();
          let arg2: number | undefined;
          if (peek()?.type === 'comma') {
            consume();
            arg2 = parseExpr();
          }
          if (peek()?.type !== 'rparen') throw new Error(`Missing ")" after ${tok.value}(...)`);
          consume();
          return fn(arg1, arg2);
        }
        if (tok.value === 'x') return xVal;
        if (tok.value in CONSTANTS) return CONSTANTS[tok.value];
        throw new Error(`Unknown identifier "${tok.value}"`);
      }
      throw new Error('Invalid syntax in expression');
    }

    const result = parseExpr();
    if (pos < tokens.length) throw new Error('Unexpected trailing tokens');
    return result;
  };
}

export function numericalIntegralSimpson(fn: (x: number) => number, a: number, b: number, steps = 120): number {
  if (a === b) return 0;
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const x = a + i * h;
    const y = fn(x);
    if (!Number.isFinite(y)) return Number.NaN;
    const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * y;
  }
  return (sum * h) / 3;
}
