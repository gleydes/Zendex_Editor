import { useState } from 'react';
import {
  Sigma,
  Pi,
  Infinity,
  ChevronDown,
  Grid3x3,
  FunctionSquare,
  Braces,
  Superscript,
} from 'lucide-react';

interface LatexToolbarProps {
  insertText: (text: string) => void;
  wrapSelection: (before: string, after: string) => void;
}

interface SymbolCategory {
  name: string;
  icon: React.ReactNode;
  symbols: { label: string; latex: string }[];
}

const symbolCategories: SymbolCategory[] = [
  {
    name: 'Letras Gregas',
    icon: <Pi size={16} />,
    symbols: [
      { label: 'α', latex: '\\alpha ' },
      { label: 'β', latex: '\\beta ' },
      { label: 'γ', latex: '\\gamma ' },
      { label: 'δ', latex: '\\delta ' },
      { label: 'ε', latex: '\\epsilon ' },
      { label: 'θ', latex: '\\theta ' },
      { label: 'λ', latex: '\\lambda ' },
      { label: 'μ', latex: '\\mu ' },
      { label: 'π', latex: '\\pi ' },
      { label: 'σ', latex: '\\sigma ' },
      { label: 'φ', latex: '\\phi ' },
      { label: 'ω', latex: '\\omega ' },
      { label: 'Δ', latex: '\\Delta ' },
      { label: 'Σ', latex: '\\Sigma ' },
      { label: 'Π', latex: '\\Pi ' },
      { label: 'Ω', latex: '\\Omega ' },
    ],
  },
  {
    name: 'Operadores',
    icon: <FunctionSquare size={16} />,
    symbols: [
      { label: '±', latex: '\\pm ' },
      { label: '×', latex: '\\times ' },
      { label: '÷', latex: '\\div ' },
      { label: '≠', latex: '\\neq ' },
      { label: '≈', latex: '\\approx ' },
      { label: '≤', latex: '\\leq ' },
      { label: '≥', latex: '\\geq ' },
      { label: '≡', latex: '\\equiv ' },
      { label: '∝', latex: '\\propto ' },
      { label: '∞', latex: '\\infty ' },
      { label: '∂', latex: '\\partial ' },
      { label: '∇', latex: '\\nabla ' },
      { label: '∈', latex: '\\in ' },
      { label: '∉', latex: '\\notin ' },
      { label: '⊂', latex: '\\subset ' },
      { label: '∪', latex: '\\cup ' },
    ],
  },
  {
    name: 'Setas',
    icon: <Sigma size={16} />,
    symbols: [
      { label: '←', latex: '\\leftarrow ' },
      { label: '→', latex: '\\rightarrow ' },
      { label: '↔', latex: '\\leftrightarrow ' },
      { label: '⇐', latex: '\\Leftarrow ' },
      { label: '⇒', latex: '\\Rightarrow ' },
      { label: '⇔', latex: '\\Leftrightarrow ' },
      { label: '↑', latex: '\\uparrow ' },
      { label: '↓', latex: '\\downarrow ' },
      { label: '↦', latex: '\\mapsto ' },
      { label: '⟹', latex: '\\implies ' },
      { label: '⟸', latex: '\\impliedby ' },
    ],
  },
  {
    name: 'Estruturas',
    icon: <Braces size={16} />,
    symbols: [
      { label: 'Fração', latex: '\\frac{}{}' },
      { label: 'Raiz', latex: '\\sqrt{}' },
      { label: 'Raiz n', latex: '\\sqrt[]{}' },
      { label: 'Somatório', latex: '\\sum_{}^{}' },
      { label: 'Produtório', latex: '\\prod_{}^{}' },
      { label: 'Integral', latex: '\\int_{}^{}' },
      { label: 'Limite', latex: '\\lim_{}' },
      { label: 'Log', latex: '\\log_{}' },
      { label: 'Ln', latex: '\\ln ' },
      { label: 'Sup', latex: '^{}' },
      { label: 'Sub', latex: '_{}' },
      { label: 'Sup+Sub', latex: '_{}^{}' },
    ],
  },
  {
    name: 'Ambientes',
    icon: <Grid3x3 size={16} />,
    symbols: [
      { label: 'Equação', latex: '\n\\begin{equation}\n  \n\\end{equation}\n' },
      { label: 'Alinhado', latex: '\n\\begin{align}\n  \n\\end{align}\n' },
      { label: 'Matriz', latex: '\n\\begin{pmatrix}\n  a & b \\\\\n  c & d\n\\end{pmatrix}\n' },
      { label: 'Casos', latex: '\n\\begin{cases}\n  x & \\text{se } x > 0 \\\\\n  -x & \\text{caso contrário}\n\\end{cases}\n' },
      { label: 'Inline $', latex: '$$' },
      { label: 'Bloco $$', latex: '$$\n\n$$' },
      { label: 'Seção', latex: '\n\\section{}' },
      { label: 'Subseção', latex: '\n\\subsection{}' },
    ],
  },
  {
    name: 'Fontes',
    icon: <Superscript size={16} />,
    symbols: [
      { label: 'Negrito', latex: '\\mathbf{}' },
      { label: 'Itálico', latex: '\\mathit{}' },
      { label: 'Roman', latex: '\\mathrm{}' },
      { label: 'Caligrafia', latex: '\\mathcal{}' },
      { label: 'Blackboard', latex: '\\mathbb{}' },
      { label: 'Fraktur', latex: '\\mathfrak{}' },
      { label: 'Texto', latex: '\\text{}' },
      { label: 'Hat', latex: '\\hat{}' },
      { label: 'Bar', latex: '\\bar{}' },
      { label: 'Vec', latex: '\\vec{}' },
      { label: 'Dot', latex: '\\dot{}' },
      { label: 'Tilde', latex: '\\tilde{}' },
    ],
  },
];

function CategoryPanel({
  category,
  onInsert,
  onWrap,
}: {
  category: SymbolCategory;
  onInsert: (text: string) => void;
  onWrap: (before: string, after: string) => void;
}) {
  const handleClick = (symbol: { label: string; latex: string }) => {
    // If the latex has paired braces like \frac{}{}, wrap the selection
    const bracePattern = /\\(\w+)\{([^}]*)\}/g;
    const matches = [...symbol.latex.matchAll(bracePattern)];
    
    if (matches.length > 0 && symbol.latex.includes('{}')) {
      // For simple single-brace commands, wrap selection
      const singleBrace = symbol.latex.match(/^(\\\w+)\{\}$/);
      if (singleBrace) {
        onWrap(singleBrace[1] + '{', '}');
        return;
      }
      // For complex patterns, just insert
      onInsert(symbol.latex);
    } else {
      onInsert(symbol.latex);
    }
  };

  return (
    <div className="grid grid-cols-8 gap-1 p-2">
      {category.symbols.map((symbol, idx) => (
        <button
          key={idx}
          onClick={() => handleClick(symbol)}
          title={`${symbol.label}\n${symbol.latex}`}
          className="flex items-center justify-center h-9 rounded-md text-sm font-mono text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-700 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 hover:text-indigo-700 dark:hover:text-indigo-300 transition-all active:scale-95 border border-transparent hover:border-indigo-200 dark:hover:border-indigo-700"
        >
          {symbol.label}
        </button>
      ))}
    </div>
  );
}

export function LatexToolbar({ insertText, wrapSelection }: LatexToolbarProps) {
  const [openCategory, setOpenCategory] = useState<string | null>('Letras Gregas');

  return (
    <div className="bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700">
      {/* Category tabs */}
      <div className="flex items-center gap-0.5 px-4 py-2 overflow-x-auto">
        {symbolCategories.map((category) => (
          <button
            key={category.name}
            onClick={() =>
              setOpenCategory(openCategory === category.name ? null : category.name)
            }
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
              openCategory === category.name
                ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            {category.icon}
            {category.name}
            <ChevronDown
              size={12}
              className={`transition-transform ${openCategory === category.name ? 'rotate-180' : ''}`}
            />
          </button>
        ))}

        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => wrapSelection('$', '$')}
            title="Fórmula inline"
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950 transition-all"
          >
            $ inline $
          </button>
          <button
            onClick={() => insertText('\n$$\n\n$$\n')}
            title="Fórmula em bloco"
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950 transition-all"
          >
            $$ bloco $$
          </button>
        </div>
      </div>

      {/* Symbol panel */}
      {openCategory && (
        <div className="border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30">
          {symbolCategories
            .filter((c) => c.name === openCategory)
            .map((category) => (
              <CategoryPanel
                key={category.name}
                category={category}
                onInsert={insertText}
                onWrap={wrapSelection}
              />
            ))}
        </div>
      )}
    </div>
  );
}
