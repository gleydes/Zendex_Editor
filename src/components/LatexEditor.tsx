interface LatexEditorProps {
  content: string;
  onChange: (value: string) => void;
}

export function LatexEditor({ content, onChange }: LatexEditorProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-50 border-b border-gray-100">
        <span className="text-sm font-medium text-gray-600 flex items-center gap-2">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
          Editor LaTeX
        </span>
        <span className="text-xs text-gray-400">.tex</span>
      </div>
      <textarea
        id="latex-editor"
        value={content}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 w-full p-6 resize-none outline-none font-mono text-sm leading-relaxed text-gray-800 bg-white placeholder-gray-300"
        placeholder="\documentclass{article}
\begin{document}
  Comece a escrever seu LaTeX aqui...
\end{document}"
        spellCheck={false}
      />
    </div>
  );
}
