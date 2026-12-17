import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { DocumentTab } from '../lib/tabs';
import { languageAccent } from '../lib/languageColors';
import { languageById } from '../lib/languages';

interface TabBarProps {
  tabs: DocumentTab[];
  activeTabId: string;
  onActivate: (tabId: string) => void;
  onClose: (tabId: string) => void;
  onNew: () => void;
  onMove: (tabId: string, targetIndex: number) => void;
}

/**
 * Abas de documentos (Fase 3): ponto colorido na cor da linguagem,
 * ● para alterações não salvas, fechar no × ou com clique do meio,
 * arrastar para reordenar.
 */
export function TabBar({
  tabs,
  activeTabId,
  onActivate,
  onClose,
  onNew,
  onMove,
}: TabBarProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);

  return (
    <div
      className="flex items-end gap-1 overflow-x-auto px-2 pt-1.5 bg-gray-100 dark:bg-[#121218] border-b border-gray-200 dark:border-[#2a2a36] print:hidden"
      role="tablist"
      aria-label="Documentos abertos"
    >
      {tabs.map((tab, index) => {
        const active = tab.id === activeTabId;
        const accent = languageAccent(tab.language);
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={active}
            draggable
            onDragStart={(event) => {
              setDraggingId(tab.id);
              event.dataTransfer.effectAllowed = 'move';
            }}
            onDragEnd={() => setDraggingId(null)}
            onDragOver={(event) => {
              if (draggingId && draggingId !== tab.id) {
                event.preventDefault();
                onMove(draggingId, index);
              }
            }}
            onMouseDown={(event) => {
              // Clique do meio fecha a aba.
              if (event.button === 1) {
                event.preventDefault();
                onClose(tab.id);
              }
            }}
            className={`group flex max-w-56 shrink-0 items-center gap-1.5 rounded-t-lg border border-b-0 px-3 py-1.5 text-xs transition-colors ${
              active
                ? 'bg-white dark:bg-[#1a1a22] text-gray-800 dark:text-[#e8e8f0] border-gray-200 dark:border-[#2a2a36]'
                : 'bg-transparent text-gray-500 dark:text-[#8a8a9e] border-transparent hover:bg-white/60 dark:hover:bg-[#1a1a22]/60'
            } ${draggingId === tab.id ? 'opacity-50' : ''}`}
            style={active ? { boxShadow: `inset 0 2px 0 ${accent}` } : undefined}
            title={`${tab.fileName} — ${languageById(tab.language).label}`}
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: accent }}
              aria-hidden
            />
            <button
              type="button"
              onClick={() => onActivate(tab.id)}
              className="min-w-0 truncate text-left"
            >
              {tab.isDirty ? '● ' : ''}
              {tab.fileName}
            </button>
            <button
              type="button"
              aria-label={`Fechar ${tab.fileName}`}
              onClick={() => onClose(tab.id)}
              className="shrink-0 rounded p-0.5 text-gray-400 opacity-0 transition-opacity hover:bg-gray-200 hover:text-gray-700 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        aria-label="Novo documento"
        title="Novo documento"
        onClick={onNew}
        className="mb-1 shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-white hover:text-cyan-600 dark:hover:bg-[#1a1a22] dark:hover:text-cyan-300"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
