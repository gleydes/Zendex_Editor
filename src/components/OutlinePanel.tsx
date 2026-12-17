import { ListTree, X } from 'lucide-react';
import type { OutlineItem } from '../lib/outline';

interface OutlinePanelProps {
  items: OutlineItem[];
  onSelect: (item: OutlineItem) => void;
  onClose: () => void;
}

/** Sumário do documento (Fase 3): títulos clicáveis, recolhível. */
export function OutlinePanel({ items, onSelect, onClose }: OutlinePanelProps) {
  return (
    <aside
      className="flex w-60 shrink-0 flex-col border-r border-gray-200 dark:border-[#2a2a36] bg-gray-50 dark:bg-[#15151d] print:hidden"
      aria-label="Sumário do documento"
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 dark:border-[#2a2a36]">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-[#8a8a9e]">
          <ListTree size={13} /> Sumário
        </span>
        <button
          type="button"
          aria-label="Fechar sumário"
          onClick={onClose}
          className="rounded p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700 dark:hover:bg-gray-700"
        >
          <X size={13} />
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto p-2">
        {items.length === 0 ? (
          <p className="px-2 py-3 text-xs text-gray-400 dark:text-[#8a8a9e]">
            Nenhum título no documento. Use # no Markdown ou \section no
            LaTeX para montar o sumário.
          </p>
        ) : (
          items.map((item, index) => (
            <button
              key={`${item.line}-${index}`}
              type="button"
              onClick={() => onSelect(item)}
              className="block w-full truncate rounded-md px-2 py-1 text-left text-[13px] text-gray-600 hover:bg-cyan-50 hover:text-cyan-700 dark:text-[#c9c9d6] dark:hover:bg-gray-700 dark:hover:text-cyan-200"
              style={{ paddingLeft: `${0.5 + (item.level - 1) * 0.85}rem` }}
              title={`${item.title} (linha ${item.line})`}
            >
              {item.title}
            </button>
          ))
        )}
      </nav>
    </aside>
  );
}
