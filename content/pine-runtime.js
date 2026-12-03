/**
 * Trading Cortex — CSP-Safe In-Browser Pine Script (v4/v5/v6) Runtime
 *
 * Pure JavaScript Lexer -> Recursive-Descent AST Parser -> Bar-by-Bar Tree-Walking Interpreter.
 * Zero eval() / Zero new Function() — 100% Chrome MV3 & TradingView iframe CSP compliant.
 *
 * Exports `window.CortexPineRuntime` (browser MAIN & ISOLATED worlds) and `module.exports` (Node tests).
 */
(function (root) {
  'use strict';

  if (root && root.CortexPineRuntime && root.CortexPineRuntime.__version === 1) {
    return;
  }

  // ===========================================================================
  // 1. CONSTANTS, COLORS & PINE ENUMS
  // ===========================================================================

  const PINE_COLORS = {
    aqua: '#00bcd4',
    black: '#363a45',
    blue: '#2962ff',
    fuchsia: '#e040fb',
    gray: '#787b86',
    grey: '#787b86',
    green: '#4caf50',
    lime: '#00e676',
    maroon: '#880e4f',
    navy: '#311b92',
    olive: '#808000',
    orange: '#ff9800',
    purple: '#9c27b0',
    red: '#ff5252',
    silver: '#b2b5be',
    teal: '#00897b',
    white: '#ffffff',
    yellow: '#ffeb3b'
  };

  function isNaVal(v) {
    return v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v));
  }

  function toPineBool(v) {
    if (isNaVal(v)) return false;
    return Boolean(v);
  }

  function toPineNum(v) {
    if (isNaVal(v)) return NaN;
    if (typeof v === 'number') return v;
    if (typeof v === 'boolean') return v ? 1 : 0;
    const n = Number(v);
    return Number.isFinite(n) ? n : NaN;
  }

  function parseCssColorToRgba(col) {
    if (isNaVal(col) || typeof col !== 'string') return null;
    const s = col.trim();
    if (!s || s === 'transparent' || s === 'none') return { r: 0, g: 0, b: 0, a: 0 };
    const lower = s.toLowerCase();
    if (PINE_COLORS[lower]) {
      return parseCssColorToRgba(PINE_COLORS[lower]);
    }
    const hexMatch = s.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
    if (hexMatch) {
      const h = hexMatch[1];
      if (h.length === 3 || h.length === 4) {
        const r = parseInt(h[0] + h[0], 16);
        const g = parseInt(h[1] + h[1], 16);
        const b = parseInt(h[2] + h[2], 16);
        const a = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
        return { r, g, b, a };
      }
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
    const rgbaMatch = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (rgbaMatch) {
      return {
        r: Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[1])))),
        g: Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[2])))),
        b: Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[3])))),
        a: rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, Number(rgbaMatch[4]))) : 1
      };
    }
    return null;
  }

  function applyColorTransp(col, transp) {
    if (isNaVal(col) || typeof col !== 'string') return null;
    const rgba = parseCssColorToRgba(col);
    if (!rgba) return col;
    if (isNaVal(transp)) return col;
    const t = Math.max(0, Math.min(100, Number(transp)));
    const a = Number((1 - t / 100).toFixed(4));
    return `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${a})`;
  }

  function colorFromRgb(r, g, b, transp = 0) {
    if (isNaVal(r) || isNaVal(g) || isNaVal(b)) return null;
    const rr = Math.max(0, Math.min(255, Math.round(Number(r))));
    const gg = Math.max(0, Math.min(255, Math.round(Number(g))));
    const bb = Math.max(0, Math.min(255, Math.round(Number(b))));
    const t = isNaVal(transp) ? 0 : Math.max(0, Math.min(100, Number(transp)));
    const a = Number((1 - t / 100).toFixed(4));
    return `rgba(${rr}, ${gg}, ${bb}, ${a})`;
  }

  function colorFromGradient(val, bottomVal, topVal, bottomColor, topColor) {
    if (isNaVal(val)) return null;
    const bCol = parseCssColorToRgba(bottomColor) || { r: 255, g: 82, b: 82, a: 1 };
    const tCol = parseCssColorToRgba(topColor) || { r: 76, g: 175, b: 80, a: 1 };
    const span = Number(topVal) - Number(bottomVal);
    const ratio = span === 0 ? 0.5 : Math.max(0, Math.min(1, (Number(val) - Number(bottomVal)) / span));
    const r = Math.round(bCol.r + (tCol.r - bCol.r) * ratio);
    const g = Math.round(bCol.g + (tCol.g - bCol.g) * ratio);
    const b = Math.round(bCol.b + (tCol.b - bCol.b) * ratio);
    const a = Number((bCol.a + (tCol.a - bCol.a) * ratio).toFixed(4));
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  const PINE_ENUMS = {
    color: {
      ...PINE_COLORS,
      new: applyColorTransp,
      rgb: colorFromRgb,
      r: (c) => { const p = parseCssColorToRgba(c); return p ? p.r : NaN; },
      g: (c) => { const p = parseCssColorToRgba(c); return p ? p.g : NaN; },
      b: (c) => { const p = parseCssColorToRgba(c); return p ? p.b : NaN; },
      t: (c) => { const p = parseCssColorToRgba(c); return p ? Math.round((1 - p.a) * 100) : NaN; },
      from_gradient: colorFromGradient
    },
    plot: {
      style_line: 'line',
      style_linebr: 'linebr',
      style_stepline: 'stepline',
      style_steplinebr: 'steplinebr',
      style_stepline_diamond: 'stepline_diamond',
      style_histogram: 'histogram',
      style_columns: 'columns',
      style_cross: 'cross',
      style_circles: 'circles',
      style_area: 'area',
      style_areabr: 'areabr'
    },
    hline: {
      style_solid: 'solid',
      style_dashed: 'dashed',
      style_dotted: 'dotted'
    },
    line: {
      style_solid: 'solid',
      style_dashed: 'dashed',
      style_dotted: 'dotted',
      style_arrow_left: 'arrow_left',
      style_arrow_right: 'arrow_right',
      style_arrow_both: 'arrow_both'
    },
    shape: {
      xcross: 'xcross',
      cross: 'cross',
      triangleup: 'triangleup',
      triangledown: 'triangledown',
      flag: 'flag',
      circle: 'circle',
      arrowup: 'arrowup',
      arrowdown: 'arrowdown',
      labelup: 'labelup',
      labeldown: 'labeldown',
      square: 'square',
      diamond: 'diamond'
    },
    location: {
      abovebar: 'abovebar',
      belowbar: 'belowbar',
      top: 'top',
      bottom: 'bottom',
      absolute: 'absolute'
    },
    size: {
      auto: 'auto',
      tiny: 'tiny',
      small: 'small',
      normal: 'normal',
      large: 'large',
      huge: 'huge'
    },
    extend: {
      none: 'none',
      left: 'left',
      right: 'right',
      both: 'both'
    },
    xloc: {
      bar_index: 'bar_index',
      bar_time: 'bar_time'
    },
    yloc: {
      price: 'price',
      abovebar: 'abovebar',
      belowbar: 'belowbar'
    },
    label: {
      style_none: 'none',
      style_xcross: 'xcross',
      style_cross: 'cross',
      style_triangleup: 'triangleup',
      style_triangledown: 'triangledown',
      style_flag: 'flag',
      style_circle: 'circle',
      style_arrowup: 'arrowup',
      style_arrowdown: 'arrowdown',
      style_label_up: 'label_up',
      style_label_down: 'label_down',
      style_label_left: 'label_left',
      style_label_right: 'label_right',
      style_label_lower_left: 'label_lower_left',
      style_label_lower_right: 'label_lower_right',
      style_label_upper_left: 'label_upper_left',
      style_label_upper_right: 'label_upper_right',
      style_label_center: 'label_center',
      style_square: 'square',
      style_diamond: 'diamond',
      style_text_outline: 'text_outline'
    },
    position: {
      top_left: 'top_left',
      top_center: 'top_center',
      top_right: 'top_right',
      middle_left: 'middle_left',
      middle_center: 'middle_center',
      middle_right: 'middle_right',
      bottom_left: 'bottom_left',
      bottom_center: 'bottom_center',
      bottom_right: 'bottom_right'
    },
    text: {
      align_left: 'left',
      align_center: 'center',
      align_right: 'right',
      align_top: 'top',
      align_bottom: 'bottom',
      wrap_auto: 'auto',
      wrap_none: 'none'
    },
    display: {
      none: 'none',
      all: 'all',
      pane: 'pane',
      data_window: 'data_window',
      price_scale: 'price_scale',
      status_line: 'status_line'
    },
    format: {
      inherit: 'inherit',
      price: 'price',
      volume: 'volume',
      percent: 'percent',
      mintick: 'mintick'
    },
    alert: {
      freq_all: 'freq_all',
      freq_once_per_bar: 'freq_once_per_bar',
      freq_once_per_bar_close: 'freq_once_per_bar_close'
    },
    dayofweek: {
      sunday: 1,
      monday: 2,
      tuesday: 3,
      wednesday: 4,
      thursday: 5,
      friday: 6,
      saturday: 7
    },
    order: {
      ascending: 'ascending',
      descending: 'descending'
    },
    barmerge: {
      gaps_off: 'gaps_off',
      gaps_on: 'gaps_on',
      lookahead_off: 'lookahead_off',
      lookahead_on: 'lookahead_on'
    },
    scale: {
      right: 'right',
      left: 'left',
      none: 'none'
    },
    font: {
      family_default: 'default',
      family_monospace: 'monospace'
    }
  };

  const TYPE_QUALIFIERS = new Set(['series', 'simple', 'const', 'input']);
  const TYPE_NAMES = new Set([
    'int', 'float', 'bool', 'string', 'color',
    'line', 'box', 'label', 'table', 'polyline', 'linefill', 'chart.point'
  ]);

  const KEYWORDS = new Set([
    'var', 'varip', 'if', 'else', 'for', 'to', 'by', 'in', 'while', 'switch',
    'break', 'continue', 'true', 'false', 'na', 'and', 'or', 'not',
    'export', 'import', 'as', 'method', 'type', 'enum'
  ]);

  class PineError extends Error {
    constructor(message, line = 1, col = 1, phase = 'syntax') {
      super(message);
      this.name = 'PineError';
      this.line = line;
      this.col = col;
      this.phase = phase;
    }
  }

  // ===========================================================================
  // 2. LEXER (Indentation-aware, Pine v4/v5/v6)
  // ===========================================================================

  function tokenizePine(source) {
    const raw = String(source || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = raw.split('\n');
    const tokens = [];
    const indentStack = [0];
    let parenDepth = 0;
    let inBlockComment = false;
    let pineVersion = 5;

    const CONTINUATION_PREV_TYPES = new Set([
      'COMMA', 'QUESTION', 'COLON', 'ASSIGN', 'REASSIGN', 'COMPOUND_ASSIGN',
      'ARROW', 'OP', 'AND', 'OR', 'NOT'
    ]);

    for (let li = 0; li < lines.length; li++) {
      const lineNum = li + 1;
      const line = lines[li];
      const len = line.length;

      // Detect //@version=N directive
      const verMatch = line.match(/^\s*\/\/@version=(\d+)/);
      if (verMatch) {
        pineVersion = Number(verMatch[1]) || 5;
        continue;
      }

      // Compute visual indentation (tabs -> 4 spaces)
      let i = 0;
      let indent = 0;
      while (i < len && (line[i] === ' ' || line[i] === '\t')) {
        indent += line[i] === '\t' ? 4 : 1;
        i++;
      }

      // Skip blank lines and comment-only lines
      if (inBlockComment) {
        const closeIdx = line.indexOf('*/', i);
        if (closeIdx === -1) continue;
        i = closeIdx + 2;
        inBlockComment = false;
        while (i < len && (line[i] === ' ' || line[i] === '\t')) i++;
      }
      if (i >= len) continue;
      if (line[i] === '/' && line[i + 1] === '/') continue;
      if (line[i] === '/' && line[i + 1] === '*') {
        const closeIdx = line.indexOf('*/', i + 2);
        if (closeIdx === -1) {
          inBlockComment = true;
          continue;
        }
        i = closeIdx + 2;
        while (i < len && (line[i] === ' ' || line[i] === '\t')) i++;
        if (i >= len || (line[i] === '/' && line[i + 1] === '/')) continue;
      }

      // Determine whether this line continues the previous statement
      const prevTok = tokens.length ? tokens[tokens.length - 1] : null;
      const isLineContinuation = Boolean(
        parenDepth > 0 ||
        (prevTok && CONTINUATION_PREV_TYPES.has(prevTok.type)) ||
        (
          prevTok &&
          prevTok.type !== 'NEWLINE' &&
          prevTok.type !== 'INDENT' &&
          prevTok.type !== 'DEDENT' &&
          indent > indentStack[indentStack.length - 1] &&
          (indent - indentStack[indentStack.length - 1]) % 4 !== 0
        ) ||
        (
          // Leading binary operator / ternary continuation on next line (`?`, `:`, `+`, `-`, `and`, `or`, `.`)
          /^(?:\?|:|\|\||&&|==|!=|<=|>=|\*|\/|%|\band\b|\bor\b|\.)/.test(line.slice(i)) &&
          prevTok && prevTok.type !== 'NEWLINE' && prevTok.type !== 'INDENT' && prevTok.type !== 'DEDENT'
        )
      );

      if (!isLineContinuation) {
        if (prevTok && prevTok.type !== 'NEWLINE' && prevTok.type !== 'INDENT' && prevTok.type !== 'DEDENT') {
          tokens.push({ type: 'NEWLINE', value: '\n', line: lineNum - 1, col: 1 });
        }
        const curIndent = indentStack[indentStack.length - 1];
        if (indent > curIndent) {
          indentStack.push(indent);
          tokens.push({ type: 'INDENT', value: indent, line: lineNum, col: 1 });
        } else if (indent < curIndent) {
          while (indentStack.length > 1 && indent < indentStack[indentStack.length - 1]) {
            indentStack.pop();
            tokens.push({ type: 'DEDENT', value: indent, line: lineNum, col: 1 });
          }
        }
      }

      // Tokenize line body
      while (i < len) {
        const ch = line[i];
        const col = i + 1;

        if (ch === ' ' || ch === '\t') {
          i++;
          continue;
        }
        if (ch === '/' && line[i + 1] === '/') {
          break;
        }
        if (ch === '/' && line[i + 1] === '*') {
          const closeIdx = line.indexOf('*/', i + 2);
          if (closeIdx === -1) {
            inBlockComment = true;
            break;
          }
          i = closeIdx + 2;
          continue;
        }

        // Hex color literal: #RRGGBB or #RRGGBBAA (or #RGB)
        if (ch === '#') {
          const m = line.slice(i).match(/^#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/);
          if (m) {
            tokens.push({ type: 'COLOR', value: m[0], line: lineNum, col });
            i += m[0].length;
            continue;
          }
          throw new PineError(`Invalid color literal at line ${lineNum}, col ${col}`, lineNum, col);
        }

        // String literal
        if (ch === '"' || ch === "'") {
          const quote = ch;
          let strVal = '';
          i++;
          let closed = false;
          while (i < len) {
            const c = line[i];
            if (c === '\\' && i + 1 < len) {
              const nxt = line[i + 1];
              if (nxt === 'n') strVal += '\n';
              else if (nxt === 't') strVal += '\t';
              else if (nxt === 'r') strVal += '\r';
              else strVal += nxt;
              i += 2;
              continue;
            }
            if (c === quote) {
              closed = true;
              i++;
              break;
            }
            strVal += c;
            i++;
          }
          if (!closed) {
            throw new PineError(`Unterminated string literal on line ${lineNum}`, lineNum, col);
          }
          tokens.push({ type: 'STRING', value: strVal, line: lineNum, col });
          continue;
        }

        // Number literal (123, 12.34, .5, 1e-4)
        if ((ch >= '0' && ch <= '9') || (ch === '.' && line[i + 1] >= '0' && line[i + 1] <= '9')) {
          const m = line.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
          if (m) {
            tokens.push({ type: 'NUMBER', value: Number(m[0]), line: lineNum, col });
            i += m[0].length;
            continue;
          }
        }

        // Identifier / Keyword
        if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
          let end = i + 1;
          while (end < len && /[A-Za-z0-9_]/.test(line[end])) end++;
          const word = line.slice(i, end);
          if (word === 'and') tokens.push({ type: 'AND', value: 'and', line: lineNum, col });
          else if (word === 'or') tokens.push({ type: 'OR', value: 'or', line: lineNum, col });
          else if (word === 'not') tokens.push({ type: 'NOT', value: 'not', line: lineNum, col });
          else if (word === 'true' || word === 'false') tokens.push({ type: 'BOOL', value: word === 'true', line: lineNum, col });
          else if (word === 'na') tokens.push({ type: 'NA', value: null, line: lineNum, col });
          else if (KEYWORDS.has(word)) tokens.push({ type: 'KEYWORD', value: word, line: lineNum, col });
          else tokens.push({ type: 'IDENT', value: word, line: lineNum, col });
          i = end;
          continue;
        }

        // Two-char operators
        const two = line.slice(i, i + 2);
        if (two === ':=') { tokens.push({ type: 'REASSIGN', value: ':=', line: lineNum, col }); i += 2; continue; }
        if (two === '=>') { tokens.push({ type: 'ARROW', value: '=>', line: lineNum, col }); i += 2; continue; }
        if (two === '+=' || two === '-=' || two === '*=' || two === '/=' || two === '%=') {
          tokens.push({ type: 'COMPOUND_ASSIGN', value: two, line: lineNum, col });
          i += 2;
          continue;
        }
        if (two === '==' || two === '!=' || two === '<=' || two === '>=') {
          tokens.push({ type: 'OP', value: two, line: lineNum, col });
          i += 2;
          continue;
        }

        // Single-char punctuation & operators
        if (ch === '(') { parenDepth++; tokens.push({ type: 'LPAREN', value: '(', line: lineNum, col }); i++; continue; }
        if (ch === ')') { parenDepth = Math.max(0, parenDepth - 1); tokens.push({ type: 'RPAREN', value: ')', line: lineNum, col }); i++; continue; }
        if (ch === '[') { parenDepth++; tokens.push({ type: 'LBRACKET', value: '[', line: lineNum, col }); i++; continue; }
        if (ch === ']') { parenDepth = Math.max(0, parenDepth - 1); tokens.push({ type: 'RBRACKET', value: ']', line: lineNum, col }); i++; continue; }
        if (ch === ',') { tokens.push({ type: 'COMMA', value: ',', line: lineNum, col }); i++; continue; }
        if (ch === '.') { tokens.push({ type: 'DOT', value: '.', line: lineNum, col }); i++; continue; }
        if (ch === '?') { tokens.push({ type: 'QUESTION', value: '?', line: lineNum, col }); i++; continue; }
        if (ch === ':') { tokens.push({ type: 'COLON', value: ':', line: lineNum, col }); i++; continue; }
        if (ch === '=') { tokens.push({ type: 'ASSIGN', value: '=', line: lineNum, col }); i++; continue; }
        if (ch === ';') { tokens.push({ type: 'NEWLINE', value: ';', line: lineNum, col }); i++; continue; }
        if ('+-*/%<>'.includes(ch)) {
          tokens.push({ type: 'OP', value: ch, line: lineNum, col });
          i++;
          continue;
        }

        throw new PineError(`Unexpected character "${ch}" on line ${lineNum}, col ${col}`, lineNum, col);
      }
    }

    if (tokens.length > 0 && tokens[tokens.length - 1].type !== 'NEWLINE') {
      const last = tokens[tokens.length - 1];
      tokens.push({ type: 'NEWLINE', value: '\n', line: last.line, col: last.col + 1 });
    }
    while (indentStack.length > 1) {
      indentStack.pop();
      tokens.push({ type: 'DEDENT', value: 0, line: lines.length, col: 1 });
    }
    tokens.push({ type: 'EOF', value: null, line: lines.length + 1, col: 1 });

    return { tokens, version: pineVersion };
  }

  // ===========================================================================
  // 3. RECURSIVE-DESCENT AST PARSER
  // ===========================================================================

  function parsePineScript(source) {
    const { tokens, version } = tokenizePine(source);
    let pos = 0;
    let nextCallSiteId = 1;

    const peek = (offset = 0) => tokens[Math.min(tokens.length - 1, pos + offset)];
    const advance = () => tokens[pos++];
    const check = (type, value = undefined) => {
      const t = peek();
      if (!t || t.type !== type) return false;
      if (value !== undefined && t.value !== value) return false;
      return true;
    };
    const match = (type, value = undefined) => {
      if (check(type, value)) {
        advance();
        return true;
      }
      return false;
    };
    const expect = (type, msg) => {
      const t = peek();
      if (t && t.type === type) return advance();
      throw new PineError(
        msg || `Expected ${type} but found "${t ? (t.value ?? t.type) : 'EOF'}" on line ${t ? t.line : 1}`,
        t ? t.line : 1,
        t ? t.col : 1
      );
    };
    const skipNewlines = () => {
      while (check('NEWLINE')) advance();
    };

    function isTypeTokenAt(idx) {
      const t = tokens[idx];
      if (!t || t.type !== 'IDENT') return false;
      return TYPE_QUALIFIERS.has(t.value) || TYPE_NAMES.has(t.value) || t.value === 'array';
    }

    // Check if upcoming tokens are a type annotation followed by an identifier (e.g. `float x =`, `array<float> a =`, `float[] a =`)
    function tryConsumeTypeAnnotation() {
      const save = pos;
      let consumedAny = false;
      // Optional qualifier: series / simple / const / input
      if (check('IDENT') && TYPE_QUALIFIERS.has(peek().value)) {
        advance();
        consumedAny = true;
      }
      // Type name or array<T> or T[]
      if (check('IDENT') && (TYPE_NAMES.has(peek().value) || peek().value === 'array')) {
        const typeWord = advance().value;
        consumedAny = true;
        if (typeWord === 'array' && check('OP', '<')) {
          advance(); // <
          let depth = 1;
          while (!check('EOF') && depth > 0) {
            if (check('OP', '<')) depth++;
            else if (check('OP', '>')) depth--;
            advance();
          }
        }
        if (check('LBRACKET') && peek(1).type === 'RBRACKET') {
          advance(); advance();
        }
      }
      // Must be followed by an identifier (the variable or parameter name), NOT `(` or `.`
      if (consumedAny && check('IDENT')) {
        return true;
      }
      pos = save;
      return false;
    }

    // Lookahead to detect user-defined function declaration: `name(p1, p2 = def) => ...`
    function isFunctionDeclAhead() {
      const save = pos;
      if (check('KEYWORD', 'export')) advance();
      if (!check('IDENT')) { pos = save; return false; }
      advance();
      if (!check('LPAREN')) { pos = save; return false; }
      let depth = 0;
      while (!check('EOF')) {
        const t = advance();
        if (t.type === 'LPAREN') depth++;
        else if (t.type === 'RPAREN') {
          depth--;
          if (depth === 0) break;
        } else if (t.type === 'NEWLINE' || t.type === 'INDENT' || t.type === 'DEDENT') {
          pos = save;
          return false;
        }
      }
      const isFn = check('ARROW');
      pos = save;
      return isFn;
    }

    // Lookahead to detect tuple destructuring: `[a, b, c] = expr`
    function isTupleDeclAhead() {
      if (!check('LBRACKET')) return false;
      const save = pos;
      advance(); // [
      let count = 0;
      while (!check('EOF') && !check('RBRACKET')) {
        if (check('IDENT') || check('NA')) {
          advance();
          count++;
        } else {
          pos = save;
          return false;
        }
        if (check('COMMA')) advance();
        else break;
      }
      const ok = count >= 1 && match('RBRACKET') && (check('ASSIGN') || check('REASSIGN'));
      pos = save;
      return ok;
    }

    function parseBlock() {
      const stmts = [];
      skipNewlines();
      if (match('INDENT')) {
        while (!check('EOF') && !check('DEDENT')) {
          skipNewlines();
          if (check('DEDENT') || check('EOF')) break;
          stmts.push(parseStatement());
          skipNewlines();
        }
        match('DEDENT');
      } else if (!check('EOF') && !check('DEDENT')) {
        stmts.push(parseStatement());
      }
      return stmts;
    }

    function parseFunctionDecl() {
      const startTok = peek();
      match('KEYWORD', 'export');
      const name = expect('IDENT', 'Expected function name').value;
      expect('LPAREN');
      const params = [];
      while (!check('EOF') && !check('RPAREN')) {
        tryConsumeTypeAnnotation();
        const pName = expect('IDENT', 'Expected parameter name').value;
        let defExpr = null;
        if (match('ASSIGN')) {
          defExpr = parseExpression();
        }
        params.push({ name: pName, defaultValue: defExpr });
        if (!match('COMMA')) break;
      }
      expect('RPAREN');
      expect('ARROW', 'Expected "=>" in function declaration');
      let body;
      if (check('NEWLINE')) {
        body = parseBlock();
      } else {
        const expr = parseExpression();
        body = [{ type: 'ExprStmt', expr, line: expr.line, col: expr.col }];
      }
      return { type: 'FuncDecl', name, params, body, line: startTok.line, col: startTok.col };
    }

    function parseStatement() {
      skipNewlines();
      const tok = peek();

      if (tok.type === 'KEYWORD' && tok.value === 'import') {
        // Consume unsupported external import gracefully as a warning node (don't crash parser!)
        const line = tok.line;
        let rawText = '';
        while (!check('EOF') && !check('NEWLINE') && !check('DEDENT')) {
          rawText += (rawText ? ' ' : '') + String(advance().value);
        }
        return { type: 'ImportStub', raw: rawText, line, col: tok.col };
      }

      if (tok.type === 'KEYWORD' && tok.value === 'break') {
        advance();
        return { type: 'BreakStmt', line: tok.line, col: tok.col };
      }
      if (tok.type === 'KEYWORD' && tok.value === 'continue') {
        advance();
        return { type: 'ContinueStmt', line: tok.line, col: tok.col };
      }

      if (tok.type === 'KEYWORD' && tok.value === 'for') {
        return parseForStmt();
      }
      if (tok.type === 'KEYWORD' && tok.value === 'while') {
        return parseWhileStmt();
      }

      // Function declaration: `foo(a, b) => ...`
      if (isFunctionDeclAhead()) {
        return parseFunctionDecl();
      }

      // Tuple declaration / destructuring: `[a, b] = expr`
      if (isTupleDeclAhead()) {
        advance(); // [
        const names = [];
        while (!check('RBRACKET') && !check('EOF')) {
          const t = advance();
          names.push(t.type === 'NA' ? '_' : t.value);
          if (!match('COMMA')) break;
        }
        expect('RBRACKET');
        const isReassign = match('REASSIGN');
        if (!isReassign) expect('ASSIGN');
        const init = parseExpression();
        return { type: 'TupleDecl', names, init, isReassign, line: tok.line, col: tok.col };
      }

      // `var` / `varip` declaration
      if (tok.type === 'KEYWORD' && (tok.value === 'var' || tok.value === 'varip')) {
        const persistent = true;
        advance();
        tryConsumeTypeAnnotation();
        const name = expect('IDENT', 'Expected variable name after var').value;
        expect('ASSIGN', 'Expected "=" in var declaration');
        const init = parseExpression();
        return { type: 'VarDecl', name, init, persistent, line: tok.line, col: tok.col };
      }

      // Typed variable declaration: `float x = 0.0`, `array<float> a = ...`, `int n = 10`
      {
        const save = pos;
        if (tryConsumeTypeAnnotation()) {
          const nameTok = advance();
          if (match('ASSIGN')) {
            const init = parseExpression();
            return { type: 'VarDecl', name: nameTok.value, init, persistent: false, line: tok.line, col: tok.col };
          }
          pos = save;
        }
      }

      // Plain variable declaration: `x = expr`
      if (tok.type === 'IDENT' && peek(1).type === 'ASSIGN') {
        const name = advance().value;
        advance(); // =
        const init = parseExpression();
        return { type: 'VarDecl', name, init, persistent: false, line: tok.line, col: tok.col };
      }

      // Reassignment: `x := expr` or `x += expr`
      if (tok.type === 'IDENT' && (peek(1).type === 'REASSIGN' || peek(1).type === 'COMPOUND_ASSIGN')) {
        const name = advance().value;
        const opTok = advance();
        const value = parseExpression();
        return {
          type: 'AssignStmt',
          name,
          op: opTok.value,
          value,
          line: tok.line,
          col: tok.col
        };
      }

      // Expression statement (including `if`, `switch`, `plot(...)`, `indicator(...)`, etc.)
      const expr = parseExpression();
      return { type: 'ExprStmt', expr, line: tok.line, col: tok.col };
    }

    function parseForStmt() {
      const tok = expect('KEYWORD'); // for
      // `for [idx, val] in arr`
      if (match('LBRACKET')) {
        const idxName = expect('IDENT', 'Expected index variable in for-in').value;
        expect('COMMA');
        const valName = expect('IDENT', 'Expected value variable in for-in').value;
        expect('RBRACKET');
        expect('KEYWORD', 'Expected "in" in for-in loop');
        const iterable = parseExpression();
        const body = parseBlock();
        return { type: 'ForInStmt', idxName, valName, iterable, body, line: tok.line, col: tok.col };
      }
      const varName = expect('IDENT', 'Expected loop variable after for').value;
      if (check('KEYWORD', 'in')) {
        advance();
        const iterable = parseExpression();
        const body = parseBlock();
        return { type: 'ForInStmt', idxName: null, valName: varName, iterable, body, line: tok.line, col: tok.col };
      }
      expect('ASSIGN', 'Expected "=" in for loop');
      const startExpr = parseExpression();
      if (!match('KEYWORD', 'to')) {
        throw new PineError(`Expected "to" in for loop on line ${tok.line}`, tok.line, tok.col);
      }
      const endExpr = parseExpression();
      let stepExpr = null;
      if (match('KEYWORD', 'by')) {
        stepExpr = parseExpression();
      }
      const body = parseBlock();
      return { type: 'ForStmt', varName, startExpr, endExpr, stepExpr, body, line: tok.line, col: tok.col };
    }

    function parseWhileStmt() {
      const tok = expect('KEYWORD'); // while
      const test = parseExpression();
      const body = parseBlock();
      return { type: 'WhileStmt', test, body, line: tok.line, col: tok.col };
    }

    function parseIfExpr() {
      const tok = expect('KEYWORD'); // if
      const test = parseExpression();
      const consequent = parseBlock();
      let alternate = null;
      const save = pos;
      skipNewlines();
      if (check('KEYWORD', 'else')) {
        advance();
        if (check('KEYWORD', 'if')) {
          const elifNode = parseIfExpr();
          alternate = [{ type: 'ExprStmt', expr: elifNode, line: elifNode.line, col: elifNode.col }];
        } else {
          alternate = parseBlock();
        }
      } else {
        pos = save;
      }
      return { type: 'IfExpr', test, consequent, alternate, line: tok.line, col: tok.col };
    }

    function parseSwitchExpr() {
      const tok = expect('KEYWORD'); // switch
      let discriminant = null;
      if (!check('NEWLINE') && !check('INDENT') && !check('EOF')) {
        discriminant = parseExpression();
      }
      const cases = [];
      skipNewlines();
      if (match('INDENT')) {
        while (!check('EOF') && !check('DEDENT')) {
          skipNewlines();
          if (check('DEDENT') || check('EOF')) break;
          let test = null;
          if (match('ARROW')) {
            // Default case: `=> body`
            test = null;
          } else {
            test = parseExpression();
            expect('ARROW', 'Expected "=>" in switch case');
          }
          let body;
          if (check('NEWLINE')) {
            body = parseBlock();
          } else {
            const expr = parseExpression();
            body = [{ type: 'ExprStmt', expr, line: expr.line, col: expr.col }];
          }
          cases.push({ test, body });
          skipNewlines();
        }
        match('DEDENT');
      }
      return { type: 'SwitchExpr', discriminant, cases, line: tok.line, col: tok.col };
    }

    function parseExpression() {
      if (check('KEYWORD', 'if')) return parseIfExpr();
      if (check('KEYWORD', 'switch')) return parseSwitchExpr();
      return parseTernary();
    }

    function parseTernary() {
      let expr = parseOr();
      if (match('QUESTION')) {
        const consequent = parseExpression();
        expect('COLON', 'Expected ":" in ternary expression');
        const alternate = parseExpression();
        return { type: 'TernaryExpr', test: expr, consequent, alternate, line: expr.line, col: expr.col };
      }
      return expr;
    }

    function parseOr() {
      let left = parseAnd();
      while (match('OR')) {
        const right = parseAnd();
        left = { type: 'LogicalExpr', op: 'or', left, right, line: left.line, col: left.col };
      }
      return left;
    }

    function parseAnd() {
      let left = parseEquality();
      while (match('AND')) {
        const right = parseEquality();
        left = { type: 'LogicalExpr', op: 'and', left, right, line: left.line, col: left.col };
      }
      return left;
    }

    function parseEquality() {
      let left = parseComparison();
      while (check('OP', '==') || check('OP', '!=')) {
        const op = advance().value;
        const right = parseComparison();
        left = { type: 'BinaryExpr', op, left, right, line: left.line, col: left.col };
      }
      return left;
    }

    function parseComparison() {
      let left = parseAdditive();
      while (check('OP', '<') || check('OP', '>') || check('OP', '<=') || check('OP', '>=')) {
        const op = advance().value;
        const right = parseAdditive();
        left = { type: 'BinaryExpr', op, left, right, line: left.line, col: left.col };
      }
      return left;
    }

    function parseAdditive() {
      let left = parseMultiplicative();
      while (check('OP', '+') || check('OP', '-')) {
        const op = advance().value;
        const right = parseMultiplicative();
        left = { type: 'BinaryExpr', op, left, right, line: left.line, col: left.col };
      }
      return left;
    }

    function parseMultiplicative() {
      let left = parseUnary();
      while (check('OP', '*') || check('OP', '/') || check('OP', '%')) {
        const op = advance().value;
        const right = parseUnary();
        left = { type: 'BinaryExpr', op, left, right, line: left.line, col: left.col };
      }
      return left;
    }

    function parseUnary() {
      const tok = peek();
      if (match('NOT')) {
        const arg = parseUnary();
        return { type: 'UnaryExpr', op: 'not', arg, line: tok.line, col: tok.col };
      }
      if (check('OP', '-') || check('OP', '+')) {
        const op = advance().value;
        const arg = parseUnary();
        return { type: 'UnaryExpr', op, arg, line: tok.line, col: tok.col };
      }
      return parsePostfix();
    }

    function parseCallArgs() {
      const args = [];
      expect('LPAREN');
      while (!check('EOF') && !check('RPAREN')) {
        // Named argument: `name = expr`
        if (check('IDENT') && peek(1).type === 'ASSIGN') {
          const argName = advance().value;
          advance(); // =
          const value = parseExpression();
          args.push({ name: argName, value });
        } else {
          const value = parseExpression();
          args.push({ name: null, value });
        }
        if (!match('COMMA')) break;
      }
      expect('RPAREN', 'Expected ")" to close function call');
      return args;
    }

    function parsePostfix() {
      let expr = parsePrimary();
      while (true) {
        if (match('DOT')) {
          const propTok = peek();
          if (propTok.type === 'IDENT' || propTok.type === 'KEYWORD' || propTok.type === 'NA') {
            advance();
            let propName = propTok.value;
            // Support generic type suffix on array.new<float>(...)
            if (propName === 'new' && check('OP', '<')) {
              advance();
              let depth = 1;
              while (!check('EOF') && depth > 0) {
                if (check('OP', '<')) depth++;
                else if (check('OP', '>')) depth--;
                advance();
              }
            }
            expr = { type: 'MemberExpr', object: expr, property: propName, line: propTok.line, col: propTok.col };
          } else {
            throw new PineError(`Expected property name after "." on line ${propTok.line}`, propTok.line, propTok.col);
          }
        } else if (check('LPAREN')) {
          const callLine = peek().line;
          const callCol = peek().col;
          const args = parseCallArgs();
          expr = { type: 'CallExpr', callee: expr, args, callSiteId: nextCallSiteId++, line: callLine, col: callCol };
        } else if (match('LBRACKET')) {
          const index = parseExpression();
          expect('RBRACKET', 'Expected "]" after index expression');
          expr = { type: 'IndexExpr', object: expr, index, callSiteId: nextCallSiteId++, line: expr.line, col: expr.col };
        } else {
          break;
        }
      }
      return expr;
    }

    function parsePrimary() {
      const tok = peek();
      if (tok.type === 'NUMBER') {
        advance();
        return { type: 'Literal', value: tok.value, kind: 'number', line: tok.line, col: tok.col };
      }
      if (tok.type === 'STRING') {
        advance();
        return { type: 'Literal', value: tok.value, kind: 'string', line: tok.line, col: tok.col };
      }
      if (tok.type === 'BOOL') {
        advance();
        return { type: 'Literal', value: tok.value, kind: 'bool', line: tok.line, col: tok.col };
      }
      if (tok.type === 'COLOR') {
        advance();
        return { type: 'Literal', value: tok.value, kind: 'color', line: tok.line, col: tok.col };
      }
      if (tok.type === 'NA') {
        advance();
        // `na(x)` function call support
        if (check('LPAREN')) {
          return { type: 'Ident', name: 'na', line: tok.line, col: tok.col };
        }
        return { type: 'Literal', value: null, kind: 'na', line: tok.line, col: tok.col };
      }
      if (tok.type === 'IDENT') {
        advance();
        return { type: 'Ident', name: tok.value, line: tok.line, col: tok.col };
      }
      if (match('LPAREN')) {
        const expr = parseExpression();
        expect('RPAREN', 'Expected ")"');
        return expr;
      }
      // Tuple literal `[a, b]`
      if (match('LBRACKET')) {
        const items = [];
        while (!check('EOF') && !check('RBRACKET')) {
          items.push(parseExpression());
          if (!match('COMMA')) break;
        }
        expect('RBRACKET', 'Expected "]"');
        return { type: 'TupleExpr', items, line: tok.line, col: tok.col };
      }
      throw new PineError(
        `Unexpected token "${tok.value ?? tok.type}" on line ${tok.line}, col ${tok.col}`,
        tok.line,
        tok.col
      );
    }

    const body = [];
    skipNewlines();
    while (!check('EOF')) {
      if (check('DEDENT')) { advance(); continue; }
      body.push(parseStatement());
      skipNewlines();
    }

    return { type: 'Program', version, body };
  }

  // ===========================================================================
  // 4. STATIC METADATA & INPUT EXTRACTOR (instant UI form generation!)
  // ===========================================================================

  function evalStaticNode(node) {
    if (!node) return undefined;
    if (node.type === 'Literal') return node.value;
    if (node.type === 'UnaryExpr' && node.op === '-') {
      const v = evalStaticNode(node.arg);
      return typeof v === 'number' ? -v : undefined;
    }
    if (node.type === 'UnaryExpr' && node.op === '+') {
      const v = evalStaticNode(node.arg);
      return typeof v === 'number' ? +v : undefined;
    }
    if (node.type === 'Ident') {
      if (['open', 'high', 'low', 'close', 'hl2', 'hlc3', 'ohlc4', 'hlcc4', 'volume'].includes(node.name)) {
        return node.name;
      }
      return undefined;
    }
    if (node.type === 'MemberExpr' && node.object && node.object.type === 'Ident') {
      const ns = PINE_ENUMS[node.object.name];
      if (ns && node.property in ns) return ns[node.property];
    }
    if (node.type === 'CallExpr' && node.callee && node.callee.type === 'MemberExpr' &&
        node.callee.object && node.callee.object.type === 'Ident' && node.callee.object.name === 'color') {
      const fn = node.callee.property;
      const vals = node.args.map(a => evalStaticNode(a.value));
      if (fn === 'new' && typeof vals[0] === 'string') return applyColorTransp(vals[0], vals[1]);
      if (fn === 'rgb') return colorFromRgb(vals[0], vals[1], vals[2], vals[3]);
    }
    if (node.type === 'TupleExpr') {
      return node.items.map(evalStaticNode);
    }
    return undefined;
  }

  function resolveArgsMap(args, paramOrder) {
    const map = {};
    let posIdx = 0;
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a.name) {
        map[a.name] = a.value;
      } else {
        while (posIdx < paramOrder.length && (paramOrder[posIdx] in map)) posIdx++;
        if (posIdx < paramOrder.length) {
          map[paramOrder[posIdx]] = a.value;
          posIdx++;
        }
      }
    }
    return map;
  }

  function analyzePineScript(source) {
    let ast;
    try {
      ast = parsePineScript(source);
    } catch (err) {
      return {
        ok: false,
        error: {
          message: err && err.message ? err.message : String(err),
          line: (err && err.line) || 1,
          col: (err && err.col) || 1
        },
        meta: { title: 'Untitled Pine Script', shorttitle: '', overlay: true, version: 5 },
        inputs: [],
        warnings: []
      };
    }

    const meta = {
      title: 'Untitled Pine Script',
      shorttitle: '',
      overlay: true,
      explicitOverlay: false,
      version: ast.version || 5
    };
    const inputs = [];
    const warnings = [];
    let inputCounter = 0;

    function visit(node, assignedVarName = null) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const item of node) visit(item);
        return;
      }

      if (node.type === 'ImportStub') {
        warnings.push(`Line ${node.line}: External Pine library "${node.raw}" cannot be fetched in-browser.`);
        return;
      }

      if (node.type === 'VarDecl') {
        visit(node.init, node.name);
        return;
      }

      if (node.type === 'CallExpr') {
        const callee = node.callee;
        // indicator(...) / study(...) / strategy(...)
        if (callee.type === 'Ident' && (callee.name === 'indicator' || callee.name === 'study' || callee.name === 'strategy')) {
          const m = resolveArgsMap(node.args, ['title', 'shorttitle', 'overlay', 'format', 'precision']);
          const t = evalStaticNode(m.title);
          const st = evalStaticNode(m.shorttitle);
          const ov = evalStaticNode(m.overlay);
          if (typeof t === 'string' && t.trim()) meta.title = t.trim();
          if (typeof st === 'string' && st.trim()) meta.shorttitle = st.trim();
          if (typeof ov === 'boolean') {
            meta.overlay = ov;
            meta.explicitOverlay = true;
          } else if (callee.name === 'indicator' || callee.name === 'study') {
            // In Pine v5, indicator() defaults overlay=false unless specified; keep true only if no header at all
            meta.overlay = false;
            meta.explicitOverlay = false;
          }
          if (callee.name === 'strategy') {
            warnings.push(`Line ${node.line}: strategy() runs in indicator-overlay mode (strategy orders are visual-only).`);
          }
        }

        // input.*(...) or bare input(...)
        let inputKind = null;
        if (callee.type === 'Ident' && callee.name === 'input') {
          inputKind = 'auto';
        } else if (
          callee.type === 'MemberExpr' &&
          callee.object && callee.object.type === 'Ident' && callee.object.name === 'input'
        ) {
          inputKind = callee.property;
        }
        if (inputKind) {
          const validKinds = ['auto', 'int', 'float', 'bool', 'color', 'string', 'source', 'timeframe', 'session'];
          if (validKinds.includes(inputKind)) {
            const m = resolveArgsMap(node.args, ['defval', 'title', 'minval', 'maxval', 'step', 'options', 'group']);
            let defval = evalStaticNode(m.defval);
            const titleVal = evalStaticNode(m.title);
            const minval = evalStaticNode(m.minval);
            const maxval = evalStaticNode(m.maxval);
            const step = evalStaticNode(m.step);
            const options = evalStaticNode(m.options);
            const group = evalStaticNode(m.group);

            let resolvedType = inputKind;
            if (resolvedType === 'auto') {
              if (typeof defval === 'boolean') resolvedType = 'bool';
              else if (typeof defval === 'number') resolvedType = Number.isInteger(defval) ? 'int' : 'float';
              else if (typeof defval === 'string' && parseCssColorToRgba(defval)) resolvedType = 'color';
              else if (typeof defval === 'string' && ['open', 'high', 'low', 'close', 'hl2', 'hlc3', 'ohlc4', 'volume'].includes(defval)) resolvedType = 'source';
              else resolvedType = 'string';
            }
            if (resolvedType === 'source' && (typeof defval !== 'string' || !defval)) {
              defval = 'close';
            }
            if (resolvedType === 'color' && typeof defval === 'string') {
              const rgba = parseCssColorToRgba(defval);
              if (rgba) {
                defval = '#' + [rgba.r, rgba.g, rgba.b].map(x => x.toString(16).padStart(2, '0')).join('');
              }
            }
            const idx = inputCounter++;
            const key = assignedVarName || `input_${idx}`;
            inputs.push({
              key,
              callSiteId: node.callSiteId,
              type: resolvedType,
              title: (typeof titleVal === 'string' && titleVal.trim()) ? titleVal.trim() : key,
              defval,
              minval: typeof minval === 'number' ? minval : undefined,
              maxval: typeof maxval === 'number' ? maxval : undefined,
              step: typeof step === 'number' ? step : undefined,
              options: Array.isArray(options) ? options : undefined,
              group: typeof group === 'string' ? group : ''
            });
          }
        }
      }

      // Recurse into children
      for (const k of Object.keys(node)) {
        if (k === 'type' || k === 'line' || k === 'col' || k === 'callSiteId') continue;
        const v = node[k];
        if (v && typeof v === 'object') visit(v);
      }
    }

    visit(ast.body);
    return { ok: true, ast, meta, inputs, warnings };
  }

  // ===========================================================================
  // 5. TIMEFRAME RESAMPLING HELPER (for request.security HTF support)
  // ===========================================================================

  function timeframeToSeconds(tfRaw, chartIntervalSec = 60) {
    if (!tfRaw || typeof tfRaw !== 'string') return chartIntervalSec;
    const s = tfRaw.trim().toUpperCase();
    if (!s) return chartIntervalSec;
    if (/^\d+$/.test(s)) return Number(s) * 60;
    const m = s.match(/^(\d+)?([SMHDW])$/);
    if (!m) return chartIntervalSec;
    const n = m[1] ? Number(m[1]) : 1;
    switch (m[2]) {
      case 'S': return n;
      case 'M': return n * 60;
      case 'H': return n * 3600;
      case 'D': return n * 86400;
      case 'W': return n * 604800;
      default: return chartIntervalSec;
    }
  }

  function resampleBarsToTimeframe(bars, targetSec) {
    if (!Array.isArray(bars) || !bars.length || !Number.isFinite(targetSec) || targetSec <= 0) {
      return { htfBars: bars || [], mapToHtfIndex: (bars || []).map((_, i) => i) };
    }
    const htfBars = [];
    const mapToHtfIndex = new Array(bars.length);
    let curBucket = null;
    let curBar = null;

    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const t = Number(b.timeSec || 0);
      const bucket = Math.floor(t / targetSec) * targetSec;
      if (bucket !== curBucket || !curBar) {
        curBucket = bucket;
        curBar = {
          barIndex: htfBars.length,
          timeSec: bucket,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
          volume: Number(b.volume || 0)
        };
        htfBars.push(curBar);
      } else {
        if (b.high > curBar.high) curBar.high = b.high;
        if (b.low < curBar.low) curBar.low = b.low;
        curBar.close = b.close;
        curBar.volume += Number(b.volume || 0);
      }
      mapToHtfIndex[i] = htfBars.length - 1;
    }
    return { htfBars, mapToHtfIndex };
  }

  // ===========================================================================
  // 6. BAR-BY-BAR INTERPRETER & TA STANDARD LIBRARY
  // ===========================================================================

  const BREAK_SIGNAL = { __pineControl: 'break' };
  const CONTINUE_SIGNAL = { __pineControl: 'continue' };

  function runPineScript(sourceOrAst, rawBars, userInputs = {}, env = {}) {
    const startWall = Date.now();
    const maxOps = Math.max(50000, Number(env.maxOps) || 2500000);
    const maxMs = Math.max(50, Number(env.maxMs) || 650);

    let analysis;
    if (sourceOrAst && typeof sourceOrAst === 'object' && sourceOrAst.type === 'Program') {
      analysis = { ok: true, ast: sourceOrAst, meta: env.meta || { title: 'Pine Script', overlay: true, version: 5 }, inputs: env.inputs || [], warnings: [] };
    } else {
      analysis = analyzePineScript(sourceOrAst);
      if (!analysis.ok) {
        return {
          ok: false,
          error: analysis.error,
          meta: analysis.meta,
          inputs: [],
          outputs: createEmptyOutputs()
        };
      }
    }

    const ast = analysis.ast;
    const bars = Array.isArray(rawBars) ? rawBars : [];
    const barCount = bars.length;
    const meta = { ...analysis.meta };
    const outputs = createEmptyOutputs();
    const warnings = [...(analysis.warnings || [])];

    if (barCount === 0) {
      return { ok: true, meta, inputs: analysis.inputs, warnings, outputs, barCount: 0, elapsedMs: 0 };
    }

    // Precompute built-in series arrays for O(1) indexed lookback
    const sOpen = new Array(barCount);
    const sHigh = new Array(barCount);
    const sLow = new Array(barCount);
    const sClose = new Array(barCount);
    const sVolume = new Array(barCount);
    const sHl2 = new Array(barCount);
    const sHlc3 = new Array(barCount);
    const sOhlc4 = new Array(barCount);
    const sHlcc4 = new Array(barCount);
    const sTime = new Array(barCount);
    const sBarIndex = new Array(barCount);

    for (let i = 0; i < barCount; i++) {
      const b = bars[i];
      const o = Number(b.open);
      const h = Number(b.high);
      const l = Number(b.low);
      const c = Number(b.close);
      const v = Number.isFinite(Number(b.volume)) ? Number(b.volume) : 0;
      sOpen[i] = o;
      sHigh[i] = h;
      sLow[i] = l;
      sClose[i] = c;
      sVolume[i] = v;
      sHl2[i] = (h + l) / 2;
      sHlc3[i] = (h + l + c) / 3;
      sOhlc4[i] = (o + h + l + c) / 4;
      sHlcc4[i] = (h + l + c + c) / 4;
      sTime[i] = (Number(b.timeSec) || 0) * 1000;
      sBarIndex[i] = i;
    }

    const builtinSeriesMap = {
      open: sOpen,
      high: sHigh,
      low: sLow,
      close: sClose,
      volume: sVolume,
      hl2: sHl2,
      hlc3: sHlc3,
      ohlc4: sOhlc4,
      hlcc4: sHlcc4,
      time: sTime,
      bar_index: sBarIndex
    };

    const chartIntervalSec = Number(env.barIntervalSec) || (barCount >= 2 ? Math.max(1, (bars[barCount - 1].timeSec - bars[barCount - 2].timeSec)) : 60);
    const symTicker = String(env.symbol || 'SYMBOL').toUpperCase();
    const minTick = Number(env.mintick) > 0 ? Number(env.mintick) : (sClose[barCount - 1] >= 1000 ? 0.1 : (sClose[barCount - 1] >= 1 ? 0.01 : 0.0001));

    // Per-script runtime state across bars
    let currentBar = 0;
    let opCount = 0;
    const callStackKeys = [];

    // Root scope: Map<name, { history: Array, persistent: boolean, isFunc: boolean, funcNode?: AST }>
    const rootScope = new Map();
    // Stateful call-site store: Map<stateKey, Object>
    const callStateStore = new Map();
    // Persistent input overrides indexed by callSiteId and varName
    const inputMetaByCallSite = new Map();
    for (const inp of analysis.inputs || []) {
      inputMetaByCallSite.set(inp.callSiteId, inp);
    }

    // Plot/hline registries keyed by callSiteId so each call produces a single time-aligned series
    const plotByCallSite = new Map();
    const hlineByCallSite = new Map();
    const fillByCallSite = new Map();
    const shapeByCallSite = new Map();
    const charByCallSite = new Map();
    const candleByCallSite = new Map();
    const bgColors = new Array(barCount).fill(null);
    const barColors = new Array(barCount).fill(null);

    // Drawing object pools (lines, boxes, labels, tables)
    let nextDrawId = 1;
    const allLines = [];
    const allBoxes = [];
    const allLabels = [];
    const allTables = [];
    const MAX_DRAW_OBJECTS = 250;

    // Resampled HTF cache for request.security
    const htfResampleCache = new Map();

    function checkBudget(line = 1) {
      opCount++;
      if ((opCount & 4095) === 0) {
        if (opCount > maxOps) {
          throw new PineError(`Execution step limit exceeded (${maxOps.toLocaleString()} ops — check for infinite loop)`, line, 1, 'runtime');
        }
        if (Date.now() - startWall > maxMs) {
          throw new PineError(`Script execution timed out after ${maxMs}ms`, line, 1, 'runtime');
        }
      }
    }

    function getStateKey(callSiteId) {
      if (callStackKeys.length === 0) return `cs:${callSiteId}`;
      return `${callStackKeys.join('>')}|cs:${callSiteId}`;
    }

    function getCallState(callSiteId, initFn) {
      const k = getStateKey(callSiteId);
      let st = callStateStore.get(k);
      if (!st) {
        st = initFn();
        callStateStore.set(k, st);
      }
      return st;
    }

    function getSeriesValueAt(arr, offset = 0) {
      const off = Math.round(toPineNum(offset));
      if (!Number.isFinite(off) || off < 0) return null;
      const idx = currentBar - off;
      if (idx < 0 || idx >= arr.length) return null;
      const v = arr[idx];
      return v === undefined ? null : v;
    }

    // Read a historical series of an expression evaluated at a call site
    function recordSeriesAtCallSite(stateKey, val) {
      let st = callStateStore.get(stateKey);
      if (!st) {
        st = { series: new Array(barCount).fill(null) };
        callStateStore.set(stateKey, st);
      }
      st.series[currentBar] = val;
      return st.series;
    }

    // Scope chain helper: each frame is { vars: Map<name, { history, persistent, val, isFunc, funcNode }>, parent, isRoot }
    function lookupVar(scope, name) {
      let cur = scope;
      while (cur) {
        if (cur.vars.has(name)) return { entry: cur.vars.get(name), frame: cur };
        cur = cur.parent;
      }
      return null;
    }

    function getVarValue(scope, name, offset = 0) {
      if (builtinSeriesMap[name]) {
        return getSeriesValueAt(builtinSeriesMap[name], offset);
      }
      const found = lookupVar(scope, name);
      if (found) {
        const { entry } = found;
        if (entry.isFunc) return entry;
        if (entry.history) {
          return getSeriesValueAt(entry.history, offset);
        }
        return offset === 0 ? entry.val : null;
      }
      // Dynamic time/date getters
      const barTimeMs = sTime[currentBar];
      if (name === 'time_close') return barTimeMs + chartIntervalSec * 1000;
      if (name === 'timenow') return Date.now();
      if (name === 'last_bar_index') return barCount - 1;
      if (name === 'last_bar_time') return sTime[barCount - 1];
      if (name === 'year' || name === 'month' || name === 'dayofmonth' || name === 'dayofweek' || name === 'hour' || name === 'minute' || name === 'second') {
        const d = new Date(barTimeMs);
        if (name === 'year') return d.getUTCFullYear();
        if (name === 'month') return d.getUTCMonth() + 1;
        if (name === 'dayofmonth') return d.getUTCDate();
        if (name === 'dayofweek') return d.getUTCDay() + 1;
        if (name === 'hour') return d.getUTCHours();
        if (name === 'minute') return d.getUTCMinutes();
        if (name === 'second') return d.getUTCSeconds();
      }
      if (name === 'ta') return TA_NS;
      if (name === 'math') return MATH_NS;
      if (name === 'str') return STR_NS;
      if (name === 'array') return ARRAY_NS;
      if (name === 'input') return INPUT_NS;
      if (name === 'request') return REQUEST_NS;
      if (name === 'strategy') return STRATEGY_NS;
      if (name === 'line') return LINE_NS;
      if (name === 'box') return BOX_NS;
      if (name === 'label') return LABEL_NS;
      if (name === 'table') return TABLE_NS;
      if (PINE_ENUMS[name]) return PINE_ENUMS[name];
      if (name === 'syminfo') {
        return {
          ticker: symTicker,
          tickerid: symTicker,
          mintick: minTick,
          pointvalue: 1,
          currency: 'USD',
          basecurrency: symTicker.replace(/(USD|USDT|USDC|PERP)$/i, '') || symTicker
        };
      }
      if (name === 'timeframe') {
        const mins = Math.round(chartIntervalSec / 60);
        const periodStr = chartIntervalSec >= 604800 ? '1W' : (chartIntervalSec >= 86400 ? '1D' : String(Math.max(1, mins)));
        return {
          period: periodStr,
          multiplier: chartIntervalSec >= 86400 ? 1 : Math.max(1, mins),
          isintraday: chartIntervalSec < 86400,
          isminutes: chartIntervalSec < 86400 && chartIntervalSec >= 60,
          isseconds: chartIntervalSec < 60,
          isdaily: chartIntervalSec === 86400,
          isweekly: chartIntervalSec === 604800,
          ismonthly: chartIntervalSec >= 2592000,
          in_seconds: (tf) => timeframeToSeconds(tf || periodStr, chartIntervalSec)
        };
      }
      if (name === 'barstate') {
        return {
          isfirst: currentBar === 0,
          islast: currentBar === barCount - 1,
          isconfirmed: currentBar < barCount - 1,
          isrealtime: currentBar === barCount - 1,
          ishistory: currentBar < barCount - 1,
          isnew: true,
          islastconfirmedhistory: currentBar === Math.max(0, barCount - 2)
        };
      }
      return null;
    }

    function setVarValue(scope, name, val, persistent = false, isReassign = false) {
      if (isReassign) {
        const found = lookupVar(scope, name);
        if (found) {
          found.entry.val = val;
          if (found.entry.history) found.entry.history[currentBar] = val;
          return;
        }
      }
      let entry = scope.vars.get(name);
      if (!entry) {
        entry = {
          history: scope.isRoot ? new Array(barCount).fill(null) : null,
          persistent: Boolean(persistent),
          val
        };
        scope.vars.set(name, entry);
      } else {
        entry.val = val;
        if (persistent) entry.persistent = true;
      }
      if (entry.history) {
        entry.history[currentBar] = val;
      }
    }

    // -------------------------------------------------------------------------
    // BUILT-IN NAMESPACES: math.*, str.*, array.*, ta.*, line.*, box.*, label.*, table.*
    // -------------------------------------------------------------------------

    const MATH_NS = {
      pi: Math.PI,
      e: Math.E,
      phi: 1.618033988749895,
      rphi: 0.618033988749895,
      abs: (x) => (isNaVal(x) ? null : Math.abs(toPineNum(x))),
      acos: (x) => (isNaVal(x) ? null : Math.acos(toPineNum(x))),
      asin: (x) => (isNaVal(x) ? null : Math.asin(toPineNum(x))),
      atan: (x) => (isNaVal(x) ? null : Math.atan(toPineNum(x))),
      ceil: (x) => (isNaVal(x) ? null : Math.ceil(toPineNum(x))),
      cos: (x) => (isNaVal(x) ? null : Math.cos(toPineNum(x))),
      exp: (x) => (isNaVal(x) ? null : Math.exp(toPineNum(x))),
      floor: (x) => (isNaVal(x) ? null : Math.floor(toPineNum(x))),
      log: (x) => (isNaVal(x) || toPineNum(x) <= 0 ? null : Math.log(toPineNum(x))),
      log10: (x) => (isNaVal(x) || toPineNum(x) <= 0 ? null : Math.log10(toPineNum(x))),
      pow: (x, y) => (isNaVal(x) || isNaVal(y) ? null : Math.pow(toPineNum(x), toPineNum(y))),
      sin: (x) => (isNaVal(x) ? null : Math.sin(toPineNum(x))),
      sqrt: (x) => (isNaVal(x) || toPineNum(x) < 0 ? null : Math.sqrt(toPineNum(x))),
      tan: (x) => (isNaVal(x) ? null : Math.tan(toPineNum(x))),
      sign: (x) => (isNaVal(x) ? null : Math.sign(toPineNum(x))),
      todegrees: (x) => (isNaVal(x) ? null : toPineNum(x) * 180 / Math.PI),
      toradians: (x) => (isNaVal(x) ? null : toPineNum(x) * Math.PI / 180),
      round: (x, prec) => {
        if (isNaVal(x)) return null;
        const n = toPineNum(x);
        if (isNaVal(prec)) return Math.round(n);
        const f = Math.pow(10, Math.max(0, Math.min(10, Math.round(toPineNum(prec)))));
        return Math.round(n * f) / f;
      },
      round_to_mintick: (x) => (isNaVal(x) ? null : Math.round(toPineNum(x) / minTick) * minTick),
      max: (...vals) => {
        const nums = vals.map(toPineNum);
        if (nums.some(n => !Number.isFinite(n))) return null;
        return Math.max(...nums);
      },
      min: (...vals) => {
        const nums = vals.map(toPineNum);
        if (nums.some(n => !Number.isFinite(n))) return null;
        return Math.min(...nums);
      },
      avg: (...vals) => {
        const nums = vals.map(toPineNum);
        if (!nums.length || nums.some(n => !Number.isFinite(n))) return null;
        return nums.reduce((a, b) => a + b, 0) / nums.length;
      },
      random: (min = 0, max = 1) => {
        const lo = isNaVal(min) ? 0 : toPineNum(min);
        const hi = isNaVal(max) ? 1 : toPineNum(max);
        return lo + Math.random() * (hi - lo);
      },
      sum: (srcVal, len, callSiteId) => taSum(srcVal, len, callSiteId)
    };

    const STR_NS = {
      tostring: (val, fmt) => {
        if (isNaVal(val)) return 'NaN';
        if (typeof val === 'number') {
          if (fmt === 'mintick') {
            const dec = minTick < 1 ? Math.max(0, Math.ceil(-Math.log10(minTick))) : 0;
            return val.toFixed(dec);
          }
          if (fmt === 'percent') return `${val.toFixed(2)}%`;
          if (typeof fmt === 'string' && fmt.includes('.')) {
            const decPart = fmt.split('.')[1] || '';
            const dec = decPart.replace(/[^0#]/g, '').length;
            return val.toFixed(dec);
          }
          return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4)));
        }
        return String(val);
      },
      tonumber: (s) => {
        if (isNaVal(s)) return null;
        const n = Number(String(s).trim());
        return Number.isFinite(n) ? n : null;
      },
      format: (fmt, ...args) => {
        if (isNaVal(fmt)) return '';
        return String(fmt).replace(/\{(\d+)(?:,number,([^}]+))?\}/g, (_, idxStr, numFmt) => {
          const v = args[Number(idxStr)];
          if (numFmt) return STR_NS.tostring(v, numFmt);
          return STR_NS.tostring(v);
        });
      },
      length: (s) => (isNaVal(s) ? 0 : String(s).length),
      contains: (s, sub) => (!isNaVal(s) && !isNaVal(sub) && String(s).includes(String(sub))),
      startswith: (s, sub) => (!isNaVal(s) && !isNaVal(sub) && String(s).startsWith(String(sub))),
      endswith: (s, sub) => (!isNaVal(s) && !isNaVal(sub) && String(s).endsWith(String(sub))),
      lower: (s) => (isNaVal(s) ? '' : String(s).toLowerCase()),
      upper: (s) => (isNaVal(s) ? '' : String(s).toUpperCase()),
      trim: (s) => (isNaVal(s) ? '' : String(s).trim()),
      replace: (s, t, r) => (isNaVal(s) ? '' : String(s).replace(String(t ?? ''), String(r ?? ''))),
      replace_all: (s, t, r) => (isNaVal(s) ? '' : String(s).split(String(t ?? '')).join(String(r ?? ''))),
      split: (s, sep) => (isNaVal(s) ? [] : String(s).split(String(sep ?? ''))),
      substring: (s, a, b) => (isNaVal(s) ? '' : String(s).slice(Number(a || 0), b === undefined || isNaVal(b) ? undefined : Number(b))),
      pos: (s, sub) => (isNaVal(s) ? -1 : String(s).indexOf(String(sub ?? ''))),
      repeat: (s, count, sep = '') => {
        const n = Math.max(0, Math.min(500, Math.round(toPineNum(count) || 0)));
        return Array(n).fill(String(s ?? '')).join(String(sep ?? ''));
      }
    };

    const makePineArray = (size = 0, initVal = null) => {
      const n = Math.max(0, Math.min(50000, Math.round(toPineNum(size) || 0)));
      const arr = new Array(n).fill(initVal === undefined ? null : initVal);
      arr.__pineArray = true;
      return arr;
    };

    const ARRAY_NS = {
      new: makePineArray,
      new_float: makePineArray,
      new_int: makePineArray,
      new_bool: makePineArray,
      new_string: makePineArray,
      new_color: makePineArray,
      new_line: makePineArray,
      new_box: makePineArray,
      new_label: makePineArray,
      from: (...items) => { const a = items.slice(); a.__pineArray = true; return a; },
      size: (a) => (Array.isArray(a) ? a.length : 0),
      get: (a, idx) => {
        if (!Array.isArray(a)) return null;
        let i = Math.round(toPineNum(idx));
        if (i < 0) i = a.length + i;
        return (i >= 0 && i < a.length) ? a[i] : null;
      },
      set: (a, idx, val) => {
        if (!Array.isArray(a)) return null;
        let i = Math.round(toPineNum(idx));
        if (i < 0) i = a.length + i;
        if (i >= 0 && i < a.length) a[i] = val;
        return val;
      },
      push: (a, val) => { if (Array.isArray(a)) a.push(val); return val; },
      pop: (a) => (Array.isArray(a) && a.length ? a.pop() : null),
      shift: (a) => (Array.isArray(a) && a.length ? a.shift() : null),
      unshift: (a, val) => { if (Array.isArray(a)) a.unshift(val); return val; },
      insert: (a, idx, val) => { if (Array.isArray(a)) a.splice(Math.max(0, Math.round(toPineNum(idx))), 0, val); return val; },
      remove: (a, idx) => {
        if (!Array.isArray(a)) return null;
        let i = Math.round(toPineNum(idx));
        if (i < 0) i = a.length + i;
        if (i < 0 || i >= a.length) return null;
        return a.splice(i, 1)[0];
      },
      clear: (a) => { if (Array.isArray(a)) a.length = 0; return null; },
      copy: (a) => { const c = Array.isArray(a) ? a.slice() : []; c.__pineArray = true; return c; },
      slice: (a, from, to) => { const c = Array.isArray(a) ? a.slice(Math.round(toPineNum(from) || 0), Math.round(toPineNum(to))) : []; c.__pineArray = true; return c; },
      concat: (a, b) => { if (Array.isArray(a) && Array.isArray(b)) a.push(...b); return a; },
      includes: (a, v) => (Array.isArray(a) ? a.includes(v) : false),
      indexof: (a, v) => (Array.isArray(a) ? a.indexOf(v) : -1),
      lastindexof: (a, v) => (Array.isArray(a) ? a.lastIndexOf(v) : -1),
      reverse: (a) => { if (Array.isArray(a)) a.reverse(); return a; },
      sort: (a, ord) => {
        if (!Array.isArray(a)) return a;
        const desc = ord === 'descending';
        a.sort((x, y) => {
          const nx = toPineNum(x), ny = toPineNum(y);
          if (!Number.isFinite(nx) && !Number.isFinite(ny)) return 0;
          if (!Number.isFinite(nx)) return 1;
          if (!Number.isFinite(ny)) return -1;
          return desc ? (ny - nx) : (nx - ny);
        });
        return a;
      },
      first: (a) => (Array.isArray(a) && a.length ? a[0] : null),
      last: (a) => (Array.isArray(a) && a.length ? a[a.length - 1] : null),
      sum: (a) => {
        if (!Array.isArray(a) || !a.length) return null;
        let s = 0, c = 0;
        for (const x of a) { const n = toPineNum(x); if (Number.isFinite(n)) { s += n; c++; } }
        return c ? s : null;
      },
      avg: (a) => {
        if (!Array.isArray(a) || !a.length) return null;
        let s = 0, c = 0;
        for (const x of a) { const n = toPineNum(x); if (Number.isFinite(n)) { s += n; c++; } }
        return c ? s / c : null;
      },
      min: (a) => {
        if (!Array.isArray(a) || !a.length) return null;
        let m = Infinity;
        for (const x of a) { const n = toPineNum(x); if (Number.isFinite(n) && n < m) m = n; }
        return Number.isFinite(m) ? m : null;
      },
      max: (a) => {
        if (!Array.isArray(a) || !a.length) return null;
        let m = -Infinity;
        for (const x of a) { const n = toPineNum(x); if (Number.isFinite(n) && n > m) m = n; }
        return Number.isFinite(m) ? m : null;
      },
      stdev: (a) => {
        if (!Array.isArray(a) || a.length < 2) return null;
        const nums = a.map(toPineNum).filter(Number.isFinite);
        if (!nums.length) return null;
        const mean = nums.reduce((p, q) => p + q, 0) / nums.length;
        const v = nums.reduce((p, q) => p + (q - mean) * (q - mean), 0) / nums.length;
        return Math.sqrt(v);
      },
      median: (a) => {
        if (!Array.isArray(a) || !a.length) return null;
        const nums = a.map(toPineNum).filter(Number.isFinite).sort((x, y) => x - y);
        if (!nums.length) return null;
        const mid = Math.floor(nums.length / 2);
        return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
      },
      fill: (a, val, from = 0, to) => {
        if (Array.isArray(a)) a.fill(val, Math.round(toPineNum(from) || 0), to === undefined ? a.length : Math.round(toPineNum(to)));
        return a;
      },
      join: (a, sep = ',') => (Array.isArray(a) ? a.map(v => STR_NS.tostring(v)).join(String(sep ?? ',')) : '')
    };

    // -------------------------------------------------------------------------
    // TECHNICAL ANALYSIS (ta.*) — Exact Stateful Per-Call-Site Implementations
    // -------------------------------------------------------------------------

    function pushHist(st, val) {
      st.hist[currentBar] = val;
    }

    function taSma(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (!Number.isFinite(len) || currentBar < len - 1) return null;
      let sum = 0;
      for (let k = 0; k < len; k++) {
        const x = st.hist[currentBar - k];
        if (x === null || !Number.isFinite(x)) return null;
        sum += x;
      }
      return sum / len;
    }

    function taSum(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (!Number.isFinite(len) || currentBar < len - 1) return null;
      let sum = 0;
      for (let k = 0; k < len; k++) {
        const x = st.hist[currentBar - k];
        if (x === null || !Number.isFinite(x)) return null;
        sum += x;
      }
      return sum;
    }

    function taEma(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null), prev: null, seedSum: 0, seedCount: 0 }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (!Number.isFinite(v) || !Number.isFinite(len)) return st.prev;
      const alpha = 2 / (len + 1);
      if (st.prev === null) {
        st.seedSum += v;
        st.seedCount++;
        if (st.seedCount < len) return null;
        st.prev = st.seedSum / len;
        return st.prev;
      }
      st.prev = alpha * v + (1 - alpha) * st.prev;
      return st.prev;
    }

    function taRma(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ prev: null, seedSum: 0, seedCount: 0 }));
      const v = toPineNum(srcVal);
      if (!Number.isFinite(v) || !Number.isFinite(len)) return st.prev;
      const alpha = 1 / len;
      if (st.prev === null) {
        st.seedSum += v;
        st.seedCount++;
        if (st.seedCount < len) return null;
        st.prev = st.seedSum / len;
        return st.prev;
      }
      st.prev = alpha * v + (1 - alpha) * st.prev;
      return st.prev;
    }

    function taWma(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (!Number.isFinite(len) || currentBar < len - 1) return null;
      let num = 0, den = 0;
      for (let k = 0; k < len; k++) {
        const x = st.hist[currentBar - k];
        if (x === null || !Number.isFinite(x)) return null;
        const w = len - k;
        num += x * w;
        den += w;
      }
      return den > 0 ? num / den : null;
    }

    function taVwma(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ pv: new Array(barCount).fill(null), vol: new Array(barCount).fill(0) }));
      const v = toPineNum(srcVal);
      const vol = sVolume[currentBar] || 1;
      st.pv[currentBar] = Number.isFinite(v) ? v * vol : null;
      st.vol[currentBar] = vol;
      if (currentBar < len - 1) return null;
      let sumPv = 0, sumV = 0;
      for (let k = 0; k < len; k++) {
        const p = st.pv[currentBar - k];
        if (p === null) return null;
        sumPv += p;
        sumV += st.vol[currentBar - k];
      }
      return sumV > 0 ? sumPv / sumV : null;
    }

    function taHma(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const half = Math.max(1, Math.floor(len / 2));
      const sq = Math.max(1, Math.round(Math.sqrt(len)));
      const w1 = taWma(srcVal, half, `${callSiteId}:h1`);
      const w2 = taWma(srcVal, len, `${callSiteId}:h2`);
      const diff = (w1 !== null && w2 !== null) ? (2 * w1 - w2) : null;
      return taWma(diff, sq, `${callSiteId}:h3`);
    }

    function taTr(handleNa = false) {
      const h = sHigh[currentBar];
      const l = sLow[currentBar];
      if (currentBar === 0) {
        return toPineBool(handleNa) ? (h - l) : null;
      }
      const pc = sClose[currentBar - 1];
      return Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    }

    function taAtr(lenVal, callSiteId) {
      const trVal = taTr(true);
      return taRma(trVal, lenVal, `${callSiteId}:atr`);
    }

    function taRsi(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ prevSrc: null }));
      const v = toPineNum(srcVal);
      let gain = null;
      let loss = null;
      if (Number.isFinite(v) && st.prevSrc !== null) {
        const diff = v - st.prevSrc;
        gain = diff > 0 ? diff : 0;
        loss = diff < 0 ? -diff : 0;
      }
      if (Number.isFinite(v)) st.prevSrc = v;
      const avgGain = taRma(gain, len, `${callSiteId}:rg`);
      const avgLoss = taRma(loss, len, `${callSiteId}:rl`);
      if (avgGain === null || avgLoss === null) return null;
      if (avgLoss === 0) return 100;
      if (avgGain === 0) return 0;
      const rs = avgGain / avgLoss;
      return 100 - 100 / (1 + rs);
    }

    function taStdev(srcVal, lenVal, callSiteId, biased = true) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (currentBar < len - 1) return null;
      let sum = 0;
      for (let k = 0; k < len; k++) {
        const x = st.hist[currentBar - k];
        if (x === null) return null;
        sum += x;
      }
      const mean = sum / len;
      let sq = 0;
      for (let k = 0; k < len; k++) {
        const d = st.hist[currentBar - k] - mean;
        sq += d * d;
      }
      const denom = biased ? len : Math.max(1, len - 1);
      return Math.sqrt(sq / denom);
    }

    function taHighest(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (currentBar < len - 1) return null;
      let best = -Infinity;
      for (let k = 0; k < len; k++) {
        const x = st.hist[currentBar - k];
        if (x === null) return null;
        if (x > best) best = x;
      }
      return best;
    }

    function taLowest(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (currentBar < len - 1) return null;
      let best = Infinity;
      for (let k = 0; k < len; k++) {
        const x = st.hist[currentBar - k];
        if (x === null) return null;
        if (x < best) best = x;
      }
      return best;
    }

    function taHighestBars(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (currentBar < len - 1) return null;
      let best = -Infinity, bestOff = 0;
      for (let k = 0; k < len; k++) {
        const x = st.hist[currentBar - k];
        if (x === null) return null;
        if (x > best) { best = x; bestOff = -k; }
      }
      return bestOff;
    }

    function taLowestBars(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (currentBar < len - 1) return null;
      let best = Infinity, bestOff = 0;
      for (let k = 0; k < len; k++) {
        const x = st.hist[currentBar - k];
        if (x === null) return null;
        if (x < best) { best = x; bestOff = -k; }
      }
      return bestOff;
    }

    function taCrossover(aVal, bVal, callSiteId) {
      const st = getCallState(callSiteId, () => ({ prevA: null, prevB: null }));
      const a = toPineNum(aVal), b = toPineNum(bVal);
      const res = (st.prevA !== null && st.prevB !== null && Number.isFinite(a) && Number.isFinite(b))
        ? (st.prevA <= st.prevB && a > b)
        : false;
      st.prevA = Number.isFinite(a) ? a : null;
      st.prevB = Number.isFinite(b) ? b : null;
      return res;
    }

    function taCrossunder(aVal, bVal, callSiteId) {
      const st = getCallState(callSiteId, () => ({ prevA: null, prevB: null }));
      const a = toPineNum(aVal), b = toPineNum(bVal);
      const res = (st.prevA !== null && st.prevB !== null && Number.isFinite(a) && Number.isFinite(b))
        ? (st.prevA >= st.prevB && a < b)
        : false;
      st.prevA = Number.isFinite(a) ? a : null;
      st.prevB = Number.isFinite(b) ? b : null;
      return res;
    }

    function taCross(aVal, bVal, callSiteId) {
      const st = getCallState(callSiteId, () => ({ prevA: null, prevB: null }));
      const a = toPineNum(aVal), b = toPineNum(bVal);
      const res = (st.prevA !== null && st.prevB !== null && Number.isFinite(a) && Number.isFinite(b))
        ? ((st.prevA <= st.prevB && a > b) || (st.prevA >= st.prevB && a < b))
        : false;
      st.prevA = Number.isFinite(a) ? a : null;
      st.prevB = Number.isFinite(b) ? b : null;
      return res;
    }

    function taChange(srcVal, lenVal = 1, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal) || 1));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      st.hist[currentBar] = srcVal;
      if (currentBar < len) return null;
      const prev = st.hist[currentBar - len];
      if (typeof srcVal === 'number' && typeof prev === 'number') return srcVal - prev;
      if (typeof srcVal === 'boolean' || typeof prev === 'boolean') return srcVal !== prev;
      return (isNaVal(srcVal) || isNaVal(prev)) ? null : (toPineNum(srcVal) - toPineNum(prev));
    }

    function taPivotHigh(srcVal, leftVal, rightVal, callSiteId) {
      const left = Math.max(1, Math.round(toPineNum(leftVal)));
      const right = Math.max(1, Math.round(toPineNum(rightVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      const pivotIdx = currentBar - right;
      if (pivotIdx < left) return null;
      const pivotVal = st.hist[pivotIdx];
      if (pivotVal === null) return null;
      for (let i = pivotIdx - left; i < pivotIdx; i++) {
        if (st.hist[i] === null || st.hist[i] > pivotVal) return null;
      }
      for (let i = pivotIdx + 1; i <= currentBar; i++) {
        if (st.hist[i] === null || st.hist[i] >= pivotVal) return null;
      }
      return pivotVal;
    }

    function taPivotLow(srcVal, leftVal, rightVal, callSiteId) {
      const left = Math.max(1, Math.round(toPineNum(leftVal)));
      const right = Math.max(1, Math.round(toPineNum(rightVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      const pivotIdx = currentBar - right;
      if (pivotIdx < left) return null;
      const pivotVal = st.hist[pivotIdx];
      if (pivotVal === null) return null;
      for (let i = pivotIdx - left; i < pivotIdx; i++) {
        if (st.hist[i] === null || st.hist[i] < pivotVal) return null;
      }
      for (let i = pivotIdx + 1; i <= currentBar; i++) {
        if (st.hist[i] === null || st.hist[i] <= pivotVal) return null;
      }
      return pivotVal;
    }

    function taVwap(srcVal, anchorVal, stdevMultVal, callSiteId) {
      const st = getCallState(callSiteId, () => ({ dayKey: null, sumPv: 0, sumV: 0, sumP2v: 0 }));
      const d = new Date(sTime[currentBar]);
      const dayKey = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
      const resetNow = (anchorVal !== undefined && anchorVal !== null) ? toPineBool(anchorVal) : (st.dayKey !== dayKey);
      if (resetNow || st.dayKey === null) {
        st.dayKey = dayKey;
        st.sumPv = 0;
        st.sumV = 0;
        st.sumP2v = 0;
      }
      const p = Number.isFinite(toPineNum(srcVal)) ? toPineNum(srcVal) : sHlc3[currentBar];
      const v = sVolume[currentBar] > 0 ? sVolume[currentBar] : 1;
      st.sumPv += p * v;
      st.sumV += v;
      st.sumP2v += p * p * v;
      const vwapVal = st.sumV > 0 ? st.sumPv / st.sumV : p;
      if (stdevMultVal !== undefined && !isNaVal(stdevMultVal)) {
        const variance = Math.max(0, st.sumP2v / st.sumV - vwapVal * vwapVal);
        const sd = Math.sqrt(variance) * toPineNum(stdevMultVal);
        return [vwapVal, vwapVal + sd, vwapVal - sd];
      }
      return vwapVal;
    }

    function taSupertrend(factorVal, atrLenVal, callSiteId) {
      const factor = toPineNum(factorVal);
      const atr = taAtr(atrLenVal, `${callSiteId}:st_atr`);
      const st = getCallState(callSiteId, () => ({ prevUpper: null, prevLower: null, prevSt: null, prevDir: 1 }));
      if (atr === null) return [null, 1];
      const hl2 = sHl2[currentBar];
      let upper = hl2 + factor * atr;
      let lower = hl2 - factor * atr;
      const prevClose = currentBar > 0 ? sClose[currentBar - 1] : sClose[currentBar];
      if (st.prevLower !== null && !(lower > st.prevLower || prevClose < st.prevLower)) {
        lower = st.prevLower;
      }
      if (st.prevUpper !== null && !(upper < st.prevUpper || prevClose > st.prevUpper)) {
        upper = st.prevUpper;
      }
      let dir;
      if (st.prevSt === null) {
        dir = 1;
      } else if (st.prevSt === st.prevUpper) {
        dir = sClose[currentBar] > upper ? -1 : 1;
      } else {
        dir = sClose[currentBar] < lower ? 1 : -1;
      }
      const val = dir === -1 ? lower : upper;
      st.prevUpper = upper;
      st.prevLower = lower;
      st.prevSt = val;
      st.prevDir = dir;
      return [val, dir];
    }

    function taMacd(srcVal, fastLen, slowLen, sigLen, callSiteId) {
      const fast = taEma(srcVal, fastLen, `${callSiteId}:mf`);
      const slow = taEma(srcVal, slowLen, `${callSiteId}:ms`);
      const macdLine = (fast !== null && slow !== null) ? (fast - slow) : null;
      const sigLine = taEma(macdLine, sigLen, `${callSiteId}:msig`);
      const hist = (macdLine !== null && sigLine !== null) ? (macdLine - sigLine) : null;
      return [macdLine, sigLine, hist];
    }

    function taBb(srcVal, lenVal, multVal, callSiteId) {
      const basis = taSma(srcVal, lenVal, `${callSiteId}:bbm`);
      const dev = taStdev(srcVal, lenVal, `${callSiteId}:bbd`, true);
      if (basis === null || dev === null) return [null, null, null];
      const m = toPineNum(multVal);
      return [basis, basis + m * dev, basis - m * dev];
    }

    function taKc(srcVal, lenVal, multVal, useTrueRange, callSiteId) {
      const basis = taEma(srcVal, lenVal, `${callSiteId}:kcm`);
      const rangeVal = useTrueRange === false ? (sHigh[currentBar] - sLow[currentBar]) : taTr(true);
      const rangeMa = taRma(rangeVal, lenVal, `${callSiteId}:kcr`);
      if (basis === null || rangeMa === null) return [null, null, null];
      const m = toPineNum(multVal);
      return [basis, basis + m * rangeMa, basis - m * rangeMa];
    }

    function taStoch(srcVal, highVal, lowVal, lenVal, callSiteId) {
      const hh = taHighest(highVal, lenVal, `${callSiteId}:sh`);
      const ll = taLowest(lowVal, lenVal, `${callSiteId}:sl`);
      const s = toPineNum(srcVal);
      if (hh === null || ll === null || !Number.isFinite(s)) return null;
      const denom = hh - ll;
      return denom === 0 ? 50 : 100 * (s - ll) / denom;
    }

    function taValueWhen(condVal, srcVal, occVal, callSiteId) {
      const occ = Math.max(0, Math.round(toPineNum(occVal) || 0));
      const st = getCallState(callSiteId, () => ({ matches: [] }));
      if (toPineBool(condVal)) {
        st.matches.unshift(srcVal);
        if (st.matches.length > 64) st.matches.length = 64;
      }
      return occ < st.matches.length ? st.matches[occ] : null;
    }

    function taBarsSince(condVal, callSiteId) {
      const st = getCallState(callSiteId, () => ({ count: null }));
      if (toPineBool(condVal)) {
        st.count = 0;
      } else if (st.count !== null) {
        st.count++;
      }
      return st.count;
    }

    function taCum(srcVal, callSiteId) {
      const st = getCallState(callSiteId, () => ({ total: 0 }));
      const v = toPineNum(srcVal);
      if (Number.isFinite(v)) st.total += v;
      return st.total;
    }

    function taRising(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (currentBar < len) return false;
      for (let k = 1; k <= len; k++) {
        if (st.hist[currentBar - k] === null || !(v > st.hist[currentBar - k])) return false;
      }
      return true;
    }

    function taFalling(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (currentBar < len) return false;
      for (let k = 1; k <= len; k++) {
        if (st.hist[currentBar - k] === null || !(v < st.hist[currentBar - k])) return false;
      }
      return true;
    }

    function taLinreg(srcVal, lenVal, offsetVal, callSiteId) {
      const len = Math.max(2, Math.round(toPineNum(lenVal)));
      const off = Math.round(toPineNum(offsetVal) || 0);
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (currentBar < len - 1) return null;
      let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
      for (let k = 0; k < len; k++) {
        const y = st.hist[currentBar - (len - 1 - k)];
        if (y === null) return null;
        sumX += k;
        sumY += y;
        sumXY += k * y;
        sumX2 += k * k;
      }
      const denom = len * sumX2 - sumX * sumX;
      if (denom === 0) return sumY / len;
      const slope = (len * sumXY - sumX * sumY) / denom;
      const intercept = (sumY - slope * sumX) / len;
      return intercept + slope * (len - 1 - off);
    }

    function taDmi(diLenVal, adxSmoothVal, callSiteId) {
      const diLen = Math.max(1, Math.round(toPineNum(diLenVal)));
      const adxSmooth = Math.max(1, Math.round(toPineNum(adxSmoothVal)));
      const up = currentBar > 0 ? (sHigh[currentBar] - sHigh[currentBar - 1]) : 0;
      const down = currentBar > 0 ? (sLow[currentBar - 1] - sLow[currentBar]) : 0;
      const plusDm = (up > down && up > 0) ? up : 0;
      const minusDm = (down > up && down > 0) ? down : 0;
      const trur = taRma(taTr(true), diLen, `${callSiteId}:dmitr`);
      const plusRma = taRma(plusDm, diLen, `${callSiteId}:dmip`);
      const minusRma = taRma(minusDm, diLen, `${callSiteId}:dmim`);
      if (!trur || plusRma === null || minusRma === null) return [null, null, null];
      const plusDi = 100 * plusRma / trur;
      const minusDi = 100 * minusRma / trur;
      const sumDi = plusDi + minusDi;
      const dx = sumDi === 0 ? 0 : 100 * Math.abs(plusDi - minusDi) / sumDi;
      const adx = taRma(dx, adxSmooth, `${callSiteId}:adx`);
      return [plusDi, minusDi, adx];
    }

    function taCci(srcVal, lenVal, callSiteId) {
      const len = Math.max(1, Math.round(toPineNum(lenVal)));
      const ma = taSma(srcVal, len, `${callSiteId}:ccima`);
      const st = getCallState(callSiteId, () => ({ hist: new Array(barCount).fill(null) }));
      const v = toPineNum(srcVal);
      pushHist(st, Number.isFinite(v) ? v : null);
      if (ma === null || currentBar < len - 1) return null;
      let mdSum = 0;
      for (let k = 0; k < len; k++) {
        mdSum += Math.abs(st.hist[currentBar - k] - ma);
      }
      const md = mdSum / len;
      return md === 0 ? 0 : (v - ma) / (0.015 * md);
    }

    function taObv(callSiteId) {
      const st = getCallState(callSiteId, () => ({ val: 0 }));
      if (currentBar > 0) {
        if (sClose[currentBar] > sClose[currentBar - 1]) st.val += sVolume[currentBar];
        else if (sClose[currentBar] < sClose[currentBar - 1]) st.val -= sVolume[currentBar];
      }
      return st.val;
    }

    function taSar(startVal, incVal, maxVal, callSiteId) {
      const start = toPineNum(startVal) || 0.02;
      const inc = toPineNum(incVal) || 0.02;
      const maxAf = toPineNum(maxVal) || 0.2;
      const st = getCallState(callSiteId, () => ({ sar: null, isLong: true, af: start, ep: null }));
      if (currentBar === 0) return null;
      if (currentBar === 1) {
        st.isLong = sClose[1] >= sClose[0];
        st.ep = st.isLong ? sHigh[1] : sLow[1];
        st.sar = st.isLong ? sLow[0] : sHigh[0];
        st.af = start;
        return st.sar;
      }
      let nextSar = st.sar + st.af * (st.ep - st.sar);
      if (st.isLong) {
        nextSar = Math.min(nextSar, sLow[currentBar - 1], sLow[currentBar - 2]);
        if (sLow[currentBar] < nextSar) {
          st.isLong = false;
          nextSar = st.ep;
          st.ep = sLow[currentBar];
          st.af = start;
        } else if (sHigh[currentBar] > st.ep) {
          st.ep = sHigh[currentBar];
          st.af = Math.min(maxAf, st.af + inc);
        }
      } else {
        nextSar = Math.max(nextSar, sHigh[currentBar - 1], sHigh[currentBar - 2]);
        if (sHigh[currentBar] > nextSar) {
          st.isLong = true;
          nextSar = st.ep;
          st.ep = sHigh[currentBar];
          st.af = start;
        } else if (sLow[currentBar] < st.ep) {
          st.ep = sLow[currentBar];
          st.af = Math.min(maxAf, st.af + inc);
        }
      }
      st.sar = nextSar;
      return nextSar;
    }

    const TA_NS = { __pineNs: 'ta' };
    const INPUT_NS = { __pineNs: 'input' };
    const REQUEST_NS = { __pineNs: 'request' };
    const STRATEGY_NS = { __pineNs: 'strategy', long: 'long', short: 'short' };
    const LINE_NS = { ...PINE_ENUMS.line, __pineNs: 'line', all: allLines };
    const BOX_NS = { __pineNs: 'box', all: allBoxes };
    const LABEL_NS = { ...PINE_ENUMS.label, __pineNs: 'label', all: allLabels };
    const TABLE_NS = { __pineNs: 'table', all: allTables };

    function evalArgMap(callNode, scope, paramOrder) {
      const m = resolveArgsMap(callNode.args, paramOrder);
      const out = {};
      for (const k of Object.keys(m)) {
        out[k] = evalExpr(m[k], scope);
      }
      return out;
    }

    function evalPositionalArgs(callNode, scope) {
      return callNode.args.map(a => evalExpr(a.value, scope));
    }

    function handleTaCall(fnName, callNode, scope) {
      const id = callNode.callSiteId;
      switch (fnName) {
        case 'sma': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taSma(a.source, a.length, id); }
        case 'ema': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taEma(a.source, a.length, id); }
        case 'rma': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taRma(a.source, a.length, id); }
        case 'wma': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taWma(a.source, a.length, id); }
        case 'vwma': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taVwma(a.source, a.length, id); }
        case 'hma': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taHma(a.source, a.length, id); }
        case 'tr': { const a = evalArgMap(callNode, scope, ['handle_na']); return taTr(a.handle_na); }
        case 'atr': { const a = evalArgMap(callNode, scope, ['length']); return taAtr(a.length, id); }
        case 'rsi': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taRsi(a.source, a.length, id); }
        case 'stdev': { const a = evalArgMap(callNode, scope, ['source', 'length', 'biased']); return taStdev(a.source, a.length, id, a.biased !== false); }
        case 'variance': { const s = handleTaCall('stdev', callNode, scope); return s === null ? null : s * s; }
        case 'dev': {
          const a = evalArgMap(callNode, scope, ['source', 'length']);
          const ma = taSma(a.source, a.length, `${id}:dm`);
          const st = getCallState(`${id}:dh`, () => ({ hist: new Array(barCount).fill(null) }));
          const v = toPineNum(a.source);
          pushHist(st, Number.isFinite(v) ? v : null);
          const len = Math.max(1, Math.round(toPineNum(a.length)));
          if (ma === null || currentBar < len - 1) return null;
          let s = 0;
          for (let k = 0; k < len; k++) s += Math.abs(st.hist[currentBar - k] - ma);
          return s / len;
        }
        case 'highest': {
          if (callNode.args.length === 1) {
            const a = evalArgMap(callNode, scope, ['length']);
            return taHighest(sHigh[currentBar], a.length, id);
          }
          const a = evalArgMap(callNode, scope, ['source', 'length']);
          return taHighest(a.source, a.length, id);
        }
        case 'lowest': {
          if (callNode.args.length === 1) {
            const a = evalArgMap(callNode, scope, ['length']);
            return taLowest(sLow[currentBar], a.length, id);
          }
          const a = evalArgMap(callNode, scope, ['source', 'length']);
          return taLowest(a.source, a.length, id);
        }
        case 'highestbars': {
          if (callNode.args.length === 1) {
            const a = evalArgMap(callNode, scope, ['length']);
            return taHighestBars(sHigh[currentBar], a.length, id);
          }
          const a = evalArgMap(callNode, scope, ['source', 'length']);
          return taHighestBars(a.source, a.length, id);
        }
        case 'lowestbars': {
          if (callNode.args.length === 1) {
            const a = evalArgMap(callNode, scope, ['length']);
            return taLowestBars(sLow[currentBar], a.length, id);
          }
          const a = evalArgMap(callNode, scope, ['source', 'length']);
          return taLowestBars(a.source, a.length, id);
        }
        case 'crossover': { const a = evalArgMap(callNode, scope, ['source1', 'source2']); return taCrossover(a.source1, a.source2, id); }
        case 'crossunder': { const a = evalArgMap(callNode, scope, ['source1', 'source2']); return taCrossunder(a.source1, a.source2, id); }
        case 'cross': { const a = evalArgMap(callNode, scope, ['source1', 'source2']); return taCross(a.source1, a.source2, id); }
        case 'change': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taChange(a.source, a.length === undefined ? 1 : a.length, id); }
        case 'mom': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taChange(a.source, a.length, id); }
        case 'roc': {
          const a = evalArgMap(callNode, scope, ['source', 'length']);
          const len = Math.max(1, Math.round(toPineNum(a.length) || 1));
          const st = getCallState(id, () => ({ hist: new Array(barCount).fill(null) }));
          const v = toPineNum(a.source);
          pushHist(st, Number.isFinite(v) ? v : null);
          if (currentBar < len || st.hist[currentBar - len] === null || st.hist[currentBar - len] === 0) return null;
          return 100 * (v - st.hist[currentBar - len]) / st.hist[currentBar - len];
        }
        case 'pivothigh': {
          if (callNode.args.length === 2) {
            const a = evalArgMap(callNode, scope, ['leftbars', 'rightbars']);
            return taPivotHigh(sHigh[currentBar], a.leftbars, a.rightbars, id);
          }
          const a = evalArgMap(callNode, scope, ['source', 'leftbars', 'rightbars']);
          return taPivotHigh(a.source, a.leftbars, a.rightbars, id);
        }
        case 'pivotlow': {
          if (callNode.args.length === 2) {
            const a = evalArgMap(callNode, scope, ['leftbars', 'rightbars']);
            return taPivotLow(sLow[currentBar], a.leftbars, a.rightbars, id);
          }
          const a = evalArgMap(callNode, scope, ['source', 'leftbars', 'rightbars']);
          return taPivotLow(a.source, a.leftbars, a.rightbars, id);
        }
        case 'vwap': {
          if (callNode.args.length === 0) return taVwap(sHlc3[currentBar], null, undefined, id);
          const a = evalArgMap(callNode, scope, ['source', 'anchor', 'stdev_mult']);
          return taVwap(a.source, a.anchor, a.stdev_mult, id);
        }
        case 'supertrend': { const a = evalArgMap(callNode, scope, ['factor', 'atrPeriod']); return taSupertrend(a.factor, a.atrPeriod, id); }
        case 'macd': { const a = evalArgMap(callNode, scope, ['source', 'fastlen', 'slowlen', 'siglen']); return taMacd(a.source, a.fastlen, a.slowlen, a.siglen, id); }
        case 'bb': { const a = evalArgMap(callNode, scope, ['series', 'length', 'mult']); return taBb(a.series, a.length, a.mult, id); }
        case 'bbw': {
          const [mid, up, lo] = handleTaCall('bb', callNode, scope);
          return (mid && up !== null && lo !== null) ? ((up - lo) / mid) : null;
        }
        case 'kc': { const a = evalArgMap(callNode, scope, ['series', 'length', 'mult', 'useTrueRange']); return taKc(a.series, a.length, a.mult, a.useTrueRange, id); }
        case 'stoch': { const a = evalArgMap(callNode, scope, ['source', 'high', 'low', 'length']); return taStoch(a.source, a.high, a.low, a.length, id); }
        case 'valuewhen': { const a = evalArgMap(callNode, scope, ['condition', 'source', 'occurrence']); return taValueWhen(a.condition, a.source, a.occurrence, id); }
        case 'barssince': { const a = evalArgMap(callNode, scope, ['condition']); return taBarsSince(a.condition, id); }
        case 'cum': { const a = evalArgMap(callNode, scope, ['source']); return taCum(a.source, id); }
        case 'rising': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taRising(a.source, a.length, id); }
        case 'falling': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taFalling(a.source, a.length, id); }
        case 'linreg': { const a = evalArgMap(callNode, scope, ['source', 'length', 'offset']); return taLinreg(a.source, a.length, a.offset, id); }
        case 'dmi': { const a = evalArgMap(callNode, scope, ['diLength', 'adxSmoothing']); return taDmi(a.diLength, a.adxSmoothing, id); }
        case 'cci': { const a = evalArgMap(callNode, scope, ['source', 'length']); return taCci(a.source, a.length, id); }
        case 'obv': return taObv(id);
        case 'sar': { const a = evalArgMap(callNode, scope, ['start', 'inc', 'max']); return taSar(a.start, a.inc, a.max, id); }
        case 'range': {
          const a = evalArgMap(callNode, scope, ['source', 'length']);
          const hi = taHighest(a.source, a.length, `${id}:rh`);
          const lo = taLowest(a.source, a.length, `${id}:rl`);
          return (hi !== null && lo !== null) ? (hi - lo) : null;
        }
        case 'wpr': {
          const a = evalArgMap(callNode, scope, ['length']);
          const hh = taHighest(sHigh[currentBar], a.length, `${id}:wh`);
          const ll = taLowest(sLow[currentBar], a.length, `${id}:wl`);
          if (hh === null || ll === null || hh === ll) return null;
          return -100 * (hh - sClose[currentBar]) / (hh - ll);
        }
        case 'median': {
          const a = evalArgMap(callNode, scope, ['source', 'length']);
          const len = Math.max(1, Math.round(toPineNum(a.length)));
          const st = getCallState(id, () => ({ hist: new Array(barCount).fill(null) }));
          const v = toPineNum(a.source);
          pushHist(st, Number.isFinite(v) ? v : null);
          if (currentBar < len - 1) return null;
          const slice = [];
          for (let k = 0; k < len; k++) {
            const x = st.hist[currentBar - k];
            if (x === null) return null;
            slice.push(x);
          }
          slice.sort((p, q) => p - q);
          const mid = Math.floor(slice.length / 2);
          return slice.length % 2 ? slice[mid] : (slice[mid - 1] + slice[mid]) / 2;
        }
        case 'swma': {
          const a = evalArgMap(callNode, scope, ['source']);
          const st = getCallState(id, () => ({ hist: new Array(barCount).fill(null) }));
          const v = toPineNum(a.source);
          pushHist(st, Number.isFinite(v) ? v : null);
          if (currentBar < 3) return null;
          const x0 = st.hist[currentBar], x1 = st.hist[currentBar - 1], x2 = st.hist[currentBar - 2], x3 = st.hist[currentBar - 3];
          if (x0 === null || x1 === null || x2 === null || x3 === null) return null;
          return (x3 + 2 * x2 + 2 * x1 + x0) / 6;
        }
        default:
          return null;
      }
    }

    function handleInputCall(kind, callNode, scope) {
      const m = evalArgMap(callNode, scope, ['defval', 'title', 'minval', 'maxval', 'step', 'options', 'group']);
      const inpMeta = inputMetaByCallSite.get(callNode.callSiteId);
      if (inpMeta && userInputs && Object.prototype.hasOwnProperty.call(userInputs, inpMeta.key)) {
        const override = userInputs[inpMeta.key];
        if (inpMeta.type === 'source' && typeof override === 'string' && builtinSeriesMap[override]) {
          return builtinSeriesMap[override][currentBar];
        }
        if (inpMeta.type === 'int') return Math.round(Number(override));
        if (inpMeta.type === 'float') return Number(override);
        if (inpMeta.type === 'bool') return Boolean(override);
        return override;
      }
      if (kind === 'source') {
        if (typeof m.defval === 'string' && builtinSeriesMap[m.defval]) {
          return builtinSeriesMap[m.defval][currentBar];
        }
        return m.defval !== undefined ? m.defval : sClose[currentBar];
      }
      return m.defval;
    }

    function handleLineCall(fn, callNode, scope, selfObj = null) {
      const args = selfObj ? [selfObj, ...evalPositionalArgs(callNode, scope)] : null;
      if (fn === 'new') {
        const a = evalArgMap(callNode, scope, ['x1', 'y1', 'x2', 'y2', 'xloc', 'extend', 'color', 'style', 'width']);
        const obj = {
          __pineType: 'line',
          id: nextDrawId++,
          x1: toPineNum(a.x1),
          y1: toPineNum(a.y1),
          x2: toPineNum(a.x2),
          y2: toPineNum(a.y2),
          xloc: a.xloc || 'bar_index',
          extend: a.extend || 'none',
          color: a.color || '#2962ff',
          style: a.style || 'solid',
          width: isNaVal(a.width) ? 1 : Math.max(1, Math.min(6, toPineNum(a.width))),
          deleted: false
        };
        allLines.push(obj);
        if (allLines.length > MAX_DRAW_OBJECTS) allLines.shift();
        return obj;
      }
      const p = args || evalPositionalArgs(callNode, scope);
      const l = p[0];
      if (!l || l.__pineType !== 'line') return null;
      switch (fn) {
        case 'set_xy1': l.x1 = toPineNum(p[1]); l.y1 = toPineNum(p[2]); return l;
        case 'set_xy2': l.x2 = toPineNum(p[1]); l.y2 = toPineNum(p[2]); return l;
        case 'set_x1': l.x1 = toPineNum(p[1]); return l;
        case 'set_y1': l.y1 = toPineNum(p[1]); return l;
        case 'set_x2': l.x2 = toPineNum(p[1]); return l;
        case 'set_y2': l.y2 = toPineNum(p[1]); return l;
        case 'set_color': l.color = p[1]; return l;
        case 'set_style': l.style = p[1]; return l;
        case 'set_width': l.width = Math.max(1, Math.min(6, toPineNum(p[1]) || 1)); return l;
        case 'set_extend': l.extend = p[1]; return l;
        case 'set_xloc': l.x1 = toPineNum(p[1]); l.x2 = toPineNum(p[2]); l.xloc = p[3]; return l;
        case 'get_x1': return l.x1;
        case 'get_y1': return l.y1;
        case 'get_x2': return l.x2;
        case 'get_y2': return l.y2;
        case 'get_price': {
          const x = toPineNum(p[1]);
          if (l.x2 === l.x1) return l.y1;
          return l.y1 + (l.y2 - l.y1) * ((x - l.x1) / (l.x2 - l.x1));
        }
        case 'delete': {
          l.deleted = true;
          const idx = allLines.indexOf(l);
          if (idx >= 0) allLines.splice(idx, 1);
          return null;
        }
        case 'copy': {
          const c = { ...l, id: nextDrawId++, deleted: false };
          allLines.push(c);
          return c;
        }
        default: return null;
      }
    }

    function handleBoxCall(fn, callNode, scope, selfObj = null) {
      const args = selfObj ? [selfObj, ...evalPositionalArgs(callNode, scope)] : null;
      if (fn === 'new') {
        const a = evalArgMap(callNode, scope, [
          'left', 'top', 'right', 'bottom', 'border_color', 'border_width', 'border_style',
          'extend', 'xloc', 'bgcolor', 'text', 'text_size', 'text_color', 'text_halign', 'text_valign'
        ]);
        const obj = {
          __pineType: 'box',
          id: nextDrawId++,
          left: toPineNum(a.left),
          top: toPineNum(a.top),
          right: toPineNum(a.right),
          bottom: toPineNum(a.bottom),
          border_color: a.border_color || '#2962ff',
          border_width: isNaVal(a.border_width) ? 1 : Math.max(0, Math.min(6, toPineNum(a.border_width))),
          border_style: a.border_style || 'solid',
          extend: a.extend || 'none',
          xloc: a.xloc || 'bar_index',
          bgcolor: a.bgcolor !== undefined ? a.bgcolor : 'rgba(41, 98, 255, 0.2)',
          text: isNaVal(a.text) ? '' : String(a.text),
          text_size: a.text_size || 'auto',
          text_color: a.text_color || '#e2e8f0',
          text_halign: a.text_halign || 'center',
          text_valign: a.text_valign || 'center',
          deleted: false
        };
        allBoxes.push(obj);
        if (allBoxes.length > MAX_DRAW_OBJECTS) allBoxes.shift();
        return obj;
      }
      const p = args || evalPositionalArgs(callNode, scope);
      const b = p[0];
      if (!b || b.__pineType !== 'box') return null;
      switch (fn) {
        case 'set_left': b.left = toPineNum(p[1]); return b;
        case 'set_right': b.right = toPineNum(p[1]); return b;
        case 'set_top': b.top = toPineNum(p[1]); return b;
        case 'set_bottom': b.bottom = toPineNum(p[1]); return b;
        case 'set_lefttop': b.left = toPineNum(p[1]); b.top = toPineNum(p[2]); return b;
        case 'set_rightbottom': b.right = toPineNum(p[1]); b.bottom = toPineNum(p[2]); return b;
        case 'set_bgcolor': b.bgcolor = p[1]; return b;
        case 'set_border_color': b.border_color = p[1]; return b;
        case 'set_border_width': b.border_width = Math.max(0, Math.min(6, toPineNum(p[1]) || 0)); return b;
        case 'set_border_style': b.border_style = p[1]; return b;
        case 'set_extend': b.extend = p[1]; return b;
        case 'set_text': b.text = isNaVal(p[1]) ? '' : String(p[1]); return b;
        case 'set_text_color': b.text_color = p[1]; return b;
        case 'set_text_size': b.text_size = p[1]; return b;
        case 'set_text_halign': b.text_halign = p[1]; return b;
        case 'set_text_valign': b.text_valign = p[1]; return b;
        case 'get_left': return b.left;
        case 'get_right': return b.right;
        case 'get_top': return b.top;
        case 'get_bottom': return b.bottom;
        case 'delete': {
          b.deleted = true;
          const idx = allBoxes.indexOf(b);
          if (idx >= 0) allBoxes.splice(idx, 1);
          return null;
        }
        case 'copy': {
          const c = { ...b, id: nextDrawId++, deleted: false };
          allBoxes.push(c);
          return c;
        }
        default: return null;
      }
    }

    function handleLabelCall(fn, callNode, scope, selfObj = null) {
      const args = selfObj ? [selfObj, ...evalPositionalArgs(callNode, scope)] : null;
      if (fn === 'new') {
        const a = evalArgMap(callNode, scope, [
          'x', 'y', 'text', 'xloc', 'yloc', 'color', 'style', 'textcolor', 'size', 'textalign', 'tooltip'
        ]);
        const obj = {
          __pineType: 'label',
          id: nextDrawId++,
          x: toPineNum(a.x),
          y: toPineNum(a.y),
          text: isNaVal(a.text) ? '' : String(a.text),
          xloc: a.xloc || 'bar_index',
          yloc: a.yloc || 'price',
          color: a.color !== undefined ? a.color : '#2962ff',
          style: a.style || 'label_down',
          textcolor: a.textcolor || '#ffffff',
          size: a.size || 'normal',
          textalign: a.textalign || 'center',
          tooltip: isNaVal(a.tooltip) ? '' : String(a.tooltip),
          deleted: false
        };
        allLabels.push(obj);
        if (allLabels.length > MAX_DRAW_OBJECTS) allLabels.shift();
        return obj;
      }
      const p = args || evalPositionalArgs(callNode, scope);
      const lb = p[0];
      if (!lb || lb.__pineType !== 'label') return null;
      switch (fn) {
        case 'set_xy': lb.x = toPineNum(p[1]); lb.y = toPineNum(p[2]); return lb;
        case 'set_x': lb.x = toPineNum(p[1]); return lb;
        case 'set_y': lb.y = toPineNum(p[1]); return lb;
        case 'set_text': lb.text = isNaVal(p[1]) ? '' : String(p[1]); return lb;
        case 'set_color': lb.color = p[1]; return lb;
        case 'set_textcolor': lb.textcolor = p[1]; return lb;
        case 'set_style': lb.style = p[1]; return lb;
        case 'set_size': lb.size = p[1]; return lb;
        case 'set_yloc': lb.yloc = p[1]; return lb;
        case 'set_tooltip': lb.tooltip = isNaVal(p[1]) ? '' : String(p[1]); return lb;
        case 'get_x': return lb.x;
        case 'get_y': return lb.y;
        case 'get_text': return lb.text;
        case 'delete': {
          lb.deleted = true;
          const idx = allLabels.indexOf(lb);
          if (idx >= 0) allLabels.splice(idx, 1);
          return null;
        }
        case 'copy': {
          const c = { ...lb, id: nextDrawId++, deleted: false };
          allLabels.push(c);
          return c;
        }
        default: return null;
      }
    }

    function handleTableCall(fn, callNode, scope, selfObj = null) {
      if (fn === 'new') {
        const a = evalArgMap(callNode, scope, ['position', 'columns', 'rows', 'bgcolor', 'frame_color', 'frame_width', 'border_color', 'border_width']);
        const cols = Math.max(1, Math.min(20, Math.round(toPineNum(a.columns) || 1)));
        const rows = Math.max(1, Math.min(30, Math.round(toPineNum(a.rows) || 1)));
        const obj = {
          __pineType: 'table',
          id: nextDrawId++,
          position: a.position || 'top_right',
          columns: cols,
          rows,
          bgcolor: a.bgcolor || 'rgba(15, 23, 42, 0.9)',
          frame_color: a.frame_color || 'rgba(148, 163, 184, 0.35)',
          frame_width: isNaVal(a.frame_width) ? 1 : toPineNum(a.frame_width),
          border_color: a.border_color || 'rgba(148, 163, 184, 0.2)',
          border_width: isNaVal(a.border_width) ? 1 : toPineNum(a.border_width),
          cells: new Map()
        };
        allTables.push(obj);
        if (allTables.length > 8) allTables.shift();
        return obj;
      }
      if (fn === 'cell') {
        const paramOrder = selfObj
          ? ['column', 'row', 'text', 'width', 'height', 'text_color', 'text_halign', 'text_valign', 'text_size', 'bgcolor', 'tooltip']
          : ['table_id', 'column', 'row', 'text', 'width', 'height', 'text_color', 'text_halign', 'text_valign', 'text_size', 'bgcolor', 'tooltip'];
        const a = evalArgMap(callNode, scope, paramOrder);
        const tbl = selfObj || a.table_id;
        if (!tbl || tbl.__pineType !== 'table') return null;
        const c = Math.round(toPineNum(a.column));
        const r = Math.round(toPineNum(a.row));
        if (!Number.isFinite(c) || !Number.isFinite(r)) return null;
        tbl.cells.set(`${c},${r}`, {
          col: c,
          row: r,
          text: isNaVal(a.text) ? '' : String(a.text),
          text_color: a.text_color || '#f8fafc',
          bgcolor: a.bgcolor || null,
          text_size: a.text_size || 'small',
          text_halign: a.text_halign || 'left'
        });
        return tbl;
      }
      const p = selfObj ? [selfObj, ...evalPositionalArgs(callNode, scope)] : evalPositionalArgs(callNode, scope);
      const tbl = p[0];
      if (!tbl || tbl.__pineType !== 'table') return null;
      if (fn === 'clear') {
        tbl.cells.clear();
        return tbl;
      }
      if (fn === 'delete') {
        const idx = allTables.indexOf(tbl);
        if (idx >= 0) allTables.splice(idx, 1);
        return null;
      }
      if (fn === 'cell_set_text' || fn === 'cell_set_bgcolor' || fn === 'cell_set_text_color' || fn === 'cell_set_text_size') {
        const key = `${Math.round(toPineNum(p[1]))},${Math.round(toPineNum(p[2]))}`;
        const existing = tbl.cells.get(key) || { col: Math.round(toPineNum(p[1])), row: Math.round(toPineNum(p[2])), text: '', text_color: '#f8fafc', bgcolor: null, text_size: 'small', text_halign: 'left' };
        if (fn === 'cell_set_text') existing.text = isNaVal(p[3]) ? '' : String(p[3]);
        if (fn === 'cell_set_bgcolor') existing.bgcolor = p[3];
        if (fn === 'cell_set_text_color') existing.text_color = p[3];
        if (fn === 'cell_set_text_size') existing.text_size = p[3];
        tbl.cells.set(key, existing);
        return tbl;
      }
      return null;
    }

    function handleRequestSecurity(callNode, scope) {
      const m = resolveArgsMap(callNode.args, ['symbol', 'timeframe', 'expression', 'gaps', 'lookahead']);
      const tfStr = String(evalExpr(m.timeframe, scope) || '');
      const targetSec = timeframeToSeconds(tfStr, chartIntervalSec);
      const cacheKey = `sec:${callNode.callSiteId}:${targetSec}`;

      // Precompute resampled HTF sub-run once per call site!
      let secState = callStateStore.get(cacheKey);
      if (!secState) {
        if (targetSec <= chartIntervalSec || !m.expression) {
          secState = { passthrough: true };
        } else {
          let resampled = htfResampleCache.get(targetSec);
          if (!resampled) {
            resampled = resampleBarsToTimeframe(bars, targetSec);
            htfResampleCache.set(targetSec, resampled);
          }
          // Evaluate expression AST on the resampled HTF bars by running a miniature mini-program
          const miniAst = {
            type: 'Program',
            version: ast.version,
            body: [{
              type: 'ExprStmt',
              expr: {
                type: 'CallExpr',
                callee: { type: 'Ident', name: 'plot', line: 1, col: 1 },
                args: [{ name: null, value: m.expression }],
                callSiteId: 999999,
                line: 1,
                col: 1
              },
              line: 1,
              col: 1
            }]
          };
          const subRes = runPineScript(miniAst, resampled.htfBars, userInputs, {
            ...env,
            barIntervalSec: targetSec,
            maxOps: Math.floor(maxOps / 4),
            maxMs: Math.floor(maxMs / 2)
          });
          const values = (subRes.ok && subRes.outputs && subRes.outputs.plots[0])
            ? subRes.outputs.plots[0].values
            : new Array(resampled.htfBars.length).fill(null);
          secState = { passthrough: false, mapToHtfIndex: resampled.mapToHtfIndex, values };
        }
        callStateStore.set(cacheKey, secState);
      }

      if (secState.passthrough) {
        return m.expression ? evalExpr(m.expression, scope) : null;
      }
      const htfIdx = secState.mapToHtfIndex[currentBar];
      return (htfIdx !== undefined && htfIdx >= 0 && htfIdx < secState.values.length)
        ? secState.values[htfIdx]
        : null;
    }

    // -------------------------------------------------------------------------
    // BUILT-IN TOP-LEVEL FUNCTIONS (plot, hline, fill, plotshape, etc.)
    // -------------------------------------------------------------------------

    function handleTopLevelBuiltin(name, callNode, scope) {
      const id = callNode.callSiteId;
      switch (name) {
        case 'indicator':
        case 'study':
        case 'strategy': {
          if (currentBar === 0) {
            const a = evalArgMap(callNode, scope, ['title', 'shorttitle', 'overlay', 'format', 'precision']);
            if (typeof a.title === 'string' && a.title.trim()) meta.title = a.title.trim();
            if (typeof a.shorttitle === 'string' && a.shorttitle.trim()) meta.shorttitle = a.shorttitle.trim();
            if (typeof a.overlay === 'boolean') meta.overlay = a.overlay;
          }
          return null;
        }
        case 'input':
          return handleInputCall('auto', callNode, scope);
        case 'na': {
          const p = evalPositionalArgs(callNode, scope);
          return isNaVal(p[0]);
        }
        case 'nz': {
          const p = evalPositionalArgs(callNode, scope);
          return isNaVal(p[0]) ? (p.length >= 2 ? p[1] : 0) : p[0];
        }
        case 'fixnan': {
          const p = evalPositionalArgs(callNode, scope);
          const st = getCallState(id, () => ({ last: null }));
          if (!isNaVal(p[0])) st.last = p[0];
          return st.last;
        }
        case 'int': { const p = evalPositionalArgs(callNode, scope); return isNaVal(p[0]) ? null : Math.trunc(toPineNum(p[0])); }
        case 'float': { const p = evalPositionalArgs(callNode, scope); return isNaVal(p[0]) ? null : toPineNum(p[0]); }
        case 'bool': { const p = evalPositionalArgs(callNode, scope); return toPineBool(p[0]); }
        case 'string': { const p = evalPositionalArgs(callNode, scope); return isNaVal(p[0]) ? '' : String(p[0]); }
        case 'color': { const p = evalPositionalArgs(callNode, scope); return applyColorTransp(p[0], p[1]); }
        case 'timestamp': {
          const p = evalPositionalArgs(callNode, scope);
          if (p.length === 1 && typeof p[0] === 'string') return Date.parse(p[0]);
          const nums = p.filter(x => typeof x === 'number');
          return Date.UTC(nums[0] || 1970, (nums[1] || 1) - 1, nums[2] || 1, nums[3] || 0, nums[4] || 0, nums[5] || 0);
        }
        case 'plot': {
          const a = evalArgMap(callNode, scope, [
            'series', 'title', 'color', 'linewidth', 'style', 'trackprice', 'histbase',
            'offset', 'join', 'editable', 'show_last', 'display', 'force_overlay', 'transp'
          ]);
          let rec = plotByCallSite.get(id);
          if (!rec) {
            rec = {
              __pineType: 'plot',
              id,
              title: (typeof a.title === 'string' && a.title) ? a.title : `Plot ${plotByCallSite.size + 1}`,
              style: a.style || 'line',
              linewidth: isNaVal(a.linewidth) ? 1.5 : Math.max(1, Math.min(6, toPineNum(a.linewidth))),
              offset: isNaVal(a.offset) ? 0 : Math.round(toPineNum(a.offset)),
              histbase: isNaVal(a.histbase) ? 0 : toPineNum(a.histbase),
              trackprice: toPineBool(a.trackprice),
              display: a.display || 'all',
              forceOverlay: toPineBool(a.force_overlay),
              values: new Array(barCount).fill(null),
              colors: new Array(barCount).fill(null)
            };
            plotByCallSite.set(id, rec);
            outputs.plots.push(rec);
          }
          const numVal = toPineNum(a.series);
          rec.values[currentBar] = Number.isFinite(numVal) ? numVal : null;
          let col = a.color !== undefined ? a.color : '#2962ff';
          if (col !== null && a.transp !== undefined && !isNaVal(a.transp)) {
            col = applyColorTransp(col, a.transp);
          }
          rec.colors[currentBar] = col;
          return rec;
        }
        case 'hline': {
          const a = evalArgMap(callNode, scope, ['price', 'title', 'color', 'linestyle', 'linewidth', 'editable', 'display']);
          let rec = hlineByCallSite.get(id);
          if (!rec) {
            rec = {
              __pineType: 'hline',
              id,
              price: toPineNum(a.price),
              title: typeof a.title === 'string' ? a.title : '',
              color: a.color || '#787b86',
              linestyle: a.linestyle || 'dashed',
              linewidth: isNaVal(a.linewidth) ? 1 : Math.max(1, Math.min(5, toPineNum(a.linewidth))),
              display: a.display || 'all'
            };
            hlineByCallSite.set(id, rec);
            outputs.hlines.push(rec);
          }
          return rec;
        }
        case 'fill': {
          const a = evalArgMap(callNode, scope, ['plot1', 'plot2', 'color', 'title', 'editable', 'show_last', 'fillgaps', 'display', 'transp']);
          let rec = fillByCallSite.get(id);
          if (!rec) {
            rec = {
              id,
              p1: a.plot1,
              p2: a.plot2,
              title: typeof a.title === 'string' ? a.title : '',
              colors: new Array(barCount).fill(null)
            };
            fillByCallSite.set(id, rec);
            outputs.fills.push(rec);
          }
          let col = a.color !== undefined ? a.color : 'rgba(41, 98, 255, 0.15)';
          if (col !== null && a.transp !== undefined && !isNaVal(a.transp)) {
            col = applyColorTransp(col, a.transp);
          }
          rec.colors[currentBar] = col;
          return null;
        }
        case 'plotshape': {
          const a = evalArgMap(callNode, scope, [
            'series', 'title', 'style', 'location', 'color', 'offset', 'text', 'textcolor', 'editable', 'size', 'show_last', 'display'
          ]);
          const cond = a.series;
          const isActive = typeof cond === 'number' ? Number.isFinite(cond) && cond !== 0 : toPineBool(cond);
          if (isActive && a.display !== 'none') {
            let rec = shapeByCallSite.get(id);
            if (!rec) {
              rec = {
                id,
                title: typeof a.title === 'string' ? a.title : '',
                style: a.style || 'xcross',
                location: a.location || 'abovebar',
                size: a.size || 'auto',
                offset: isNaVal(a.offset) ? 0 : Math.round(toPineNum(a.offset)),
                points: []
              };
              shapeByCallSite.set(id, rec);
              outputs.shapes.push(rec);
            }
            rec.points.push({
              barIndex: currentBar + rec.offset,
              value: typeof cond === 'number' ? cond : null,
              color: a.color || '#2962ff',
              text: isNaVal(a.text) ? '' : String(a.text),
              textcolor: a.textcolor || '#ffffff'
            });
          }
          return null;
        }
        case 'plotchar': {
          const a = evalArgMap(callNode, scope, [
            'series', 'title', 'char', 'location', 'color', 'offset', 'text', 'textcolor', 'editable', 'size', 'show_last', 'display'
          ]);
          const cond = a.series;
          const isActive = typeof cond === 'number' ? Number.isFinite(cond) && cond !== 0 : toPineBool(cond);
          if (isActive && a.display !== 'none') {
            let rec = charByCallSite.get(id);
            if (!rec) {
              rec = {
                id,
                title: typeof a.title === 'string' ? a.title : '',
                char: isNaVal(a.char) ? '★' : String(a.char),
                location: a.location || 'abovebar',
                size: a.size || 'auto',
                offset: isNaVal(a.offset) ? 0 : Math.round(toPineNum(a.offset)),
                points: []
              };
              charByCallSite.set(id, rec);
              outputs.chars.push(rec);
            }
            rec.points.push({
              barIndex: currentBar + rec.offset,
              value: typeof cond === 'number' ? cond : null,
              color: a.color || '#2962ff',
              text: isNaVal(a.text) ? '' : String(a.text),
              textcolor: a.textcolor || '#ffffff'
            });
          }
          return null;
        }
        case 'plotcandle':
        case 'plotbar': {
          const a = evalArgMap(callNode, scope, ['open', 'high', 'low', 'close', 'title', 'color', 'wickcolor', 'editable', 'show_last', 'bordercolor', 'display']);
          let rec = candleByCallSite.get(id);
          if (!rec) {
            rec = { id, kind: name, title: typeof a.title === 'string' ? a.title : '', bars: new Array(barCount).fill(null) };
            candleByCallSite.set(id, rec);
            outputs.candles.push(rec);
          }
          const o = toPineNum(a.open), h = toPineNum(a.high), l = toPineNum(a.low), c = toPineNum(a.close);
          if (Number.isFinite(o) && Number.isFinite(h) && Number.isFinite(l) && Number.isFinite(c)) {
            rec.bars[currentBar] = {
              open: o, high: h, low: l, close: c,
              color: a.color || (c >= o ? '#22c55e' : '#ef4444'),
              wickcolor: a.wickcolor || a.color || (c >= o ? '#22c55e' : '#ef4444'),
              bordercolor: a.bordercolor || a.color || (c >= o ? '#22c55e' : '#ef4444')
            };
          }
          return null;
        }
        case 'bgcolor': {
          const a = evalArgMap(callNode, scope, ['color', 'offset', 'editable', 'show_last', 'title', 'display', 'transp']);
          const off = isNaVal(a.offset) ? 0 : Math.round(toPineNum(a.offset));
          const targetIdx = currentBar + off;
          if (targetIdx >= 0 && targetIdx < barCount && !isNaVal(a.color)) {
            let col = a.color;
            if (a.transp !== undefined && !isNaVal(a.transp)) col = applyColorTransp(col, a.transp);
            bgColors[targetIdx] = col;
          }
          return null;
        }
        case 'barcolor': {
          const a = evalArgMap(callNode, scope, ['color', 'offset', 'editable', 'show_last', 'title', 'display']);
          const off = isNaVal(a.offset) ? 0 : Math.round(toPineNum(a.offset));
          const targetIdx = currentBar + off;
          if (targetIdx >= 0 && targetIdx < barCount && !isNaVal(a.color)) {
            barColors[targetIdx] = a.color;
          }
          return null;
        }
        case 'alert': {
          if (currentBar === barCount - 1) {
            const a = evalArgMap(callNode, scope, ['message', 'freq']);
            outputs.alerts.push({
              title: meta.title,
              message: isNaVal(a.message) ? `${meta.title} alert triggered` : String(a.message),
              freq: a.freq || 'freq_once_per_bar',
              barTimeSec: bars[currentBar].timeSec,
              barIndex: currentBar
            });
          }
          return null;
        }
        case 'alertcondition': {
          if (currentBar === barCount - 1) {
            const a = evalArgMap(callNode, scope, ['condition', 'title', 'message']);
            if (toPineBool(a.condition)) {
              outputs.alerts.push({
                title: isNaVal(a.title) ? meta.title : String(a.title),
                message: isNaVal(a.message) ? `${meta.title}: ${a.title || 'Condition triggered'}` : String(a.message),
                freq: 'freq_once_per_bar',
                barTimeSec: bars[currentBar].timeSec,
                barIndex: currentBar
              });
            }
          }
          return null;
        }
        // Pine v4 bare TA & math aliases
        case 'sma': case 'ema': case 'rma': case 'wma': case 'vwma': case 'hma':
        case 'tr': case 'atr': case 'rsi': case 'stdev': case 'variance': case 'dev':
        case 'highest': case 'lowest': case 'highestbars': case 'lowestbars':
        case 'crossover': case 'crossunder': case 'cross': case 'change': case 'mom': case 'roc':
        case 'pivothigh': case 'pivotlow': case 'vwap': case 'supertrend': case 'macd':
        case 'bb': case 'bbw': case 'kc': case 'stoch': case 'valuewhen': case 'barssince':
        case 'cum': case 'rising': case 'falling': case 'linreg': case 'dmi': case 'cci':
        case 'obv': case 'sar': case 'wpr': case 'swma': case 'median':
          return handleTaCall(name, callNode, scope);
        case 'abs': case 'acos': case 'asin': case 'atan': case 'avg': case 'ceil':
        case 'cos': case 'exp': case 'floor': case 'log': case 'log10': case 'max':
        case 'min': case 'pow': case 'round': case 'sign': case 'sin': case 'sqrt':
        case 'sum': case 'tan': {
          const p = evalPositionalArgs(callNode, scope);
          if (name === 'sum') return taSum(p[0], p[1], id);
          return MATH_NS[name](...p);
        }
        case 'tostring': {
          const p = evalPositionalArgs(callNode, scope);
          return STR_NS.tostring(...p);
        }
        case 'security':
          return handleRequestSecurity(callNode, scope);
        default:
          return null;
      }
    }

    // -------------------------------------------------------------------------
    // AST EVALUATORS
    // -------------------------------------------------------------------------

    function evalBlock(stmts, scope) {
      let lastVal = null;
      for (let i = 0; i < stmts.length; i++) {
        const res = evalStmt(stmts[i], scope);
        if (res === BREAK_SIGNAL || res === CONTINUE_SIGNAL) return res;
        lastVal = res;
      }
      return lastVal;
    }

    function evalStmt(stmt, scope) {
      checkBudget(stmt.line);
      switch (stmt.type) {
        case 'ImportStub':
          return null;
        case 'BreakStmt':
          return BREAK_SIGNAL;
        case 'ContinueStmt':
          return CONTINUE_SIGNAL;
        case 'FuncDecl': {
          scope.vars.set(stmt.name, { isFunc: true, funcNode: stmt });
          return null;
        }
        case 'VarDecl': {
          const existing = scope.vars.get(stmt.name);
          if (stmt.persistent && existing && existing.initializedPersistent) {
            // Preserve persistent var value across bars!
            if (existing.history) existing.history[currentBar] = existing.val;
            return existing.val;
          }
          const val = evalExpr(stmt.init, scope);
          setVarValue(scope, stmt.name, val, stmt.persistent, false);
          if (stmt.persistent) {
            const e = scope.vars.get(stmt.name);
            if (e) e.initializedPersistent = true;
          }
          return val;
        }
        case 'TupleDecl': {
          const vals = evalExpr(stmt.init, scope);
          const arr = Array.isArray(vals) ? vals : [vals];
          for (let i = 0; i < stmt.names.length; i++) {
            const nm = stmt.names[i];
            if (!nm || nm === '_') continue;
            setVarValue(scope, nm, i < arr.length ? arr[i] : null, false, stmt.isReassign);
          }
          return vals;
        }
        case 'AssignStmt': {
          let nextVal = evalExpr(stmt.value, scope);
          if (stmt.op !== ':=') {
            const prev = getVarValue(scope, stmt.name, 0);
            const a = toPineNum(prev), b = toPineNum(nextVal);
            if (stmt.op === '+=' && (typeof prev === 'string' || typeof nextVal === 'string')) {
              nextVal = String(prev ?? '') + String(nextVal ?? '');
            } else if (!Number.isFinite(a) || !Number.isFinite(b)) {
              nextVal = null;
            } else if (stmt.op === '+=') nextVal = a + b;
            else if (stmt.op === '-=') nextVal = a - b;
            else if (stmt.op === '*=') nextVal = a * b;
            else if (stmt.op === '/=') nextVal = b === 0 ? null : a / b;
            else if (stmt.op === '%=') nextVal = b === 0 ? null : a % b;
          }
          setVarValue(scope, stmt.name, nextVal, false, true);
          return nextVal;
        }
        case 'ForStmt': {
          const startV = Math.round(toPineNum(evalExpr(stmt.startExpr, scope)));
          const endV = Math.round(toPineNum(evalExpr(stmt.endExpr, scope)));
          if (!Number.isFinite(startV) || !Number.isFinite(endV)) return null;
          let stepV = stmt.stepExpr ? Math.round(toPineNum(evalExpr(stmt.stepExpr, scope))) : (startV <= endV ? 1 : -1);
          if (!Number.isFinite(stepV) || stepV === 0) return null;
          const loopScope = { vars: new Map(), parent: scope, isRoot: false };
          let last = null;
          let iters = 0;
          const MAX_LOOP = 20000;
          for (let v = startV; stepV > 0 ? v <= endV : v >= endV; v += stepV) {
            if (++iters > MAX_LOOP) {
              throw new PineError(`for loop exceeded ${MAX_LOOP} iterations on line ${stmt.line}`, stmt.line, stmt.col, 'runtime');
            }
            loopScope.vars.set(stmt.varName, { val: v, history: null, persistent: false });
            const r = evalBlock(stmt.body, loopScope);
            if (r === BREAK_SIGNAL) break;
            if (r === CONTINUE_SIGNAL) continue;
            last = r;
          }
          return last;
        }
        case 'ForInStmt': {
          const arr = evalExpr(stmt.iterable, scope);
          if (!Array.isArray(arr)) return null;
          const loopScope = { vars: new Map(), parent: scope, isRoot: false };
          let last = null;
          for (let i = 0; i < arr.length; i++) {
            if (stmt.idxName) loopScope.vars.set(stmt.idxName, { val: i, history: null, persistent: false });
            loopScope.vars.set(stmt.valName, { val: arr[i], history: null, persistent: false });
            const r = evalBlock(stmt.body, loopScope);
            if (r === BREAK_SIGNAL) break;
            if (r === CONTINUE_SIGNAL) continue;
            last = r;
          }
          return last;
        }
        case 'WhileStmt': {
          const loopScope = { vars: new Map(), parent: scope, isRoot: false };
          let last = null;
          let iters = 0;
          const MAX_LOOP = 10000;
          while (toPineBool(evalExpr(stmt.test, scope))) {
            if (++iters > MAX_LOOP) {
              throw new PineError(`while loop exceeded ${MAX_LOOP} iterations on line ${stmt.line}`, stmt.line, stmt.col, 'runtime');
            }
            const r = evalBlock(stmt.body, loopScope);
            if (r === BREAK_SIGNAL) break;
            if (r === CONTINUE_SIGNAL) continue;
            last = r;
          }
          return last;
        }
        case 'ExprStmt':
          return evalExpr(stmt.expr, scope);
        default:
          return null;
      }
    }

    function evalExpr(node, scope) {
      if (!node) return null;
      checkBudget(node.line);
      switch (node.type) {
        case 'Literal':
          return node.value;
        case 'Ident':
          return getVarValue(scope, node.name, 0);
        case 'TupleExpr':
          return node.items.map(it => evalExpr(it, scope));
        case 'UnaryExpr': {
          const v = evalExpr(node.arg, scope);
          if (node.op === 'not') return !toPineBool(v);
          if (isNaVal(v)) return null;
          const n = toPineNum(v);
          return node.op === '-' ? -n : +n;
        }
        case 'LogicalExpr': {
          const left = evalExpr(node.left, scope);
          if (node.op === 'and') return toPineBool(left) ? toPineBool(evalExpr(node.right, scope)) : false;
          if (node.op === 'or') return toPineBool(left) ? true : toPineBool(evalExpr(node.right, scope));
          return false;
        }
        case 'BinaryExpr': {
          const l = evalExpr(node.left, scope);
          const r = evalExpr(node.right, scope);
          if (node.op === '+') {
            if (typeof l === 'string' || typeof r === 'string') {
              return (isNaVal(l) ? '' : String(l)) + (isNaVal(r) ? '' : String(r));
            }
            if (isNaVal(l) || isNaVal(r)) return null;
            return toPineNum(l) + toPineNum(r);
          }
          if (node.op === '==') {
            if (isNaVal(l) && isNaVal(r)) return true;
            if (isNaVal(l) || isNaVal(r)) return false;
            return l === r;
          }
          if (node.op === '!=') {
            if (isNaVal(l) && isNaVal(r)) return false;
            if (isNaVal(l) || isNaVal(r)) return true;
            return l !== r;
          }
          if (isNaVal(l) || isNaVal(r)) return null;
          const a = toPineNum(l), b = toPineNum(r);
          if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
          switch (node.op) {
            case '-': return a - b;
            case '*': return a * b;
            case '/': return b === 0 ? null : a / b;
            case '%': return b === 0 ? null : a % b;
            case '<': return a < b;
            case '>': return a > b;
            case '<=': return a <= b;
            case '>=': return a >= b;
            default: return null;
          }
        }
        case 'TernaryExpr': {
          return toPineBool(evalExpr(node.test, scope))
            ? evalExpr(node.consequent, scope)
            : evalExpr(node.alternate, scope);
        }
        case 'IfExpr': {
          const cond = toPineBool(evalExpr(node.test, scope));
          const childScope = { vars: new Map(), parent: scope, isRoot: false };
          if (cond) return evalBlock(node.consequent, childScope);
          if (node.alternate) return evalBlock(node.alternate, childScope);
          return null;
        }
        case 'SwitchExpr': {
          const hasDisc = Boolean(node.discriminant);
          const discVal = hasDisc ? evalExpr(node.discriminant, scope) : null;
          const childScope = { vars: new Map(), parent: scope, isRoot: false };
          for (let i = 0; i < node.cases.length; i++) {
            const c = node.cases[i];
            if (c.test === null) {
              return evalBlock(c.body, childScope);
            }
            const tVal = evalExpr(c.test, scope);
            const matched = hasDisc ? (discVal === tVal) : toPineBool(tVal);
            if (matched) return evalBlock(c.body, childScope);
          }
          return null;
        }
        case 'MemberExpr': {
          const obj = evalExpr(node.object, scope);
          if (obj && typeof obj === 'object' && node.property in obj) {
            return obj[node.property];
          }
          return null;
        }
        case 'IndexExpr': {
          const idxVal = evalExpr(node.index, scope);
          // Fast path: direct identifier history lookup (`close[1]`, `myVar[2]`)
          if (node.object.type === 'Ident') {
            const found = lookupVar(scope, node.object.name);
            if (found && Array.isArray(found.entry.val) && found.entry.val.__pineArray) {
              return ARRAY_NS.get(found.entry.val, idxVal);
            }
            return getVarValue(scope, node.object.name, idxVal);
          }
          // General expression history lookup (`(high - low)[1]`, `ta.ema(close, 9)[1]`)
          const curVal = evalExpr(node.object, scope);
          if (Array.isArray(curVal) && curVal.__pineArray) {
            return ARRAY_NS.get(curVal, idxVal);
          }
          const series = recordSeriesAtCallSite(`${getStateKey(node.callSiteId)}:idx`, curVal);
          return getSeriesValueAt(series, idxVal);
        }
        case 'CallExpr':
          return evalCallExpr(node, scope);
        default:
          return null;
      }
    }

    function evalCallExpr(callNode, scope) {
      const callee = callNode.callee;

      // 1. Namespaced call or method call: `ns.fn(...)` or `obj.method(...)`
      if (callee.type === 'MemberExpr') {
        const obj = evalExpr(callee.object, scope);
        const prop = callee.property;

        if (obj === TA_NS) return handleTaCall(prop, callNode, scope);
        if (obj === INPUT_NS) return handleInputCall(prop, callNode, scope);
        if (obj === REQUEST_NS && prop === 'security') return handleRequestSecurity(callNode, scope);
        if (obj === LINE_NS) return handleLineCall(prop, callNode, scope, null);
        if (obj === BOX_NS) return handleBoxCall(prop, callNode, scope, null);
        if (obj === LABEL_NS) return handleLabelCall(prop, callNode, scope, null);
        if (obj === TABLE_NS) return handleTableCall(prop, callNode, scope, null);
        if (obj === STRATEGY_NS) return null; // strategy.* is no-op in indicator mode
        if (obj === MATH_NS && typeof MATH_NS[prop] === 'function') {
          const p = evalPositionalArgs(callNode, scope);
          if (prop === 'sum') return taSum(p[0], p[1], callNode.callSiteId);
          return MATH_NS[prop](...p);
        }
        if (obj === STR_NS && typeof STR_NS[prop] === 'function') {
          return STR_NS[prop](...evalPositionalArgs(callNode, scope));
        }
        if (obj === ARRAY_NS && typeof ARRAY_NS[prop] === 'function') {
          return ARRAY_NS[prop](...evalPositionalArgs(callNode, scope));
        }
        if (obj && typeof obj === 'object' && typeof obj[prop] === 'function') {
          return obj[prop](...evalPositionalArgs(callNode, scope));
        }

        // Pine v5/v6 method-call syntax (`arr.push(x)`, `myLine.set_x2(bar_index)`, `myBox.set_right(...)`, `myLabel.set_text(...)`)
        if (Array.isArray(obj) && typeof ARRAY_NS[prop] === 'function') {
          return ARRAY_NS[prop](obj, ...evalPositionalArgs(callNode, scope));
        }
        if (obj && typeof obj === 'object') {
          if (obj.__pineType === 'line') return handleLineCall(prop, callNode, scope, obj);
          if (obj.__pineType === 'box') return handleBoxCall(prop, callNode, scope, obj);
          if (obj.__pineType === 'label') return handleLabelCall(prop, callNode, scope, obj);
          if (obj.__pineType === 'table') return handleTableCall(prop, callNode, scope, obj);
        }
        return null;
      }

      // 2. Direct identifier call: user-defined function OR top-level built-in
      if (callee.type === 'Ident') {
        const found = lookupVar(scope, callee.name);
        if (found && found.entry.isFunc && found.entry.funcNode) {
          const fnNode = found.entry.funcNode;
          if (callStackKeys.length > 24) {
            throw new PineError(`Maximum recursion depth exceeded in "${callee.name}()"`, callNode.line, callNode.col, 'runtime');
          }
          const paramNames = fnNode.params.map(p => p.name);
          const argNodesMap = resolveArgsMap(callNode.args, paramNames);
          const fnScope = { vars: new Map(), parent: rootFrame, isRoot: false };
          for (let i = 0; i < fnNode.params.length; i++) {
            const p = fnNode.params[i];
            const val = (p.name in argNodesMap)
              ? evalExpr(argNodesMap[p.name], scope)
              : (p.defaultValue ? evalExpr(p.defaultValue, fnScope) : null);
            fnScope.vars.set(p.name, { val, history: null, persistent: false });
          }
          callStackKeys.push(`${callee.name}@${callNode.callSiteId}`);
          try {
            return evalBlock(fnNode.body, fnScope);
          } finally {
            callStackKeys.pop();
          }
        }
        return handleTopLevelBuiltin(callee.name, callNode, scope);
      }

      return null;
    }

    // Main bar-by-bar execution loop (bar 0 .. barCount - 1)
    const rootFrame = { vars: rootScope, parent: null, isRoot: true };
    try {
      for (currentBar = 0; currentBar < barCount; currentBar++) {
        for (let s = 0; s < ast.body.length; s++) {
          evalStmt(ast.body[s], rootFrame);
        }
      }
    } catch (err) {
      return {
        ok: false,
        error: {
          message: err && err.message ? err.message : String(err),
          line: (err && err.line) || 1,
          col: (err && err.col) || 1
        },
        meta,
        inputs: analysis.inputs,
        warnings,
        outputs: createEmptyOutputs()
      };
    }

    // Finalize outputs (strip deleted drawing objects, convert tables to plain objects)
    outputs.bgColors = bgColors;
    outputs.barColors = barColors;
    outputs.lines = allLines.filter(l => l && !l.deleted);
    outputs.boxes = allBoxes.filter(b => b && !b.deleted);
    outputs.labels = allLabels.filter(lb => lb && !lb.deleted);
    outputs.tables = allTables.map(t => ({
      id: t.id,
      position: t.position,
      columns: t.columns,
      rows: t.rows,
      bgcolor: t.bgcolor,
      frame_color: t.frame_color,
      frame_width: t.frame_width,
      border_color: t.border_color,
      border_width: t.border_width,
      cells: Array.from(t.cells.values())
    }));

    return {
      ok: true,
      meta,
      inputs: analysis.inputs,
      warnings,
      outputs,
      barCount,
      elapsedMs: Date.now() - startWall
    };
  }

  function createEmptyOutputs() {
    return {
      plots: [],
      hlines: [],
      fills: [],
      shapes: [],
      chars: [],
      candles: [],
      bgColors: [],
      barColors: [],
      lines: [],
      boxes: [],
      labels: [],
      tables: [],
      alerts: []
    };
  }

  // ===========================================================================
  // 7. STARTER PINE SCRIPT TEMPLATES
  // ===========================================================================

  const PINE_STARTER_TEMPLATES = [
    {
      id: 'ema-ribbon-cross',
      name: 'EMA Ribbon + Cross Signals',
      category: 'Trend Overlay',
      description: 'Fast / Slow / Trend EMAs with shaded ribbon fill and bullish/bearish crossover arrows.',
      code: `//@version=5
indicator("EMA Ribbon + Cross", overlay=true)

fastLen = input.int(9, "Fast EMA", minval=1)
slowLen = input.int(21, "Slow EMA", minval=1)
trendLen = input.int(50, "Trend EMA", minval=1)
showSignals = input.bool(true, "Show Cross Signals")

emaFast = ta.ema(close, fastLen)
emaSlow = ta.ema(close, slowLen)
emaTrend = ta.ema(close, trendLen)

pFast = plot(emaFast, title="Fast EMA", color=#38bdf8, linewidth=2)
pSlow = plot(emaSlow, title="Slow EMA", color=#f59e0b, linewidth=2)
plot(emaTrend, title="Trend EMA", color=#a855f7, linewidth=2)

ribbonCol = emaFast >= emaSlow ? color.new(#22c55e, 84) : color.new(#ef4444, 84)
fill(pFast, pSlow, color=ribbonCol)

bullCross = showSignals and ta.crossover(emaFast, emaSlow)
bearCross = showSignals and ta.crossunder(emaFast, emaSlow)

plotshape(bullCross, title="Bull Cross", style=shape.triangleup, location=location.belowbar, color=#22c55e, text="BUY", textcolor=#86efac, size=size.small)
plotshape(bearCross, title="Bear Cross", style=shape.triangledown, location=location.abovebar, color=#ef4444, text="SELL", textcolor=#fca5a5, size=size.small)

if bullCross
    alert("EMA Bullish Crossover on " + syminfo.ticker)
if bearCross
    alert("EMA Bearish Crossunder on " + syminfo.ticker)`
    },
    {
      id: 'supertrend-atr',
      name: 'Supertrend (ATR Trailing)',
      category: 'Trend Overlay',
      description: 'Classic ATR Supertrend with dynamic trend flips, shaded cloud, and buy/sell alerts.',
      code: `//@version=5
indicator("Supertrend ATR", overlay=true)

atrLen = input.int(10, "ATR Period", minval=1)
factor = input.float(3.0, "Multiplier", minval=0.5, step=0.1)

[supertrend, direction] = ta.supertrend(factor, atrLen)

upTrend = plot(direction < 0 ? supertrend : na, title="Up Trend", color=#22c55e, linewidth=2, style=plot.style_linebr)
downTrend = plot(direction > 0 ? supertrend : na, title="Down Trend", color=#ef4444, linewidth=2, style=plot.style_linebr)
bodyMid = plot(hl2, title="Mid", display=display.none)

fill(bodyMid, upTrend, color=color.new(#22c55e, 88))
fill(bodyMid, downTrend, color=color.new(#ef4444, 88))

flipLong = ta.crossunder(direction, 0)
flipShort = ta.crossover(direction, 0)

plotshape(flipLong, title="Long Flip", style=shape.labelup, location=location.belowbar, color=#16a34a, text="LONG", textcolor=#ffffff, size=size.small)
plotshape(flipShort, title="Short Flip", style=shape.labeldown, location=location.abovebar, color=#dc2626, text="SHORT", textcolor=#ffffff, size=size.small)

if flipLong
    alert("Supertrend flipped LONG on " + syminfo.ticker)
if flipShort
    alert("Supertrend flipped SHORT on " + syminfo.ticker)`
    },
    {
      id: 'session-vwap-bands',
      name: 'Session VWAP + StdDev Bands',
      category: 'Intraday Overlay',
      description: 'Session-anchored VWAP with ±1σ and ±2σ standard deviation channels.',
      code: `//@version=5
indicator("Session VWAP Bands", overlay=true)

mult1 = input.float(1.0, "Inner Band σ", minval=0.25, step=0.25)
mult2 = input.float(2.0, "Outer Band σ", minval=0.5, step=0.25)

[vwapVal, upper1, lower1] = ta.vwap(hlc3, na, mult1)
[_, upper2, lower2] = ta.vwap(hlc3, na, mult2)

pVwap = plot(vwapVal, title="VWAP", color=#fbbf24, linewidth=2)
pU1 = plot(upper1, title="+1σ", color=color.new(#38bdf8, 30), linewidth=1)
pL1 = plot(lower1, title="-1σ", color=color.new(#38bdf8, 30), linewidth=1)
pU2 = plot(upper2, title="+2σ", color=color.new(#a855f7, 35), linewidth=1)
pL2 = plot(lower2, title="-2σ", color=color.new(#a855f7, 35), linewidth=1)

fill(pU1, pL1, color=color.new(#38bdf8, 90))
fill(pU2, pU1, color=color.new(#a855f7, 92))
fill(pL1, pL2, color=color.new(#a855f7, 92))`
    },
    {
      id: 'rsi-oscillator-pane',
      name: 'RSI Oscillator (Sub-Pane)',
      category: 'Lower Sub-Pane',
      description: '14-period RSI rendered in a dedicated lower chart pane with 70/30 zones and EMA signal line.',
      code: `//@version=5
indicator("RSI + Signal", overlay=false)

rsiLen = input.int(14, "RSI Length", minval=2)
sigLen = input.int(9, "Signal EMA", minval=2)
obLevel = input.int(70, "Overbought", minval=50, maxval=95)
osLevel = input.int(30, "Oversold", minval=5, maxval=50)

rsiVal = ta.rsi(close, rsiLen)
rsiSig = ta.ema(rsiVal, sigLen)

hOb = hline(obLevel, "Overbought", color=color.new(#ef4444, 40), linestyle=hline.style_dashed)
hMid = hline(50, "Midline", color=color.new(#64748b, 55), linestyle=hline.style_dotted)
hOs = hline(osLevel, "Oversold", color=color.new(#22c55e, 40), linestyle=hline.style_dashed)
fill(hOb, hOs, color=color.new(#6366f1, 90))

rsiCol = rsiVal >= obLevel ? #ef4444 : rsiVal <= osLevel ? #22c55e : #a78bfa
plot(rsiVal, title="RSI", color=rsiCol, linewidth=2)
plot(rsiSig, title="Signal", color=#facc15, linewidth=1)`
    },
    {
      id: 'macd-oscillator-pane',
      name: 'MACD Histogram (Sub-Pane)',
      category: 'Lower Sub-Pane',
      description: 'Classic 12/26/9 MACD with color-coded momentum histogram in a dedicated lower pane.',
      code: `//@version=5
indicator("MACD 12/26/9", overlay=false)

fastLen = input.int(12, "Fast Length", minval=1)
slowLen = input.int(26, "Slow Length", minval=1)
sigLen = input.int(9, "Signal Smoothing", minval=1)

[macdLine, sigLine, histLine] = ta.macd(close, fastLen, slowLen, sigLen)

histCol = histLine >= 0 ? (histLine >= histLine[1] ? #22c55e : #86efac) : (histLine <= histLine[1] ? #ef4444 : #fca5a5)
hline(0, "Zero", color=color.new(#94a3b8, 55), linestyle=hline.style_dotted)
plot(histLine, title="Histogram", color=histCol, style=plot.style_columns)
plot(macdLine, title="MACD", color=#38bdf8, linewidth=2)
plot(sigLine, title="Signal", color=#f97316, linewidth=1.5)`
    },
    {
      id: 'swing-liquidity-levels',
      name: 'Swing Liquidity Levels + HUD Table',
      category: 'Smart Money Overlay',
      description: 'Marks recent confirmed Swing High / Swing Low levels with horizontal rays and a live trend HUD table.',
      code: `//@version=5
indicator("Swing Liquidity Levels", overlay=true)

leftBars = input.int(5, "Pivot Left", minval=2)
rightBars = input.int(5, "Pivot Right", minval=2)
maxLevels = input.int(4, "Max Levels Each Side", minval=1, maxval=12)

ph = ta.pivothigh(high, leftBars, rightBars)
pl = ta.pivotlow(low, leftBars, rightBars)

var array<line> hiLines = array.new_line()
var array<line> loLines = array.new_line()

if not na(ph)
    l = line.new(bar_index - rightBars, ph, bar_index + 12, ph, color=color.new(#ef4444, 20), style=line.style_dashed, width=1)
    array.push(hiLines, l)
    if array.size(hiLines) > maxLevels
        old = array.shift(hiLines)
        line.delete(old)

if not na(pl)
    l = line.new(bar_index - rightBars, pl, bar_index + 12, pl, color=color.new(#22c55e, 20), style=line.style_dashed, width=1)
    array.push(loLines, l)
    if array.size(loLines) > maxLevels
        old = array.shift(loLines)
        line.delete(old)

ema20 = ta.ema(close, 20)
rsi14 = ta.rsi(close, 14)
var table hud = table.new(position.top_right, 2, 2, bgcolor=color.new(#0f172a, 12), border_color=color.new(#38bdf8, 55))
if barstate.islast
    bias = close >= ema20 ? "BULLISH" : "BEARISH"
    biasCol = close >= ema20 ? #22c55e : #ef4444
    table.cell(hud, 0, 0, "EMA20 Bias", text_color=#94a3b8)
    table.cell(hud, 1, 0, bias, text_color=biasCol)
    table.cell(hud, 0, 1, "RSI(14)", text_color=#94a3b8)
    table.cell(hud, 1, 1, str.tostring(rsi14, "#.0"), text_color=#e2e8f0)`
    }
  ];

  const api = {
    __version: 1,
    PineError,
    PINE_COLORS,
    PINE_STARTER_TEMPLATES,
    tokenizePine,
    parsePineScript,
    analyzePineScript,
    runPineScript,
    parseCssColorToRgba,
    applyColorTransp
  };

  if (root) {
    root.CortexPineRuntime = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
