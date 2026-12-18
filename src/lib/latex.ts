/**
 * Renderizador LaTeX de documento acadêmico -> HTML.
 *
 * Não é um compilador TeX: é um parser com pilha de grupos/ambientes
 * que cobre o que um documento real usa (preâmbulo com \definecolor e
 * \newcommand, capa titlepage, seções numeradas, sumário, listas,
 * tabelas tabular/longtable com \rowcolor, figuras, equações via
 * KaTeX, bibliografia, notas de rodapé) e degrada com elegância no
 * resto: comando desconhecido vira o conteúdo do argumento ou some,
 * nunca vaza cru em massa para o preview.
 *
 * Segurança: todo texto do usuário é escapado aqui; o HTML resultante
 * ainda passa pelo DOMPurify em renderDocument.ts, e as fórmulas vão
 * ao KaTeX com trust:false (injetado por quem chama).
 */

export type FormulaRenderer = (math: string, displayMode: boolean) => string;

const MAX_DEPTH = 80;
const MAX_STEPS = 400_000;

export function escapeLatexHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* --- Tabelas de símbolos, tamanhos e cores -------------------------- */

const SIZE_SCALE: Record<string, number> = {
  tiny: 0.5,
  scriptsize: 0.7,
  footnotesize: 0.8,
  small: 0.9,
  normalsize: 1,
  large: 1.2,
  Large: 1.44,
  LARGE: 1.73,
  huge: 2.07,
  Huge: 2.49,
};

const DECLARATIONS: Record<string, [string, string]> = {
  bfseries: ['font-weight', '700'],
  mdseries: ['font-weight', '400'],
  itshape: ['font-style', 'italic'],
  slshape: ['font-style', 'oblique'],
  upshape: ['font-style', 'normal'],
  scshape: ['font-variant', 'small-caps'],
  ttfamily: ['font-family', "'JetBrains Mono', ui-monospace, monospace"],
  sffamily: ['font-family', "'Inter', -apple-system, 'Segoe UI', sans-serif"],
  rmfamily: ['font-family', "Georgia, 'Times New Roman', serif"],
  centering: ['text-align', 'center'],
  raggedright: ['text-align', 'left'],
  raggedleft: ['text-align', 'right'],
};

const SYMBOLS: Record<string, string> = {
  textdegree: '°', degree: '°', checkmark: '✓', cmark: '✓', xmark: '✗',
  times: '×', cdot: '·', ldots: '…', dots: '…', textellipsis: '…',
  textregistered: '®', textcopyright: '©', texttrademark: '™',
  pounds: '£', euro: '€', yen: '¥', cent: '¢', S: '§', P: '¶',
  dag: '†', ddag: '‡', textbullet: '•', textbar: '|',
  textless: '<', textgreater: '>', textbackslash: '\\',
  textasciitilde: '~', textasciicircum: '^', textunderscore: '_',
  textquotedblleft: '“', textquotedblright: '”',
  textquoteleft: '‘', textquoteright: '’',
  infty: '∞', pm: '±', mp: '∓', leq: '≤', geq: '≥', neq: '≠',
  approx: '≈', equiv: '≡', sim: '∼', propto: '∝', partial: '∂',
  nabla: '∇', forall: '∀', exists: '∃', in: '∈', notin: '∉',
  subset: '⊂', supset: '⊃', subseteq: '⊆', cup: '∪', cap: '∩',
  emptyset: '∅', prime: '′', angle: '∠', perp: '⊥', parallel: '∥',
  rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐',
  leftrightarrow: '↔', Leftrightarrow: '⇔', to: '→', gets: '←',
  uparrow: '↑', downarrow: '↓', longrightarrow: '⟶',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε',
  varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ',
  pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ',
  varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ',
  Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', o: 'ø', O: 'Ø',
  aa: 'å', AA: 'Å', ss: 'ß', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ',
  div: '÷', ast: '∗', star: '⋆', circ: '∘', bullet: '•',
  oplus: '⊕', otimes: '⊗', le: '≤', ge: '≥', ne: '≠',
  ll: '≪', gg: '≫', cong: '≅', simeq: '≃', asymp: '≈',
  therefore: '∴', because: '∵', mid: '∣', nmid: '∤',
  langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋',
  lceil: '⌈', rceil: '⌉', backslash: '\\', setminus: '∖',
  textordmasculine: 'º', textordfeminine: 'ª', numero: '№',
};

const STANDARD_COLORS: Record<string, string> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#00ff00',
  blue: '#0000ff', cyan: '#00ffff', magenta: '#ff00ff', yellow: '#ffff00',
  gray: '#808080', grey: '#808080', darkgray: '#404040', lightgray: '#bfbfbf',
  orange: '#ff8000', purple: '#bf0040', brown: '#bf8040', lime: '#bfff00',
  olive: '#808000', pink: '#ffbfbf', teal: '#008080', violet: '#800080',
  navy: '#000080', maroon: '#800000', silver: '#c0c0c0', gold: '#ffd700',
  beige: '#f5f5dc', ivory: '#fffff0', coral: '#ff7f50', salmon: '#fa8072',
  khaki: '#f0e68c', lavender: '#e6e6fa', turquoise: '#40e0d0',
  crimson: '#dc143c', indigo: '#4b0082', royalblue: '#4169e1',
  forestgreen: '#228b22', steelblue: '#4682b4', skyblue: '#87ceeb',
  lightblue: '#add8e6', darkblue: '#00008b', darkgreen: '#006400',
  darkred: '#8b0000', lightgreen: '#90ee90', hotpink: '#ff69b4',
  tomato: '#ff6347', orchid: '#da70d6', plum: '#dda0dd', sienna: '#a0522d',
  tan: '#d2b48c', wheat: '#f5deb3', snow: '#fffafa', azure: '#f0ffff',
  mint: '#98ff98', peach: '#ffdab9', rose: '#ff007f', burgundy: '#800020',
};

/** Comandos ignorados sem vazar: nome -> nº de argumentos { } a consumir. */
const IGNORED_COMMANDS: Record<string, number> = {
  documentclass: 1, usepackage: 1, RequirePackage: 1, PassOptionsToPackage: 2,
  geometry: 1, hypersetup: 1, pagestyle: 1, thispagestyle: 1,
  setcounter: 2, addtocounter: 2, stepcounter: 1, refstepcounter: 1,
  setlength: 2, addtolength: 2, newlength: 1, settowidth: 2,
  addcontentsline: 3, bibliography: 1, bibliographystyle: 1,
  captionsetup: 1, floatstyle: 1, restylefloat: 1, numberwithin: 2,
  counterwithin: 2, counterwithout: 2, setlist: 1, lstset: 1,
  tikzset: 1, pgfplotsset: 1, theoremstyle: 1, newtheorem: 2,
  renewtheorem: 2, definecolor: 3, colorlet: 2, newcommand: 2,
  renewcommand: 2, providecommand: 2, DeclareRobustCommand: 2,
  newenvironment: 3, renewenvironment: 3, newcounter: 1,
  input: 1, include: 1, includeonly: 1, hyphenation: 1,
  linespread: 1, selectlanguage: 1, foreignlanguage: 2,
  addbibresource: 1, printbibliography: 0, tableofcontents: 0,
  listoffigures: 0, listoftables: 0, makeindex: 0, printindex: 0,
  sloppy: 0, fussy: 0, raggedbottom: 0, flushbottom: 0,
  onecolumn: 0, twocolumn: 0, frontmatter: 0, mainmatter: 0,
  backmatter: 0, appendix: 0, maketitle: 0, noindent: 0, indent: 0,
  par: 0, smallskip: 0, medskip: 0, bigskip: 0, vfill: 0, hfill: 0,
  hrule: 0, dotfill: 0, hrulefill: 0, today: 0, LaTeX: 0, TeX: 0,
  newline: 0, linebreak: 0, pagebreak: 0, newpage: 0, clearpage: 0,
  cleardoublepage: 0, break: 0, relax: 0, protect: 0, noexpand: 0,
  expandafter: 0, let: 0, def: 0, makeatletter: 0, makeatother: 0,
  selectfont: 0, normalfont: 0, em: 0, bf: 0, it: 0, rm: 0, sf: 0,
  tt: 0, sc: 0, sl: 0, mit: 0, cal: 0, displaystyle: 0,
  textstyle: 0, scriptstyle: 0, limits: 0, nolimits: 0,
  centering: 0, raggedright: 0, raggedleft: 0, footnote: 1,
  thanks: 1, label: 1, ref: 1, eqref: 1, pageref: 1, cite: 1,
  citep: 1, citet: 1, autocite: 1, caption: 1, title: 1, author: 1,
  date: 1, institute: 1, affiliation: 1, affil: 1, color: 1,
  vspace: 1, hspace: 1, rule: 2, raisebox: 2, includegraphics: 1,
  href: 2, url: 1, nolinkurl: 1,
};

const MATH_ENVIRONMENTS = new Set([
  'equation', 'equation*', 'align', 'align*', 'alignat', 'alignat*',
  'flalign', 'flalign*', 'gather', 'gather*', 'multline', 'multline*',
  'eqnarray', 'eqnarray*', 'displaymath', 'math', 'split', 'aligned',
  'gathered', 'cases', 'pmatrix', 'bmatrix', 'vmatrix', 'Vmatrix',
  'Bmatrix', 'matrix', 'smallmatrix', 'array', 'subarray',
]);

const INLINE_MATH_ENVIRONMENTS = new Set([
  'math', 'cases', 'pmatrix', 'bmatrix', 'vmatrix', 'Vmatrix',
  'Bmatrix', 'matrix', 'smallmatrix', 'array', 'subarray',
]);

const VERBATIM_ENVIRONMENTS = new Set([
  'verbatim', 'lstlisting', 'minted', 'Verbatim', 'alltt', 'filecontents',
  'filecontents*',
]);

const THEOREM_LABELS: Record<string, string> = {
  theorem: 'Teorema', lemma: 'Lema', corollary: 'Corolário',
  proposition: 'Proposição', definition: 'Definição', example: 'Exemplo',
  remark: 'Observação', note: 'Nota', proof: 'Demonstração',
  exercise: 'Exercício', solution: 'Solução', problem: 'Problema',
  question: 'Questão', claim: 'Afirmação', conjecture: 'Conjectura',
  axiom: 'Axioma', property: 'Propriedade', observation: 'Observação',
};

const ACCENTS: Record<string, string> = {
  "'": '́', '`': '̀', '^': '̂', '"': '̈',
  '~': '̃', '=': '̄', '.': '̇', u: '̆', v: '̌',
  H: '̋', t: '͡', c: '̧', d: '̣', b: '̱', r: '̊', k: '̨',
};

/* --- Estado compartilhado entre parser principal e sub-parsers ------- */

interface Macro {
  args: number;
  body: string;
  optDefault: string | null;
}

interface TocEntry {
  level: number;
  number: string;
  titleHtml: string;
  id: string;
}

interface LatexState {
  colors: Map<string, string>;
  macros: Map<string, Macro>;
  title: string | null;
  author: string | null;
  date: string | null;
  institute: string | null;
  counters: Record<string, number>;
  appendix: boolean;
  lastNumber: string;
  labels: Map<string, string>;
  bib: Map<string, string>;
  bibCount: number;
  footnotes: string[];
  toc: TocEntry[];
  figures: { number: string; captionHtml: string }[];
  tables: { number: string; captionHtml: string }[];
  floatStack: string[];
  usedIds: Set<string>;
  steps: number;
  page: PageSettings;
  pageStyle: string;
  pageNumbering: string;
  pageStart: number;
}

interface PageSettings {
  paper: 'a4' | 'letter' | 'a5' | 'legal';
  landscape: boolean;
  twoColumn: boolean;
  baseFontPt: number;
  marginTopCm: number;
  marginBottomCm: number;
  marginLeftCm: number;
  marginRightCm: number;
}

function newState(): LatexState {
  return {
    colors: new Map(Object.entries(STANDARD_COLORS)),
    macros: new Map(),
    title: null,
    author: null,
    date: null,
    institute: null,
    counters: {},
    appendix: false,
    lastNumber: '',
    labels: new Map(),
    bib: new Map(),
    bibCount: 0,
    footnotes: [],
    toc: [],
    figures: [],
    tables: [],
    floatStack: [],
    usedIds: new Set(),
    steps: 0,
    page: {
      paper: 'a4',
      landscape: false,
      twoColumn: false,
      baseFontPt: 12,
      marginTopCm: 2.5,
      marginBottomCm: 2.5,
      marginLeftCm: 3,
      marginRightCm: 3,
    },
    pageStyle: 'plain',
    pageNumbering: 'arabic',
    pageStart: 1,
  };
}

interface Frame {
  parts: string[];
  para: string[];
  inline: boolean;
  decl: Record<string, string>;
  hasBlock: boolean;
}

function newFrame(inline: boolean): Frame {
  return { parts: [], para: [], inline, decl: {}, hasBlock: false };
}

type FlowStop = {
  endEnv?: string;
  closeBrace?: boolean;
  stopItem?: boolean;
  stopBibitem?: boolean;
  endGroup?: boolean;
};

type FlowReason = 'eof' | 'end' | 'item' | 'bibitem' | 'brace' | 'endgroup';

/* --- Utilidades ------------------------------------------------------ */

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function slugify(text: string, used: Set<string>): string {
  const base =
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'secao';
  let id = `latex-${base}`;
  let n = 2;
  while (used.has(id)) id = `latex-${base}-${n++}`;
  used.add(id);
  return id;
}

/** Dimensão LaTeX -> CSS em em (escala com o zoom do preview). */
function dimensionToCss(raw: string): string | null {
  const text = raw.trim().replace(/\s+/g, '');
  const fraction = text.match(
    /^([0-9]*\.?[0-9]+)?\\(textwidth|linewidth|columnwidth|paperwidth|textheight|paperheight|hsize)$/,
  );
  if (fraction) {
    const factor = fraction[1] ? parseFloat(fraction[1]) : 1;
    return `${Math.round(factor * 1000) / 10}%`;
  }
  if (/^\\(baselineskip|parskip)$/.test(text)) return '1em';
  if (/^\\(parindent)$/.test(text)) return '1.5em';
  const match = text.match(/^(-?[0-9]*\.?[0-9]+)(pt|mm|cm|in|em|ex|px|bp|pc|dd|cc|sp)?$/);
  if (!match) return null;
  const value = parseFloat(match[1]);
  const unit = match[2] ?? 'pt';
  const toEm: Record<string, number> = {
    pt: 1 / 12, mm: 0.236, cm: 2.36, in: 6, em: 1, ex: 0.5,
    px: 1 / 16, bp: 1 / 12, pc: 1, dd: 0.089, cc: 1.07, sp: 0,
  };
  const em = value * (toEm[unit] ?? 1 / 12);
  return `${Math.round(em * 1000) / 1000}em`;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const match = hex.match(/^#([0-9a-f]{6})$/i);
  if (!match) return null;
  const n = parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

/* --- Parser ---------------------------------------------------------- */

class Parser {
  private pos = 0;

  constructor(
    private readonly src: string,
    private readonly formula: FormulaRenderer,
    private readonly state: LatexState,
    private readonly depth = 0,
  ) {}

  private get rest(): string {
    return this.src.slice(this.pos);
  }

  private eof(): boolean {
    return this.pos >= this.src.length;
  }

  /** Nome do comando em \nome (sem consumir), ou null. */
  private peekCommand(): string | null {
    const match = this.rest.match(/^\\([a-zA-Z@]+)/);
    return match ? match[1] : null;
  }

  private skipSpacesAndComments(): void {
    for (;;) {
      const match = this.rest.match(/^[ \t]+/);
      if (match) {
        this.pos += match[0].length;
        continue;
      }
      if (this.src[this.pos] === '%') {
        const newline = this.src.indexOf('\n', this.pos);
        this.pos = newline === -1 ? this.src.length : newline + 1;
        continue;
      }
      return;
    }
  }

  /** Argumento { } cru (balanceado), ou token único; null se ausente. */
  readRawArg(): string | null {
    this.skipSpacesAndComments();
    if (this.eof()) return null;
    const ch = this.src[this.pos];
    if (ch === '{') {
      this.pos++;
      let depth = 1;
      const start = this.pos;
      while (!this.eof() && depth > 0) {
        const c = this.src[this.pos];
        if (c === '\\') {
          this.pos += 2;
          continue;
        }
        if (c === '{') depth++;
        else if (c === '}') {
          depth--;
          if (depth === 0) break;
        }
        this.pos++;
      }
      const raw = this.src.slice(start, this.pos);
      if (this.src[this.pos] === '}') this.pos++;
      return raw;
    }
    if (ch === '\\') {
      const match = this.rest.match(/^\\[a-zA-Z@]+\*?|^\\./s);
      if (match) {
        this.pos += match[0].length;
        return match[0];
      }
      return null;
    }
    this.pos++;
    return ch;
  }

  /** Argumento opcional [ ] cru; null se ausente. */
  readOptionalArg(): string | null {
    const saved = this.pos;
    this.skipSpacesAndComments();
    if (this.src[this.pos] !== '[') {
      this.pos = saved;
      return null;
    }
    this.pos++;
    let depth = 1;
    let braceDepth = 0;
    const start = this.pos;
    while (!this.eof() && depth > 0) {
      const c = this.src[this.pos];
      if (c === '\\') {
        this.pos += 2;
        continue;
      }
      if (c === '{') braceDepth++;
      else if (c === '}') braceDepth = Math.max(0, braceDepth - 1);
      else if (braceDepth === 0 && c === '[') depth++;
      else if (braceDepth === 0 && c === ']') {
        depth--;
        if (depth === 0) break;
      }
      this.pos++;
    }
    const raw = this.src.slice(start, this.pos);
    if (this.src[this.pos] === ']') this.pos++;
    return raw;
  }

  /** Argumento { } renderizado inline (ou token único). */
  readArgInline(): string {
    this.skipSpacesAndComments();
    if (this.src[this.pos] === '{') {
      this.pos++;
      const frame = newFrame(true);
      this.parseFlow({ closeBrace: true }, frame);
      return this.finishFrame(frame);
    }
    if (this.src[this.pos] === '\\') {
      const frame = newFrame(true);
      this.parseCommand(frame);
      return this.finishFrame(frame);
    }
    if (!this.eof() && this.src[this.pos] !== '\n') {
      const ch = this.src[this.pos++];
      return escapeLatexHtml(ch);
    }
    return '';
  }

  /** Renderiza um fragmento LaTeX cru (célula, título, macro) inline. */
  renderFragment(raw: string, inline = true): string {
    if (this.depth > MAX_DEPTH) return escapeLatexHtml(raw);
    const sub = new Parser(raw, this.formula, this.state, this.depth + 1);
    const frame = newFrame(inline);
    sub.parseFlow({}, frame);
    return sub.finishFrame(frame);
  }

  /* -- Montagem de parágrafos/blocos -- */

  private addInline(frame: Frame, html: string): void {
    if (html) frame.para.push(html);
  }

  private addBlock(frame: Frame, html: string): void {
    if (!html) return;
    this.flushPara(frame);
    frame.parts.push(html);
    frame.hasBlock = true;
  }

  private flushPara(frame: Frame): void {
    const content = frame.para.join('').trim();
    frame.para = [];
    if (!content) return;
    if (frame.inline) {
      frame.parts.push(content);
      return;
    }
    const align = frame.decl['text-align'];
    const style = align ? ` style="text-align: ${align}"` : '';
    frame.parts.push(`<p${style}>${content}</p>`);
    frame.hasBlock = true;
  }

  private paragraphBreak(frame: Frame): void {
    if (frame.inline) {
      if (frame.para.join('').trim()) frame.para.push('<br /><br />');
      return;
    }
    this.flushPara(frame);
  }

  finishFrame(frame: Frame): string {
    this.flushPara(frame);
    const html = frame.parts.join('\n');
    const declEntries = Object.entries(frame.decl);
    if (declEntries.length === 0 || !html.trim()) return html;
    const style = declEntries.map(([k, v]) => `${k}: ${v}`).join('; ');
    if (frame.hasBlock) return `<div style="${style}">${html}</div>`;
    return `<span style="${style}">${html}</span>`;
  }

  /* -- Texto comum -- */

  private renderTextRun(text: string): string {
    const transformed = text
      .replace(/---/g, '—')
      .replace(/--/g, '–')
      .replace(/``/g, '“')
      .replace(/''/g, '”')
      .replace(/`/g, '‘')
      .replace(/'/g, '’')
      .replace(/!`/g, '¡')
      .replace(/\?`/g, '¿');
    return escapeLatexHtml(transformed);
  }

  /* -- Captura crua de ambiente (matemática, verbatim, tabular) -- */

  /** Consome até o \end{name} correspondente e devolve o miolo cru. */
  captureEnvironmentRaw(name: string, nested = true): string {
    const start = this.pos;
    let depth = 1;
    const pattern = new RegExp(
      `\\\\(begin|end)\\{${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`,
      'g',
    );
    pattern.lastIndex = this.pos;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(this.src)) !== null) {
      if (match[1] === 'begin' && nested) {
        depth++;
      } else if (match[1] === 'end') {
        depth--;
        if (depth === 0) {
          const raw = this.src.slice(start, match.index);
          this.pos = match.index + match[0].length;
          return raw;
        }
      }
    }
    this.pos = this.src.length;
    return this.src.slice(start);
  }

  /* -- Fluxo principal -- */

  parseFlow(stop: FlowStop, frame: Frame): FlowReason {
    while (!this.eof()) {
      if (++this.state.steps > MAX_STEPS) {
        this.pos = this.src.length;
        return 'eof';
      }
      const ch = this.src[this.pos];

      if (ch === '\\') {
        const command = this.peekCommand();
        if (command === 'end') {
          const match = this.rest.match(/^\\end\{([^}]*)\}/);
          const envName = match ? match[1].trim() : '';
          if (stop.endEnv !== undefined && envName === stop.endEnv) {
            this.pos += match ? match[0].length : 4;
            return 'end';
          }
          if (stop.stopItem || stop.stopBibitem || stop.closeBrace) {
            return 'end';
          }
          // \end solto ou de ambiente ancestral: consome e segue.
          this.pos += match ? match[0].length : 4;
          if (stop.endEnv !== undefined) return 'end';
          continue;
        }
        if (command === 'item' && stop.stopItem) return 'item';
        if (command === 'bibitem' && stop.stopBibitem) return 'bibitem';
        if (command === 'endgroup') {
          this.pos += '\\endgroup'.length;
          if (stop.endGroup) return 'endgroup';
          continue;
        }
        this.parseCommand(frame);
        continue;
      }

      if (ch === '}') {
        this.pos++;
        if (stop.closeBrace) return 'brace';
        continue;
      }

      if (ch === '{') {
        this.pos++;
        const group = newFrame(true);
        this.parseFlow({ closeBrace: true }, group);
        const html = this.finishFrame(group);
        if (group.hasBlock && !frame.inline) this.addBlock(frame, html);
        else this.addInline(frame, html);
        continue;
      }

      if (ch === '%') {
        const newline = this.src.indexOf('\n', this.pos);
        this.pos = newline === -1 ? this.src.length : newline + 1;
        continue;
      }

      if (ch === '$') {
        this.parseDollarMath(frame);
        continue;
      }

      if (ch === '~') {
        this.pos++;
        this.addInline(frame, '&nbsp;');
        continue;
      }

      if (ch === '^' || ch === '_') {
        this.pos++;
        const arg = this.readArgInline();
        const tag = ch === '^' ? 'sup' : 'sub';
        this.addInline(frame, `<${tag}>${arg}</${tag}>`);
        continue;
      }

      if (ch === '\n') {
        const blank = this.rest.match(/^\n[ \t]*(\n[ \t]*)+/);
        if (blank) {
          this.pos += blank[0].length;
          this.paragraphBreak(frame);
        } else {
          this.pos++;
          this.addInline(frame, ' ');
        }
        continue;
      }

      if (ch === ' ' || ch === '\t' || ch === '\r') {
        const spaces = this.rest.match(/^[ \t\r]+/);
        this.pos += spaces ? spaces[0].length : 1;
        this.addInline(frame, ' ');
        continue;
      }

      // Corrida de texto comum até o próximo caractere especial.
      const run = this.rest.match(/^[^\\{}$%~^_\n]+/);
      if (run) {
        this.pos += run[0].length;
        this.addInline(frame, this.renderTextRun(run[0]));
        continue;
      }

      this.pos++;
      this.addInline(frame, escapeLatexHtml(ch));
    }
    return 'eof';
  }

  private parseDollarMath(frame: Frame): void {
    if (this.rest.startsWith('$$')) {
      const end = this.src.indexOf('$$', this.pos + 2);
      const math =
        end === -1 ? this.src.slice(this.pos + 2) : this.src.slice(this.pos + 2, end);
      this.pos = end === -1 ? this.src.length : end + 2;
      this.addBlock(
        frame,
        `<div class="latex-display-math">${this.formula(math, true)}</div>`,
      );
      return;
    }
    // $...$ na mesma linha (ou até o próximo $ não escapado).
    let i = this.pos + 1;
    while (i < this.src.length && this.src[i] !== '$' && this.src[i] !== '\n') {
      if (this.src[i] === '\\') i++;
      i++;
    }
    if (this.src[i] !== '$' || i === this.pos + 1) {
      this.pos++;
      this.addInline(frame, '$');
      return;
    }
    const math = this.src.slice(this.pos + 1, i);
    this.pos = i + 1;
    this.addInline(frame, this.formula(math, false));
  }

  /* -- Cores -- */

  resolveColor(spec: string): string | null {
    const text = spec.trim();
    if (!text) return null;
    // Expressão xcolor: nome!percentual!outra (mistura) ou nome!percentual.
    if (text.includes('!')) {
      const parts = text.split('!');
      let current = this.resolveColor(parts[0]);
      if (!current) return null;
      for (let i = 1; i < parts.length; i += 2) {
        const percent = parseFloat(parts[i]);
        const other = this.resolveColor(parts[i + 1] ?? 'white');
        if (!other || Number.isNaN(percent)) return current;
        const a = hexToRgb(current);
        const b = hexToRgb(other);
        if (!a || !b) return current;
        const t = Math.max(0, Math.min(100, percent)) / 100;
        current = rgbToHex(
          a[0] * t + b[0] * (1 - t),
          a[1] * t + b[1] * (1 - t),
          a[2] * t + b[2] * (1 - t),
        );
      }
      return current;
    }
    const known = this.state.colors.get(text) ?? this.state.colors.get(text.toLowerCase());
    if (known) return known;
    if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(text)) return text;
    if (/^[0-9a-f]{6}$/i.test(text)) return `#${text}`;
    return null;
  }

  private colorFromModel(model: string, spec: string): string | null {
    const values = spec.split(',').map((v) => parseFloat(v.trim()));
    switch (model.trim()) {
      case 'HTML':
        return /^[0-9a-f]{6}$/i.test(spec.trim()) ? `#${spec.trim()}` : null;
      case 'RGB':
        return values.length >= 3 ? rgbToHex(values[0], values[1], values[2]) : null;
      case 'rgb':
        return values.length >= 3
          ? rgbToHex(values[0] * 255, values[1] * 255, values[2] * 255)
          : null;
      case 'gray': {
        const v = (values[0] ?? 0) * 255;
        return rgbToHex(v, v, v);
      }
      case 'cmyk': {
        const [c, m, y, k] = values;
        return rgbToHex(
          255 * (1 - c) * (1 - k),
          255 * (1 - m) * (1 - k),
          255 * (1 - y) * (1 - k),
        );
      }
      case 'named':
        return this.resolveColor(spec);
      default:
        return this.resolveColor(spec);
    }
  }

  /** Lê cor no formato [modelo]{spec} ou {nome}. */
  private readColor(): string | null {
    const model = this.readOptionalArg();
    const spec = this.readRawArg();
    if (spec === null) return null;
    return model ? this.colorFromModel(model, spec) : this.resolveColor(spec);
  }

  /* -- Macros e definições -- */

  private defineMacro(name: string): void {
    // \newcommand{\foo}[n][default]{corpo} ou \newcommand\foo{corpo}
    const nameArg = this.readRawArg();
    if (!nameArg) return;
    const macroName = nameArg.replace(/^\\/, '').trim();
    if (!macroName) return;
    let args = 0;
    let optDefault: string | null = null;
    const firstOpt = this.readOptionalArg();
    if (firstOpt !== null && /^\d+$/.test(firstOpt.trim())) {
      args = parseInt(firstOpt.trim(), 10);
      optDefault = this.readOptionalArg();
    }
    const body = this.readRawArg() ?? '';
    void name;
    this.state.macros.set(macroName, { args, body, optDefault });
  }

  private expandMacro(frame: Frame, macro: Macro): void {
    const values: string[] = [];
    for (let i = 0; i < macro.args; i++) {
      if (i === 0 && macro.optDefault !== null) {
        values.push(this.readOptionalArg() ?? macro.optDefault);
      } else {
        values.push(this.readRawArg() ?? '');
      }
    }
    let expanded = macro.body;
    for (let i = macro.args; i >= 1; i--) {
      expanded = expanded.split(`#${i}`).join(values[i - 1] ?? '');
    }
    expanded = expanded.replace(/##/g, '#');
    if (this.depth > MAX_DEPTH) return;
    const sub = new Parser(expanded, this.formula, this.state, this.depth + 1);
    sub.parseFlow({}, frame);
  }

  /* -- Título / capa do \maketitle -- */

  private renderMaketitle(frame: Frame): void {
    const { title, author, date, institute } = this.state;
    if (!title && !author) return;
    const parts: string[] = ['<div class="latex-title">'];
    if (title) parts.push(`<h1>${this.renderFragment(title)}</h1>`);
    if (author) {
      const authorHtml = author
        .split(/\\and\b/)
        .map((part) => this.renderFragment(part.trim()))
        .join('<br />');
      parts.push(`<p class="latex-author">${authorHtml}</p>`);
    }
    if (institute) {
      parts.push(`<p class="latex-author">${this.renderFragment(institute)}</p>`);
    }
    if (date !== null && date.trim() !== '') {
      const dateHtml =
        date.trim() === '\\today'
          ? escapeLatexHtml(todayPtBr())
          : this.renderFragment(date);
      parts.push(`<p class="latex-date">${dateHtml}</p>`);
    }
    parts.push('</div>');
    this.addBlock(frame, parts.join('\n'));
  }

  /* -- Seções -- */

  private counter(name: string): number {
    return this.state.counters[name] ?? 0;
  }

  private bump(name: string): number {
    this.state.counters[name] = this.counter(name) + 1;
    return this.state.counters[name];
  }

  private sectionNumber(level: number): string {
    const c = this.state.counters;
    const top = this.state.appendix
      ? String.fromCharCode(64 + Math.max(1, c.section ?? 1))
      : String(c.section ?? 0);
    switch (level) {
      case 0:
        return String(c.part ?? 0);
      case 1:
        return this.state.appendix
          ? String.fromCharCode(64 + Math.max(1, c.chapter ?? 1))
          : String(c.chapter ?? 0);
      case 2:
        return (c.chapter ?? 0) > 0 ? `${c.chapter}.${c.section ?? 0}` : top;
      case 3:
        return `${this.sectionNumber(2)}.${c.subsection ?? 0}`;
      case 4:
        return `${this.sectionNumber(3)}.${c.subsubsection ?? 0}`;
      default:
        return '';
    }
  }

  private renderSection(
    frame: Frame,
    name: string,
    starred: boolean,
  ): void {
    const levels: Record<string, number> = {
      part: 0, chapter: 1, section: 2, subsection: 3,
      subsubsection: 4, paragraph: 5, subparagraph: 6,
      addsec: 2, minisec: 4,
    };
    const level = levels[name] ?? 2;
    this.readOptionalArg(); // título curto do sumário
    const titleHtml = this.readArgInline();
    const unnumbered = starred || name === 'addsec' || name === 'minisec';
    let number = '';
    if (!unnumbered) {
      if (level === 0) this.bump('part');
      else if (level === 1) {
        this.bump('chapter');
        this.state.counters.section = 0;
        this.state.counters.subsection = 0;
        this.state.counters.subsubsection = 0;
      } else if (level === 2) {
        this.bump('section');
        this.state.counters.subsection = 0;
        this.state.counters.subsubsection = 0;
      } else if (level === 3) {
        this.bump('subsection');
        this.state.counters.subsubsection = 0;
      } else if (level === 4) {
        this.bump('subsubsection');
      }
      number = level <= 4 ? this.sectionNumber(level) : '';
      if (number) this.state.lastNumber = number;
    }
    const id = slugify(stripTags(titleHtml), this.state.usedIds);
    if (level <= 4) {
      this.state.toc.push({ level, number, titleHtml, id });
    }
    const tag = `h${[1, 1, 2, 3, 4, 5, 6][level] ?? 2}`;
    const numberHtml = number
      ? `<span class="latex-section-number">${escapeLatexHtml(number)}</span> `
      : '';
    this.addBlock(
      frame,
      `<${tag} id="${id}" class="latex-${name}">${numberHtml}${titleHtml}</${tag}>`,
    );
  }

  /* -- Comando principal -- */

  parseCommand(frame: Frame): void {
    // \ seguido de caractere não-letra: \\, \%, \(, \', \, etc.
    const single = this.rest.match(/^\\([^a-zA-Z@])/s);
    if (single) {
      this.pos += 2;
      this.parseSymbolCommand(frame, single[1]);
      return;
    }
    const match = this.rest.match(/^\\([a-zA-Z@]+)(\*)?/);
    if (!match) {
      this.pos++;
      return;
    }
    const name = match[1];
    const starred = match[2] === '*';
    this.pos += match[0].length;
    // LaTeX engole espaços após o nome do comando.
    const spaces = this.rest.match(/^[ \t]+/);
    if (spaces) this.pos += spaces[0].length;

    if (name === 'begin') {
      const env = (this.readRawArg() ?? '').trim();
      this.handleEnvironment(frame, env);
      return;
    }
    if (name === 'end') {
      this.readRawArg();
      return;
    }
    if (name === 'begingroup') {
      const group = newFrame(true);
      this.parseFlow({ endGroup: true }, group);
      const html = this.finishFrame(group);
      if (group.hasBlock && !frame.inline) this.addBlock(frame, html);
      else this.addInline(frame, html);
      return;
    }

    const macro = this.state.macros.get(name);
    if (macro) {
      this.expandMacro(frame, macro);
      return;
    }

    // Definições e metadados.
    switch (name) {
      case 'definecolor': {
        const colorName = (this.readRawArg() ?? '').trim();
        const model = (this.readRawArg() ?? '').trim();
        const spec = this.readRawArg() ?? '';
        const css = this.colorFromModel(model, spec);
        if (colorName && css) this.state.colors.set(colorName, css);
        return;
      }
      case 'colorlet': {
        const colorName = (this.readRawArg() ?? '').trim();
        const css = this.resolveColor(this.readRawArg() ?? '');
        if (colorName && css) this.state.colors.set(colorName, css);
        return;
      }
      case 'newcommand':
      case 'renewcommand':
      case 'providecommand':
      case 'DeclareRobustCommand':
        this.defineMacro(name);
        return;
      case 'def': {
        // \def\foo#1#2{corpo}
        const defMatch = this.rest.match(/^\\([a-zA-Z@]+)((?:#[1-9])*)/);
        if (defMatch) {
          this.pos += defMatch[0].length;
          const args = (defMatch[2].match(/#/g) ?? []).length;
          const body = this.readRawArg() ?? '';
          this.state.macros.set(defMatch[1], { args, body, optDefault: null });
        }
        return;
      }
      case 'title':
        this.state.title = this.readRawArg();
        return;
      case 'author':
        this.state.author = this.readRawArg();
        return;
      case 'date':
        this.state.date = this.readRawArg();
        return;
      case 'institute':
      case 'affiliation':
      case 'affil':
        this.state.institute = this.readRawArg();
        return;
      case 'maketitle':
        this.renderMaketitle(frame);
        return;
      case 'documentclass': {
        const opts = this.readOptionalArg() ?? '';
        this.readRawArg();
        this.applyDocumentClassOptions(opts);
        return;
      }
      case 'usepackage':
      case 'RequirePackage': {
        const opts = this.readOptionalArg() ?? '';
        const pkg = (this.readRawArg() ?? '').trim();
        if (pkg.split(',').map((p) => p.trim()).includes('geometry')) {
          this.applyGeometryOptions(opts);
        }
        return;
      }
      case 'geometry':
        this.applyGeometryOptions(this.readRawArg() ?? '');
        return;
      case 'pagestyle':
      case 'thispagestyle': {
        const style = (this.readRawArg() ?? '').trim();
        if (style) this.state.pageStyle = style;
        return;
      }
      case 'pagenumbering': {
        const style = (this.readRawArg() ?? '').trim();
        if (style) this.state.pageNumbering = style;
        return;
      }
      case 'setcounter': {
        const counterName = (this.readRawArg() ?? '').trim();
        const value = parseInt((this.readRawArg() ?? '0').trim(), 10);
        if (!Number.isNaN(value)) {
          this.state.counters[counterName] = value;
          if (counterName === 'page') this.state.pageStart = value;
        }
        return;
      }
      case 'appendix':
        this.state.appendix = true;
        this.state.counters.chapter = 0;
        this.state.counters.section = 0;
        this.state.counters.subsection = 0;
        return;
      case 'tableofcontents':
        this.addBlock(frame, '\u0001TOC\u0002');
        return;
      case 'listoffigures':
        this.addBlock(frame, '\u0001LOF\u0002');
        return;
      case 'listoftables':
        this.addBlock(frame, '\u0001LOT\u0002');
        return;
    }

    // Seções.
    if (
      ['part', 'chapter', 'section', 'subsection', 'subsubsection',
        'paragraph', 'subparagraph', 'addsec', 'minisec'].includes(name)
    ) {
      this.renderSection(frame, name, starred);
      return;
    }

    // Declarações de tamanho/fonte/alinhamento.
    if (name in SIZE_SCALE) {
      frame.decl['font-size'] = `${SIZE_SCALE[name]}em`;
      return;
    }
    if (name in DECLARATIONS) {
      const [property, value] = DECLARATIONS[name];
      frame.decl[property] = value;
      return;
    }
    if (name === 'color') {
      const css = this.readColor();
      if (css) frame.decl.color = css;
      return;
    }
    if (name === 'fontsize') {
      const size = parseFloat(this.readRawArg() ?? '');
      this.readRawArg();
      if (!Number.isNaN(size) && size > 0) {
        frame.decl['font-size'] = `${Math.round((size / 12) * 1000) / 1000}em`;
      }
      return;
    }
    if (name === 'normalfont' || name === 'selectfont') return;

    // Formatação com argumento.
    const formatTags: Record<string, [string, string]> = {
      textbf: ['<strong>', '</strong>'],
      textit: ['<em>', '</em>'],
      emph: ['<em>', '</em>'],
      textsl: ['<span style="font-style: oblique">', '</span>'],
      textsc: ['<span style="font-variant: small-caps">', '</span>'],
      texttt: ['<code>', '</code>'],
      textsf: ['<span style="font-family: \'Inter\', sans-serif">', '</span>'],
      textrm: ['<span style="font-family: Georgia, serif">', '</span>'],
      textmd: ['<span style="font-weight: 400">', '</span>'],
      textup: ['<span style="font-style: normal">', '</span>'],
      textnormal: ['<span>', '</span>'],
      text: ['<span>', '</span>'],
      mathrm: ['<span style="font-style: normal">', '</span>'],
      mathbf: ['<strong>', '</strong>'],
      mathit: ['<em>', '</em>'],
      mathcal: ['<span style="font-variant: small-caps">', '</span>'],
      underline: ['<u>', '</u>'],
      textsuperscript: ['<sup>', '</sup>'],
      textsubscript: ['<sub>', '</sub>'],
      mbox: ['<span>', '</span>'],
      hbox: ['<span>', '</span>'],
      fbox: ['<span class="latex-fbox">', '</span>'],
      framebox: ['<span class="latex-fbox">', '</span>'],
      makebox: ['<span>', '</span>'],
      enquote: ['“', '”'],
      textquote: ['“', '”'],
      qq: ['“', '”'],
      scalebox: ['<span>', '</span>'],
      resizebox: ['<span>', '</span>'],
      reflectbox: ['<span>', '</span>'],
      rotatebox: ['<span>', '</span>'],
      raisebox: ['<span>', '</span>'],
      thanks: ['<span class="latex-thanks">', '</span>'],
      keywords: ['<p class="latex-keywords"><strong>Palavras-chave:</strong> ', '</p>'],
    };
    if (name in formatTags) {
      if (name === 'makebox' || name === 'framebox') this.readOptionalArg();
      if (name === 'scalebox' || name === 'rotatebox') {
        this.readRawArg();
        this.readOptionalArg();
      }
      if (name === 'resizebox') {
        this.readRawArg();
        this.readRawArg();
      }
      if (name === 'raisebox') {
        this.readRawArg();
        this.readOptionalArg();
        this.readOptionalArg();
      }
      const [open, close] = formatTags[name];
      const content = this.readArgInline();
      if (name === 'keywords') this.addBlock(frame, `${open}${content}${close}`);
      else this.addInline(frame, `${open}${content}${close}`);
      return;
    }

    switch (name) {
      case 'textcolor': {
        const css = this.readColor();
        const content = this.readArgInline();
        this.addInline(
          frame,
          css ? `<span style="color: ${css}">${content}</span>` : content,
        );
        return;
      }
      case 'colorbox': {
        const css = this.readColor();
        const content = this.readArgInline();
        this.addInline(
          frame,
          css
            ? `<span class="latex-colorbox" style="background-color: ${css}">${content}</span>`
            : content,
        );
        return;
      }
      case 'fcolorbox': {
        const border = this.readColor();
        const bg = this.readColor();
        const content = this.readArgInline();
        const styles = [
          border ? `border: 1px solid ${border}` : '',
          bg ? `background-color: ${bg}` : '',
        ].filter(Boolean).join('; ');
        this.addInline(
          frame,
          `<span class="latex-colorbox" style="${styles}">${content}</span>`,
        );
        return;
      }
      case 'parbox': {
        this.readOptionalArg();
        const width = dimensionToCss(this.readRawArg() ?? '');
        const content = this.readArgInline();
        const style = width ? ` style="width: ${width}; max-width: 100%"` : '';
        this.addInline(frame, `<span class="latex-parbox"${style}>${content}</span>`);
        return;
      }
      case 'footnote':
      case 'footnotetext': {
        const content = this.readArgInline();
        this.state.footnotes.push(content);
        const n = this.state.footnotes.length;
        this.addInline(
          frame,
          `<sup class="latex-footnote-ref"><a href="#latex-footnote-${n}">${n}</a></sup>`,
        );
        return;
      }
      case 'footnotemark': {
        const n = this.state.footnotes.length + 1;
        this.addInline(frame, `<sup class="latex-footnote-ref">${n}</sup>`);
        return;
      }
      case 'label': {
        const key = (this.readRawArg() ?? '').trim();
        if (key) this.state.labels.set(key, this.state.lastNumber || '');
        return;
      }
      case 'ref':
      case 'eqref':
      case 'pageref': {
        const key = (this.readRawArg() ?? '').trim();
        const token = name === 'eqref' ? `\u0001EQREF:${key}\u0002` : `\u0001REF:${key}\u0002`;
        this.addInline(frame, `<span class="latex-ref">${token}</span>`);
        return;
      }
      case 'cite':
      case 'citep':
      case 'citet':
      case 'autocite':
      case 'parencite':
      case 'textcite': {
        this.readOptionalArg();
        this.readOptionalArg();
        const keys = (this.readRawArg() ?? '').trim();
        this.addInline(
          frame,
          `<span class="latex-cite">\u0001CITE:${keys}\u0002</span>`,
        );
        return;
      }
      case 'caption': {
        this.readOptionalArg();
        const captionHtml = this.readArgInline();
        this.addBlock(frame, this.renderCaption(captionHtml));
        return;
      }
      case 'item': {
        this.readOptionalArg();
        this.paragraphBreak(frame);
        this.addInline(frame, '• ');
        return;
      }
      case 'bibitem': {
        this.readOptionalArg();
        this.readRawArg();
        this.paragraphBreak(frame);
        return;
      }
    }

    // Espaçamento, linhas e quebras.
    switch (name) {
      case 'vspace': {
        const css = dimensionToCss(this.readRawArg() ?? '');
        if (css && !css.startsWith('-')) {
          this.addBlock(frame, `<div class="latex-vspace" style="height: ${css}"></div>`);
        }
        return;
      }
      case 'hspace': {
        const css = dimensionToCss(this.readRawArg() ?? '');
        if (css) {
          this.addInline(
            frame,
            `<span class="latex-hspace" style="width: ${css}"></span>`,
          );
        }
        return;
      }
      case 'vfill':
        this.addBlock(frame, '<div class="latex-vfill"></div>');
        return;
      case 'hfill':
        this.addInline(frame, '<span class="latex-hfill"></span>');
        return;
      case 'smallskip':
        this.addBlock(frame, '<div class="latex-vspace" style="height: 0.3em"></div>');
        return;
      case 'medskip':
        this.addBlock(frame, '<div class="latex-vspace" style="height: 0.6em"></div>');
        return;
      case 'bigskip':
        this.addBlock(frame, '<div class="latex-vspace" style="height: 1em"></div>');
        return;
      case 'rule': {
        this.readOptionalArg();
        const width = dimensionToCss(this.readRawArg() ?? '');
        const height = dimensionToCss(this.readRawArg() ?? '');
        const heightEm = height ? parseFloat(height) : 0;
        if (width && heightEm <= 0.15) {
          this.addBlock(
            frame,
            `<div class="latex-rule" style="width: ${width}"></div>`,
          );
        } else if (width && height) {
          this.addInline(
            frame,
            `<span class="latex-rule-block" style="width: ${width}; height: ${height}"></span>`,
          );
        }
        return;
      }
      case 'hrule':
        this.addBlock(frame, '<div class="latex-rule" style="width: 100%"></div>');
        return;
      case 'hrulefill':
      case 'dotfill':
        this.addInline(frame, '<span class="latex-hfill latex-hrulefill"></span>');
        return;
      case 'newline':
      case 'linebreak':
        this.readOptionalArg();
        this.addInline(frame, '<br />');
        return;
      case 'newpage':
      case 'clearpage':
      case 'cleardoublepage':
      case 'pagebreak':
        this.readOptionalArg();
        this.addBlock(frame, '\u0001PAGEBREAK\u0002');
        return;
      case 'par':
        this.paragraphBreak(frame);
        return;
      case 'noindent':
      case 'indent':
        return;
      case 'today':
        this.addInline(frame, escapeLatexHtml(todayPtBr()));
        return;
      case 'LaTeX':
        this.addInline(frame, '<span class="latex-cmd">L<span class="latex-cmd-a">a</span>T<span class="latex-cmd-e">e</span>X</span>');
        return;
      case 'TeX':
        this.addInline(frame, '<span class="latex-cmd">T<span class="latex-cmd-e">e</span>X</span>');
        return;
      case 'href': {
        const url = (this.readRawArg() ?? '').trim();
        const content = this.readArgInline();
        if (/^(https?:|mailto:)/i.test(url)) {
          this.addInline(
            frame,
            `<a href="${escapeLatexHtml(url)}" target="_blank">${content}</a>`,
          );
        } else {
          this.addInline(frame, content);
        }
        return;
      }
      case 'url':
      case 'nolinkurl': {
        const url = (this.readRawArg() ?? '').trim();
        if (/^(https?:|mailto:)/i.test(url)) {
          this.addInline(
            frame,
            `<a href="${escapeLatexHtml(url)}" target="_blank">${escapeLatexHtml(url)}</a>`,
          );
        } else {
          this.addInline(frame, escapeLatexHtml(url));
        }
        return;
      }
      case 'includegraphics': {
        const opts = this.readOptionalArg() ?? '';
        const file = (this.readRawArg() ?? '').trim();
        this.addBlock(frame, this.renderImage(file, opts));
        return;
      }
      case 'input':
      case 'include': {
        const file = (this.readRawArg() ?? '').trim();
        this.addBlock(
          frame,
          `<div class="latex-external">Arquivo externo não carregado no preview: <code>${escapeLatexHtml(file)}</code></div>`,
        );
        return;
      }
      case 'verb':
      case 'lstinline': {
        if (name === 'lstinline') this.readOptionalArg();
        const delimiter = this.src[this.pos];
        if (delimiter === '{') {
          const content = this.readRawArg() ?? '';
          this.addInline(frame, `<code>${escapeLatexHtml(content)}</code>`);
        } else if (delimiter) {
          this.pos++;
          const end = this.src.indexOf(delimiter, this.pos);
          const content =
            end === -1 ? this.src.slice(this.pos) : this.src.slice(this.pos, end);
          this.pos = end === -1 ? this.src.length : end + 1;
          this.addInline(frame, `<code>${escapeLatexHtml(content)}</code>`);
        }
        return;
      }
      case 'SI':
      case 'qty': {
        const value = this.readArgInline();
        const unit = this.readArgInline();
        this.addInline(frame, `${value}&nbsp;${unit}`);
        return;
      }
      case 'si':
      case 'unit':
      case 'num': {
        this.addInline(frame, this.readArgInline());
        return;
      }
      case 'abstract': {
        const content = this.readArgInline();
        this.addBlock(
          frame,
          `<div class="latex-abstract"><h2 class="latex-abstract-title">Resumo</h2><p>${content}</p></div>`,
        );
        return;
      }
    }

    // Acentos como comando de letra única: \c{c}, \u{a}, \v{s}...
    if (name.length === 1 && name in ACCENTS) {
      const arg = this.readRawArg() ?? '';
      const base = arg === '\\i' ? 'i' : arg === '\\j' ? 'j' : arg;
      this.addInline(
        frame,
        escapeLatexHtml((base + ACCENTS[name]).normalize('NFC')),
      );
      return;
    }

    // Símbolos e letras gregas em texto.
    if (name in SYMBOLS) {
      this.addInline(frame, escapeLatexHtml(SYMBOLS[name]));
      return;
    }

    // Comandos matemáticos soltos em texto: KaTeX resolve.
    if (['frac', 'dfrac', 'tfrac', 'binom', 'sqrt', 'sum', 'int', 'prod',
      'lim', 'overline', 'underline', 'hat', 'vec', 'bar', 'tilde'].includes(name)) {
      let raw = `\\${name}`;
      if (name === 'sqrt') {
        const opt = this.readOptionalArg();
        if (opt !== null) raw += `[${opt}]`;
      }
      const argCount = ['frac', 'dfrac', 'tfrac', 'binom'].includes(name) ? 2 : 1;
      if (['sum', 'int', 'prod', 'lim'].includes(name)) {
        this.addInline(frame, this.formula(raw, false));
        return;
      }
      for (let i = 0; i < argCount; i++) {
        raw += `{${this.readRawArg() ?? ''}}`;
      }
      this.addInline(frame, this.formula(raw, false));
      return;
    }

    // Ignorados conhecidos: consome argumentos sem vazar.
    if (name in IGNORED_COMMANDS) {
      this.readOptionalArg();
      for (let i = 0; i < IGNORED_COMMANDS[name]; i++) this.readRawArg();
      return;
    }

    // Desconhecido: degrada para o conteúdo do último argumento.
    this.readOptionalArg();
    let lastArg: string | null = null;
    for (;;) {
      const saved = this.pos;
      this.skipSpacesAndComments();
      if (this.src[this.pos] === '{') {
        lastArg = this.readArgInline();
      } else {
        this.pos = saved;
        break;
      }
    }
    if (lastArg) this.addInline(frame, lastArg);
  }

  private parseSymbolCommand(frame: Frame, symbol: string): void {
    switch (symbol) {
      case '\\': {
        // \\ ou \\* ou \\[dimensão]
        if (this.src[this.pos] === '*') this.pos++;
        const spacing = this.readOptionalArg();
        this.addInline(frame, '<br />');
        if (spacing) {
          const css = dimensionToCss(spacing);
          if (css && !css.startsWith('-')) {
            this.addInline(
              frame,
              `<span class="latex-br-space" style="height: ${css}"></span>`,
            );
          }
        }
        return;
      }
      case '(':
      case '[': {
        const closing = symbol === '(' ? '\\)' : '\\]';
        const end = this.src.indexOf(closing, this.pos);
        const math =
          end === -1 ? this.src.slice(this.pos) : this.src.slice(this.pos, end);
        this.pos = end === -1 ? this.src.length : end + 2;
        if (symbol === '[') {
          this.addBlock(
            frame,
            `<div class="latex-display-math">${this.formula(math, true)}</div>`,
          );
        } else {
          this.addInline(frame, this.formula(math, false));
        }
        return;
      }
      case '%': case '$': case '&': case '#': case '_':
      case '{': case '}':
        this.addInline(frame, escapeLatexHtml(symbol));
        return;
      case ',':
        this.addInline(frame, '<span class="latex-thin-space"></span>');
        return;
      case ';':
      case ':':
        this.addInline(frame, '<span class="latex-med-space"></span>');
        return;
      case '!':
      case '/':
      case '-':
      case '@':
      case '<':
      case '>':
      case '+':
        return;
      case ' ':
        this.addInline(frame, ' ');
        return;
      case '~':
        this.addInline(frame, '&nbsp;');
        return;
      default: {
        if (symbol in ACCENTS) {
          const arg = this.readRawArg() ?? '';
          const base = arg === '\\i' ? 'i' : arg === '\\j' ? 'j' : arg;
          this.addInline(
            frame,
            escapeLatexHtml((base + ACCENTS[symbol]).normalize('NFC')),
          );
          return;
        }
        // Símbolo desconhecido: some sem vazar.
      }
    }
  }

  private renderCaption(captionHtml: string): string {
    const float = this.state.floatStack[this.state.floatStack.length - 1];
    if (float === 'figure' || float === 'table') {
      const number = String(this.bump(float));
      this.state.lastNumber = number;
      const label = float === 'figure' ? 'Figura' : 'Tabela';
      const list = float === 'figure' ? this.state.figures : this.state.tables;
      list.push({ number, captionHtml });
      return `<div class="latex-caption"><strong>${label} ${number}:</strong> ${captionHtml}</div>`;
    }
    return `<div class="latex-caption">${captionHtml}</div>`;
  }

  private renderImage(file: string, opts: string): string {
    const widthMatch = opts.match(/width\s*=\s*([^,\]]+)/);
    const width = widthMatch ? dimensionToCss(widthMatch[1].trim()) : null;
    const style = width ? ` style="width: ${width}; max-width: 100%"` : '';
    if (/^(data:image\/|https?:\/\/)/i.test(file)) {
      return `<img class="latex-image" src="${escapeLatexHtml(file)}" alt="${escapeLatexHtml(file.split('/').pop() ?? 'imagem')}"${style} />`;
    }
    const fileName = file.split('/').pop() ?? file;
    return `<div class="latex-image-placeholder"${style}><span class="latex-image-icon">▦</span><span>Imagem: <code>${escapeLatexHtml(fileName)}</code></span></div>`;
  }

  /* -- Página (geometry / documentclass) -- */

  private applyDocumentClassOptions(opts: string): void {
    const page = this.state.page;
    for (const opt of opts.split(',').map((o) => o.trim())) {
      if (opt === '10pt') page.baseFontPt = 10;
      else if (opt === '11pt') page.baseFontPt = 11;
      else if (opt === '12pt') page.baseFontPt = 12;
      else if (opt === 'a4paper') page.paper = 'a4';
      else if (opt === 'letterpaper') page.paper = 'letter';
      else if (opt === 'a5paper') page.paper = 'a5';
      else if (opt === 'legalpaper') page.paper = 'legal';
      else if (opt === 'landscape') page.landscape = true;
      else if (opt === 'twocolumn') page.twoColumn = true;
    }
  }

  private applyGeometryOptions(opts: string): void {
    const page = this.state.page;
    const toCm = (value: string): number | null => {
      const match = value.trim().match(/^(-?[0-9]*\.?[0-9]+)(cm|mm|in|pt|em)?$/);
      if (!match) return null;
      const n = parseFloat(match[1]);
      const unit = match[2] ?? 'cm';
      const factor: Record<string, number> = {
        cm: 1, mm: 0.1, in: 2.54, pt: 0.0351, em: 0.42,
      };
      return n * (factor[unit] ?? 1);
    };
    for (const part of opts.split(',')) {
      const [keyRaw, valueRaw] = part.split('=').map((s) => s?.trim());
      const key = (keyRaw ?? '').toLowerCase();
      if (!valueRaw) {
        if (key === 'a4paper') page.paper = 'a4';
        else if (key === 'letterpaper') page.paper = 'letter';
        else if (key === 'a5paper') page.paper = 'a5';
        else if (key === 'legalpaper') page.paper = 'legal';
        else if (key === 'landscape') page.landscape = true;
        continue;
      }
      const cm = toCm(valueRaw);
      if (cm === null) continue;
      switch (key) {
        case 'margin':
          page.marginTopCm = page.marginBottomCm = cm;
          page.marginLeftCm = page.marginRightCm = cm;
          break;
        case 'hmargin':
        case 'left':
          page.marginLeftCm = cm;
          if (key === 'hmargin') page.marginRightCm = cm;
          break;
        case 'right':
          page.marginRightCm = cm;
          break;
        case 'vmargin':
        case 'top':
          page.marginTopCm = cm;
          if (key === 'vmargin') page.marginBottomCm = cm;
          break;
        case 'bottom':
          page.marginBottomCm = cm;
          break;
        case 'textwidth': {
          const paperWidth = PAPER_CM[page.paper][0];
          const side = Math.max(0.5, (paperWidth - cm) / 2);
          page.marginLeftCm = page.marginRightCm = side;
          break;
        }
        case 'textheight': {
          const paperHeight = PAPER_CM[page.paper][1];
          const side = Math.max(0.5, (paperHeight - cm) / 2);
          page.marginTopCm = page.marginBottomCm = side;
          break;
        }
      }
    }
  }

  /* -- Ambientes -- */

  private handleEnvironment(frame: Frame, env: string): void {
    const base = env.replace(/\*$/, '');

    if (env === 'document') {
      this.parseFlow({ endEnv: 'document' }, frame);
      return;
    }

    if (MATH_ENVIRONMENTS.has(env)) {
      const raw = this.captureEnvironmentRaw(env);
      this.addMathEnvironment(frame, env, raw);
      return;
    }

    if (VERBATIM_ENVIRONMENTS.has(env)) {
      if (env === 'lstlisting') this.readOptionalArg();
      if (env === 'minted') {
        this.readOptionalArg();
        this.readRawArg();
      }
      const raw = this.captureEnvironmentRaw(env, false);
      if (base !== 'filecontents') {
        const code = raw.replace(/^\n/, '').replace(/\n[ \t]*$/, '');
        this.addBlock(
          frame,
          `<pre class="latex-verbatim"><code>${escapeLatexHtml(code)}</code></pre>`,
        );
      }
      return;
    }

    if (env === 'comment') {
      this.captureEnvironmentRaw(env, false);
      return;
    }

    if (['tikzpicture', 'picture', 'pgfpicture', 'axis'].includes(base)) {
      this.readOptionalArg();
      this.captureEnvironmentRaw(env);
      this.addBlock(
        frame,
        '<div class="latex-tikz-placeholder">Desenho TikZ — não renderizado no preview (compile para ver a figura)</div>',
      );
      return;
    }

    if (['itemize', 'enumerate', 'description'].includes(base)) {
      const opts = this.readOptionalArg() ?? '';
      this.addBlock(frame, this.renderList(env, base, opts));
      return;
    }

    if (['tabular', 'tabularx', 'tabulary', 'longtable', 'array',
      'supertabular', 'tabular*'].includes(base)) {
      let spec: string;
      if (base === 'tabularx' || base === 'tabulary' || base === 'tabular*') {
        this.readRawArg(); // largura total
        spec = this.readRawArg() ?? '';
      } else {
        this.readOptionalArg();
        spec = this.readRawArg() ?? '';
      }
      const raw = this.captureEnvironmentRaw(env);
      this.addBlock(frame, this.renderTable(raw, spec));
      return;
    }

    if (base === 'figure' || base === 'table' || base === 'wrapfigure' ||
      base === 'wraptable') {
      this.readOptionalArg();
      if (base.startsWith('wrap')) {
        this.readRawArg();
        this.readRawArg();
      }
      const floatType = base.includes('figure') ? 'figure' : 'table';
      this.state.floatStack.push(floatType);
      const inner = newFrame(false);
      inner.decl['text-align'] = 'center';
      this.parseFlow({ endEnv: env }, inner);
      this.state.floatStack.pop();
      const html = this.finishFrame(inner);
      this.addBlock(frame, `<div class="latex-${floatType}">${html}</div>`);
      return;
    }

    if (env === 'titlepage') {
      const inner = newFrame(false);
      this.parseFlow({ endEnv: env }, inner);
      const html = this.finishFrame(inner);
      this.addBlock(frame, '\u0001PAGEBREAK\u0002');
      this.addBlock(frame, `<div class="latex-titlepage">${html}</div>`);
      this.addBlock(frame, '\u0001PAGEBREAK\u0002');
      return;
    }

    if (base === 'abstract') {
      const inner = newFrame(false);
      this.parseFlow({ endEnv: env }, inner);
      const html = this.finishFrame(inner);
      this.addBlock(
        frame,
        `<div class="latex-abstract"><h2 class="latex-abstract-title">Resumo</h2>${html}</div>`,
      );
      return;
    }

    if (['center', 'flushleft', 'flushright'].includes(base)) {
      const inner = newFrame(false);
      inner.decl['text-align'] =
        base === 'center' ? 'center' : base === 'flushleft' ? 'left' : 'right';
      this.parseFlow({ endEnv: env }, inner);
      this.addBlock(frame, this.finishFrame(inner));
      return;
    }

    if (['quote', 'quotation', 'verse'].includes(base)) {
      const inner = newFrame(false);
      this.parseFlow({ endEnv: env }, inner);
      const html = this.finishFrame(inner);
      this.addBlock(frame, `<blockquote class="latex-${base}">${html}</blockquote>`);
      return;
    }

    if (base === 'minipage') {
      this.readOptionalArg();
      this.readOptionalArg();
      this.readOptionalArg();
      const width = dimensionToCss(this.readRawArg() ?? '');
      const inner = newFrame(false);
      this.parseFlow({ endEnv: env }, inner);
      const html = this.finishFrame(inner);
      const style = width ? ` style="width: ${width}; max-width: 100%"` : '';
      this.addInline(frame, `<span class="latex-minipage"${style}>${html}</span>`);
      return;
    }

    if (['tcolorbox', 'mdframed', 'framed', 'shaded', 'quotebox',
      'algorithm', 'citetitle'].includes(base)) {
      const opts = this.readOptionalArg() ?? '';
      const titleMatch = opts.match(/title\s*=\s*\{?([^,\]]+)\}?/);
      const inner = newFrame(false);
      this.parseFlow({ endEnv: env }, inner);
      const html = this.finishFrame(inner);
      const title = titleMatch
        ? `<div class="latex-box-title">${this.renderFragment(titleMatch[1].trim())}</div>`
        : '';
      this.addBlock(frame, `<div class="latex-box">${title}${html}</div>`);
      return;
    }

    if (base === 'thebibliography') {
      this.readRawArg();
      this.addBlock(frame, this.renderBibliography(env));
      return;
    }

    if (base in THEOREM_LABELS) {
      const opts = this.readOptionalArg();
      const inner = newFrame(false);
      this.parseFlow({ endEnv: env }, inner);
      const html = this.finishFrame(inner);
      let label = THEOREM_LABELS[base];
      if (base !== 'proof') {
        label += ` ${this.bump('theorem')}`;
        this.state.lastNumber = String(this.counter('theorem'));
      }
      const title = opts ? ` (${this.renderFragment(opts)})` : '';
      this.addBlock(
        frame,
        `<div class="latex-theorem"><p><strong>${label}${title}.</strong></p>${html}</div>`,
      );
      return;
    }

    if (base in SIZE_SCALE || base in DECLARATIONS) {
      const inner = newFrame(false);
      if (base in SIZE_SCALE) inner.decl['font-size'] = `${SIZE_SCALE[base]}em`;
      else {
        const [property, value] = DECLARATIONS[base];
        inner.decl[property] = value;
      }
      this.parseFlow({ endEnv: env }, inner);
      this.addBlock(frame, this.finishFrame(inner));
      return;
    }

    if (['spacing', 'singlespace', 'doublespace', 'onehalfspace',
      'landscape', 'appendices', 'small', 'footnotesize'].includes(base)) {
      if (base === 'spacing') this.readRawArg();
      const inner = newFrame(frame.inline);
      this.parseFlow({ endEnv: env }, inner);
      const html = this.finishFrame(inner);
      if (inner.hasBlock && !frame.inline) this.addBlock(frame, html);
      else this.addInline(frame, html);
      return;
    }

    // Ambiente desconhecido: mostra o conteúdo, sem vazar comandos.
    this.readOptionalArg();
    const saved = this.pos;
    this.skipSpacesAndComments();
    if (this.src[this.pos] === '{') {
      const argStart = this.pos;
      const arg = this.readRawArg() ?? '';
      if (!looksLikeSpec(arg)) this.pos = argStart;
    } else {
      this.pos = saved;
    }
    const inner = newFrame(frame.inline);
    this.parseFlow({ endEnv: env }, inner);
    const html = this.finishFrame(inner);
    if (!html.trim()) return;
    const className = `latex-env-${base.replace(/[^a-zA-Z0-9-]/g, '')}`;
    if (inner.hasBlock && !frame.inline) {
      this.addBlock(frame, `<div class="${className}">${html}</div>`);
    } else {
      this.addInline(frame, html);
    }
  }

  private addMathEnvironment(frame: Frame, env: string, raw: string): void {
    const base = env.replace(/\*$/, '');
    const numbered = !env.endsWith('*') &&
      ['equation', 'align', 'gather', 'multline', 'eqnarray', 'alignat', 'flalign'].includes(base);
    let math = raw.trim();
    if (base === 'align' || base === 'alignat' || base === 'flalign' ||
      base === 'eqnarray') {
      math = math.replace(/&=/g, '&=').replace(/=&/g, '&=');
      math = `\\begin{aligned}${math}\\end{aligned}`;
    } else if (base === 'gather' || base === 'multline') {
      math = `\\begin{gathered}${math}\\end{gathered}`;
    } else if (base !== 'equation' && base !== 'displaymath' && base !== 'math') {
      math = `\\begin{${base}}${math}\\end{${base}}`;
    }
    const labelKeys = [...math.matchAll(/\\label\{([^}]*)\}/g)].map((m) => m[1].trim());
    math = math.replace(/\\label\{[^}]*\}/g, '').replace(/\\nonumber/g, '');
    if (INLINE_MATH_ENVIRONMENTS.has(base) && base !== 'array') {
      this.addInline(frame, this.formula(math, false));
      return;
    }
    let numberHtml = '';
    if (numbered) {
      const n = this.bump('equation');
      this.state.lastNumber = String(n);
      numberHtml = `<span class="latex-eq-number">(${n})</span>`;
    }
    for (const key of labelKeys) {
      if (key) this.state.labels.set(key, this.state.lastNumber);
    }
    this.addBlock(
      frame,
      `<div class="latex-display-math">${this.formula(math, true)}${numberHtml}</div>`,
    );
  }

  /* -- Listas -- */

  private renderList(env: string, base: string, opts: string): string {
    const items: string[] = [];
    // Descarta texto antes do primeiro \item.
    for (;;) {
      const reason = this.parseFlow({ stopItem: true, endEnv: env }, newFrame(true));
      if (reason !== 'item') {
        const match = this.rest.match(/^\\end\{([^}]*)\}/);
        if (match && match[1].trim() === env) this.pos += match[0].length;
        break;
      }
      this.pos += '\\item'.length;
      const label = this.readOptionalArg();
      const itemFrame = newFrame(false);
      const itemReason = this.parseFlow({ stopItem: true, endEnv: env }, itemFrame);
      const content = this.finishFrame(itemFrame);
      if (base === 'description') {
        const term = label ? this.renderFragment(label) : '';
        items.push(`<dt>${term}</dt><dd>${content}</dd>`);
      } else {
        const marker = label
          ? `<span class="latex-item-label">${this.renderFragment(label)}</span> `
          : '';
        items.push(`<li>${marker}${content}</li>`);
      }
      if (itemReason === 'end' || this.eof()) {
        const match = this.rest.match(/^\\end\{([^}]*)\}/);
        if (match && match[1].trim() === env) this.pos += match[0].length;
        break;
      }
    }
    if (base === 'description') {
      return `<dl class="latex-list latex-description">${items.join('\n')}</dl>`;
    }
    const tag = base === 'enumerate' ? 'ol' : 'ul';
    let style = '';
    if (base === 'enumerate') {
      if (/\[?\(?a[).\]]/.test(opts) || opts.includes('label=\\alph')) {
        style = ' style="list-style-type: lower-alpha"';
      } else if (opts.includes('label=\\roman') || /\[i[).\]]/.test(opts)) {
        style = ' style="list-style-type: lower-roman"';
      } else if (opts.includes('label=\\Alph')) {
        style = ' style="list-style-type: upper-alpha"';
      } else if (opts.includes('label=\\Roman')) {
        style = ' style="list-style-type: upper-roman"';
      }
    }
    return `<${tag} class="latex-list"${style}>${items.join('\n')}</${tag}>`;
  }

  private renderBibliography(env: string): string {
    const items: string[] = [];
    for (;;) {
      const reason = this.parseFlow(
        { stopBibitem: true, endEnv: env },
        newFrame(true),
      );
      if (reason !== 'bibitem') {
        const match = this.rest.match(/^\\end\{([^}]*)\}/);
        if (match && match[1].trim() === env) this.pos += match[0].length;
        break;
      }
      this.pos += '\\bibitem'.length;
      const label = this.readOptionalArg();
      const key = (this.readRawArg() ?? '').trim();
      this.state.bibCount++;
      const number = label?.trim() || String(this.state.bibCount);
      if (key) this.state.bib.set(key, number);
      const itemFrame = newFrame(false);
      const itemReason = this.parseFlow({ stopBibitem: true, endEnv: env }, itemFrame);
      const content = this.finishFrame(itemFrame);
      const id = key ? ` id="latex-ref-${escapeLatexHtml(key)}"` : '';
      items.push(
        `<li${id}><span class="latex-bib-label">[${escapeLatexHtml(number)}]</span> ${content}</li>`,
      );
      if (itemReason === 'end' || this.eof()) {
        const match = this.rest.match(/^\\end\{([^}]*)\}/);
        if (match && match[1].trim() === env) this.pos += match[0].length;
        break;
      }
    }
    return `<div class="latex-bibliography"><h2 class="latex-section">Referências</h2><ol class="latex-bib-list">${items.join('\n')}</ol></div>`;
  }

  /* -- Tabelas -- */

  private renderTable(rawInput: string, spec: string): string {
    let raw = rawInput;
    // longtable: mantém o primeiro cabeçalho e o corpo; descarta
    // cabeçalho repetido e rodapés de continuação.
    if (raw.includes('\\endfirsthead')) {
      const firstHeadEnd = raw.indexOf('\\endfirsthead');
      const head = raw.slice(0, firstHeadEnd);
      const rest = raw.slice(firstHeadEnd + '\\endfirsthead'.length);
      const lastFoot = Math.max(
        rest.lastIndexOf('\\endlastfoot'),
        rest.lastIndexOf('\\endfoot'),
      );
      const body =
        lastFoot >= 0
          ? rest.slice(rest.indexOf('}', lastFoot) + 1)
          : rest.replace(/[\s\S]*?\\endhead/, '');
      raw = `${head}\n${body}`;
    }
    raw = raw.replace(/\\end(firsthead|head|foot|lastfoot)\b/g, '');

    const columns = parseColumnSpec(spec);
    const bordered = spec.includes('|');
    const rowTexts = splitTableRows(raw);
    const rowsHtml: string[] = [];
    let captionHtml = '';
    let pendingTopBorder = false;

    for (const rowText of rowTexts) {
      let row = rowText.trim();
      let rowColor: string | null = null;
      let topBorder = pendingTopBorder;
      let bottomBorder = false;
      pendingTopBorder = false;

      // Comandos de linha no início: \hline, \toprule, \rowcolor...
      for (;;) {
        const match = row.match(
          /^\\(hline|toprule|midrule|bottomrule|cline|rowcolor|addlinespace|caption|label|centering|raggedright|raggedleft)\b\*?/,
        );
        if (!match) break;
        const command = match[1];
        row = row.slice(match[0].length).trimStart();
        if (command === 'hline' || command === 'toprule' || command === 'midrule') {
          topBorder = true;
        } else if (command === 'bottomrule') {
          bottomBorder = true;
        } else if (command === 'cline' || command === 'label') {
          row = stripLeadingArg(row);
        } else if (command === 'addlinespace') {
          row = stripLeadingOptional(row);
        } else if (command === 'rowcolor') {
          const parsed = readColorFromText(row, (s) => this.resolveColor(s),
            (m, s) => this.colorFromModel(m, s));
          rowColor = parsed.color;
          row = parsed.rest.trimStart();
        } else if (command === 'caption') {
          const arg = readArgFromText(row);
          if (arg) {
            const pushed = this.state.floatStack[this.state.floatStack.length - 1] !== 'table';
            if (pushed) this.state.floatStack.push('table');
            captionHtml = this.renderCaption(this.renderFragment(arg.value));
            if (pushed) this.state.floatStack.pop();
            row = arg.rest.trimStart();
          }
        }
      }
      // \hline no fim da linha vira borda inferior.
      if (/\\(hline|bottomrule)\s*$/.test(row)) {
        bottomBorder = true;
        row = row.replace(/\\(hline|bottomrule)\s*$/, '').trim();
      }
      if (!row) {
        if (topBorder || bottomBorder) pendingTopBorder = true;
        continue;
      }

      const cells = splitTableCells(row);
      const cellsHtml: string[] = [];
      let columnIndex = 0;
      for (const cellRaw of cells) {
        let cell = cellRaw.trim();
        let colspan = 1;
        let rowspan = 1;
        let cellColor: string | null = null;
        let alignOverride: string | null = null;

        const multi = cell.match(/^\\multicolumn\s*/);
        if (multi) {
          let rest = cell.slice(multi[0].length);
          const n = readArgFromText(rest);
          const colSpec = n ? readArgFromText(n.rest) : null;
          const content = colSpec ? readArgFromText(colSpec.rest) : null;
          if (n && colSpec && content) {
            colspan = Math.max(1, parseInt(n.value, 10) || 1);
            const parsedSpec = parseColumnSpec(colSpec.value);
            alignOverride = parsedSpec[0]?.align ?? null;
            cell = content.value;
            rest = content.rest;
            if (rest.trim()) cell += ` ${rest.trim()}`;
          }
        }
        const multirow = cell.match(/^\\multirow\s*/);
        if (multirow) {
          let rest = cell.slice(multirow[0].length);
          const n = readArgFromText(rest);
          const width = n ? readArgFromText(n.rest) : null;
          const content = width ? readArgFromText(width.rest) : null;
          if (n && width && content) {
            rowspan = Math.max(1, parseInt(n.value, 10) || 1);
            cell = content.value;
            rest = content.rest;
            if (rest.trim()) cell += ` ${rest.trim()}`;
          }
        }
        const cellColorMatch = cell.match(/^\\cellcolor\s*/);
        if (cellColorMatch) {
          const parsed = readColorFromText(
            cell.slice(cellColorMatch[0].length),
            (s) => this.resolveColor(s),
            (m, s) => this.colorFromModel(m, s),
          );
          cellColor = parsed.color;
          cell = parsed.rest.trim();
        }
        cell = cell.replace(/^\\(centering|raggedright|raggedleft)\b\s*/, () => {
          return '';
        });

        const column = columns[columnIndex];
        const styles: string[] = [];
        const align = alignOverride ?? column?.align;
        if (align) styles.push(`text-align: ${align}`);
        if (column?.width) styles.push(`width: ${column.width}`, 'max-width: 100%');
        const bg = cellColor ?? rowColor;
        if (bg) styles.push(`background-color: ${bg}`);
        const attrs = [
          colspan > 1 ? ` colspan="${colspan}"` : '',
          rowspan > 1 ? ` rowspan="${rowspan}"` : '',
          styles.length ? ` style="${styles.join('; ')}"` : '',
        ].join('');
        const content = this.renderFragment(cell, true);
        cellsHtml.push(`<td${attrs}>${content}</td>`);
        columnIndex += colspan;
      }
      const rowClasses = [
        topBorder ? 'latex-row-top-border' : '',
        bottomBorder ? 'latex-row-bottom-border' : '',
      ].filter(Boolean).join(' ');
      const rowAttr = rowClasses ? ` class="${rowClasses}"` : '';
      rowsHtml.push(`<tr${rowAttr}>${cellsHtml.join('')}</tr>`);
    }

    const tableClass = bordered ? 'latex-table latex-table-bordered' : 'latex-table';
    return `<div class="latex-table-wrap">${captionHtml}<table class="${tableClass}"><tbody>${rowsHtml.join('\n')}</tbody></table></div>`;
  }
}

/* --- Auxiliares de tabela (texto cru) -------------------------------- */

interface ColumnDef {
  align: string;
  width: string | null;
}

function parseColumnSpec(spec: string): ColumnDef[] {
  const columns: ColumnDef[] = [];
  let i = 0;
  const readBraced = (): string => {
    if (spec[i] !== '{') return '';
    let depth = 0;
    const start = i;
    while (i < spec.length) {
      if (spec[i] === '{') depth++;
      else if (spec[i] === '}') {
        depth--;
        if (depth === 0) {
          i++;
          return spec.slice(start + 1, i - 1);
        }
      }
      i++;
    }
    return spec.slice(start + 1);
  };
  while (i < spec.length) {
    const ch = spec[i];
    if (ch === 'l' || ch === 'c' || ch === 'r') {
      columns.push({
        align: ch === 'l' ? 'left' : ch === 'c' ? 'center' : 'right',
        width: null,
      });
      i++;
    } else if (ch === 'p' || ch === 'm' || ch === 'b') {
      i++;
      const width = dimensionToCss(readBraced());
      columns.push({ align: 'left', width });
    } else if (ch === 'X') {
      columns.push({ align: 'left', width: null });
      i++;
    } else if (ch === 's' || ch === 'S') {
      columns.push({ align: 'center', width: null });
      i++;
    } else if (ch === '*') {
      i++;
      const count = parseInt(readBraced(), 10) || 1;
      const sub = parseColumnSpec(readBraced());
      for (let n = 0; n < count; n++) columns.push(...sub);
    } else if (ch === '@' || ch === '!' || ch === '>' || ch === '<') {
      i++;
      readBraced();
    } else {
      i++;
    }
  }
  return columns;
}

/** Divide o corpo da tabela em linhas por \\ de nível zero. */
function splitTableRows(raw: string): string[] {
  const rows: string[] = [];
  let current = '';
  let braceDepth = 0;
  let envDepth = 0;
  let inMath = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '%' && raw[i - 1] !== '\\') {
      const newline = raw.indexOf('\n', i);
      i = newline === -1 ? raw.length : newline;
      current += ' ';
      continue;
    }
    if (ch === '$' && raw[i - 1] !== '\\') inMath = !inMath;
    if (!inMath && ch === '{') braceDepth++;
    if (!inMath && ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    if (raw.startsWith('\\begin{', i)) envDepth++;
    if (raw.startsWith('\\end{', i)) envDepth = Math.max(0, envDepth - 1);
    if (
      !inMath && braceDepth === 0 && envDepth === 0 &&
      ch === '\\' && raw[i + 1] === '\\'
    ) {
      rows.push(current);
      current = '';
      i++;
      if (raw[i + 1] === '*') i++;
      // \\[dimensão]
      const spacing = raw.slice(i + 1).match(/^\s*\[[^\]]*\]/);
      if (spacing) i += spacing[0].length;
      continue;
    }
    current += ch;
  }
  if (current.trim()) rows.push(current);
  return rows;
}

/** Divide uma linha em células por & de nível zero. */
function splitTableCells(row: string): string[] {
  const cells: string[] = [];
  let current = '';
  let braceDepth = 0;
  let envDepth = 0;
  let inMath = false;
  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '$' && row[i - 1] !== '\\') inMath = !inMath;
    if (!inMath && ch === '{') braceDepth++;
    if (!inMath && ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    if (row.startsWith('\\begin{', i)) envDepth++;
    if (row.startsWith('\\end{', i)) envDepth = Math.max(0, envDepth - 1);
    if (!inMath && braceDepth === 0 && envDepth === 0 && ch === '&') {
      cells.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current);
  return cells;
}

function readArgFromText(
  text: string,
): { value: string; rest: string } | null {
  const trimmed = text.trimStart();
  if (!trimmed.startsWith('{')) return null;
  let depth = 0;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\') {
      i++;
      continue;
    }
    if (trimmed[i] === '{') depth++;
    else if (trimmed[i] === '}') {
      depth--;
      if (depth === 0) {
        return { value: trimmed.slice(1, i), rest: trimmed.slice(i + 1) };
      }
    }
  }
  return { value: trimmed.slice(1), rest: '' };
}

function stripLeadingArg(text: string): string {
  const arg = readArgFromText(text);
  return arg ? arg.rest.trimStart() : text;
}

function stripLeadingOptional(text: string): string {
  return text.replace(/^\s*\[[^\]]*\]\s*/, '');
}

function readColorFromText(
  text: string,
  resolve: (spec: string) => string | null,
  fromModel: (model: string, spec: string) => string | null,
): { color: string | null; rest: string } {
  let rest = text.trimStart();
  let model: string | null = null;
  const optional = rest.match(/^\[([^\]]*)\]\s*/);
  if (optional) {
    model = optional[1];
    rest = rest.slice(optional[0].length);
  }
  const arg = readArgFromText(rest);
  if (!arg) return { color: null, rest };
  return {
    color: model ? fromModel(model, arg.value) : resolve(arg.value),
    rest: arg.rest,
  };
}

function looksLikeSpec(arg: string): boolean {
  const text = arg.trim();
  return (
    /\\(textwidth|linewidth|columnwidth)/.test(text) ||
    /^[0-9.]+\s*(cm|mm|in|pt|em|ex)$/.test(text) ||
    /^[lcr|@{}!><\s]+$/.test(text) ||
    text.includes('=')
  );
}

/* --- Página A4 estilo Overleaf --------------------------------------- */

const PAPER_CM: Record<PageSettings['paper'], [number, number]> = {
  a4: [21, 29.7],
  letter: [21.59, 27.94],
  a5: [14.85, 21],
  legal: [21.59, 35.56],
};

const PAGE_WIDTH_EM: Record<PageSettings['paper'], number> = {
  a4: 48,
  letter: 49.3,
  a5: 34,
  legal: 49.3,
};

function todayPtBr(): string {
  return new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function pageNumberText(n: number, numbering: string): string {
  switch (numbering) {
    case 'roman': {
      const table: [number, string][] = [
        [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'],
        [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'],
        [5, 'v'], [4, 'iv'], [1, 'i'],
      ];
      let value = n;
      let out = '';
      for (const [v, s] of table) {
        while (value >= v) {
          out += s;
          value -= v;
        }
      }
      return out || String(n);
    }
    case 'Roman':
      return pageNumberText(n, 'roman').toUpperCase();
    case 'alph':
      return String.fromCharCode(96 + Math.max(1, Math.min(26, n)));
    case 'Alph':
      return String.fromCharCode(64 + Math.max(1, Math.min(26, n)));
    default:
      return String(n);
  }
}

function wrapInPages(html: string, state: LatexState): string {
  const page = state.page;
  const [paperWidthCm, paperHeightCm] = PAPER_CM[page.paper];
  const widthEm = PAGE_WIDTH_EM[page.paper] * (page.landscape ? paperHeightCm / paperWidthCm : 1);
  const heightEm = widthEm * (page.landscape ? paperWidthCm / paperHeightCm : paperHeightCm / paperWidthCm);
  const pad = (cm: number) =>
    `${Math.round((widthEm * cm / (page.landscape ? paperHeightCm : paperWidthCm)) * 100) / 100}em`;
  const fontScale = page.baseFontPt / 12;
  const pageStyle = [
    `width: ${Math.round(widthEm * 10) / 10}em`,
    `min-height: ${Math.round(heightEm * 10) / 10}em`,
    `padding: ${pad(page.marginTopCm)} ${pad(page.marginRightCm)} ${pad(page.marginBottomCm)} ${pad(page.marginLeftCm)}`,
    `font-size: ${Math.round(fontScale * 1000) / 1000}em`,
  ].join('; ');

  const segments = html
    .split('\u0001PAGEBREAK\u0002')
    .filter((segment) => stripTags(segment).length > 0 || segment.includes('<img'));
  if (segments.length === 0) segments.push('');

  let pageNumber = state.pageStart;
  const pages = segments.map((segment) => {
    const isTitlePage = segment.includes('latex-titlepage');
    const showNumber = state.pageStyle !== 'empty' && !isTitlePage;
    const numberHtml = showNumber
      ? `<div class="latex-page-number">${pageNumberText(pageNumber, state.pageNumbering)}</div>`
      : '';
    if (isTitlePage) pageNumber = state.pageStart;
    else pageNumber++;
    const columnClass = page.twoColumn && !isTitlePage ? ' latex-twocolumn' : '';
    return `<div class="latex-page${columnClass}" lang="pt-BR" style="${pageStyle}">${segment}${numberHtml}</div>`;
  });
  return `<div class="latex-document">${pages.join('\n')}</div>`;
}

/* --- Entrada principal ----------------------------------------------- */

/**
 * Converte o documento LaTeX completo (ou fragmento) em HTML de
 * páginas A4 estilo Overleaf. O resultado ainda deve passar pelo
 * DOMPurify (renderDocument faz isso).
 */
export function renderLatexDocument(
  content: string,
  formula: FormulaRenderer,
): string {
  // eslint-disable-next-line no-control-regex -- remove controles p/ tokens internos
  const clean = content.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const state = newState();

  const beginMatch = clean.match(/\\begin\{document\}/);
  let preamble = '';
  let body = clean;
  if (beginMatch && beginMatch.index !== undefined) {
    preamble = clean.slice(0, beginMatch.index);
    const afterBegin = clean.slice(beginMatch.index);
    const endIndex = afterBegin.lastIndexOf('\\end{document}');
    body =
      endIndex >= 0
        ? afterBegin.slice(0, endIndex + '\\end{document}'.length)
        : afterBegin;
  }

  if (preamble.trim()) {
    // O preâmbulo é "executado" num frame descartável: definecolor,
    // newcommand, title/author/date e geometry registram no estado;
    // o resto (usepackage, hypersetup...) é ignorado sem vazar.
    const preambleParser = new Parser(preamble, formula, state);
    preambleParser.parseFlow({}, newFrame(true));
  }

  const parser = new Parser(body, formula, state);
  const frame = newFrame(false);
  parser.parseFlow({}, frame);
  let html = parser.finishFrame(frame);

  if (state.footnotes.length > 0) {
    const notes = state.footnotes
      .map(
        (note, index) =>
          `<li id="latex-footnote-${index + 1}">${note}</li>`,
      )
      .join('\n');
    html += `\n<div class="latex-footnotes"><ol>${notes}</ol></div>`;
  }

  // Sumário / listas de figuras e tabelas (gerados do documento todo).
  const tocHtml =
    state.toc.length > 0
      ? `<nav class="latex-toc"><h2 class="latex-toc-title">Sumário</h2><ul>${state.toc
          .map(
            (entry) =>
              `<li class="latex-toc-level-${entry.level}"><a href="#${entry.id}">${entry.number ? `${escapeLatexHtml(entry.number)}&nbsp;&nbsp;` : ''}${entry.titleHtml}</a></li>`,
          )
          .join('\n')}</ul></nav>`
      : '';
  const listHtml = (
    title: string,
    entries: { number: string; captionHtml: string }[],
    label: string,
  ) =>
    entries.length > 0
      ? `<nav class="latex-toc"><h2 class="latex-toc-title">${title}</h2><ul>${entries
          .map(
            (entry) =>
              `<li>${label} ${escapeLatexHtml(entry.number)}: ${entry.captionHtml}</li>`,
          )
          .join('\n')}</ul></nav>`
      : '';

  html = html
    .split('\u0001TOC\u0002').join(tocHtml)
    .split('\u0001LOF\u0002').join(listHtml('Lista de Figuras', state.figures, 'Figura'))
    .split('\u0001LOT\u0002').join(listHtml('Lista de Tabelas', state.tables, 'Tabela'))
    // eslint-disable-next-line no-control-regex -- token interno
    .replace(/\u0001EQREF:([^\u0002]*)\u0002/g, (_m, key: string) => {
      const value = state.labels.get(key.trim());
      return value ? `(${escapeLatexHtml(value)})` : '(??)';
    })
    // eslint-disable-next-line no-control-regex -- token interno
    .replace(/\u0001REF:([^\u0002]*)\u0002/g, (_m, key: string) => {
      const value = state.labels.get(key.trim());
      return value ? escapeLatexHtml(value) : '??';
    })
    // eslint-disable-next-line no-control-regex -- token interno
    .replace(/\u0001CITE:([^\u0002]*)\u0002/g, (_m, keys: string) => {
      const numbers = keys
        .split(',')
        .map((key) => state.bib.get(key.trim()) ?? key.trim())
        .filter(Boolean);
      return `[${numbers.map(escapeLatexHtml).join(', ')}]`;
    });

  return wrapInPages(html, state);
}
