import { useEffect, useState } from 'react';

interface HtmlPreviewProps {
  content: string;
}

/**
 * Preview de HTML em iframe isolado.
 *
 * `sandbox=""` (sem allow-scripts, sem allow-same-origin) faz o
 * documento renderizar como página estática: nenhum script do arquivo
 * aberto executa, nada acessa o ZendeX e links não navegam a janela
 * principal. É seguro abrir HTML de terceiro só para visualizar.
 */
export function HtmlPreview({ content }: HtmlPreviewProps) {
  // Recarregar o iframe a cada tecla pisca; 300 ms de respiro.
  const [debounced, setDebounced] = useState(content);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(content), 300);
    return () => window.clearTimeout(timer);
  }, [content]);

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-50 dark:bg-[#1a1a22] border-b border-gray-100 dark:border-[#2a2a36]">
        <span className="text-sm font-medium text-gray-600 dark:text-[#c9c9d6] flex items-center gap-2">
          <span className="w-2 h-2 bg-orange-400 rounded-full"></span>
          Preview HTML
        </span>
        <span className="text-xs text-gray-400 dark:text-[#8a8a9e]">
          isolado, sem scripts
        </span>
      </div>
      <iframe
        title="Preview do documento HTML"
        sandbox=""
        srcDoc={debounced}
        className="flex-1 min-h-0 w-full border-0 bg-white"
      />
    </div>
  );
}
