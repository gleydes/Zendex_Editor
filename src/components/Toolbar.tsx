import {
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Code,
  Link,
  Image,
  Minus,
  Table,
  CheckSquare,
} from 'lucide-react';

interface ToolbarProps {
  insertText: (before: string, after?: string) => void;
  insertLine: (prefix: string) => void;
}

interface ToolbarButtonProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}

function ToolbarButton({ icon, label, onClick }: ToolbarButtonProps) {
  return (
    <button
      onClick={onClick}
      title={label}
      className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950 transition-all duration-200 active:scale-95"
    >
      {icon}
    </button>
  );
}

function ToolbarDivider() {
  return <div className="w-px h-6 bg-gray-200 dark:bg-gray-700 mx-1" />;
}

export function Toolbar({ insertText, insertLine }: ToolbarProps) {
  return (
    <div className="flex items-center gap-0.5 px-4 py-2 bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 overflow-x-auto">
      <ToolbarButton
        icon={<Bold size={18} />}
        label="Negrito (Ctrl+B)"
        onClick={() => insertText('**', '**')}
      />
      <ToolbarButton
        icon={<Italic size={18} />}
        label="Itálico (Ctrl+I)"
        onClick={() => insertText('*', '*')}
      />
      <ToolbarButton
        icon={<Strikethrough size={18} />}
        label="Tachado"
        onClick={() => insertText('~~', '~~')}
      />

      <ToolbarDivider />

      <ToolbarButton
        icon={<Heading1 size={18} />}
        label="Título 1"
        onClick={() => insertLine('# ')}
      />
      <ToolbarButton
        icon={<Heading2 size={18} />}
        label="Título 2"
        onClick={() => insertLine('## ')}
      />
      <ToolbarButton
        icon={<Heading3 size={18} />}
        label="Título 3"
        onClick={() => insertLine('### ')}
      />

      <ToolbarDivider />

      <ToolbarButton
        icon={<List size={18} />}
        label="Lista não-ordenada"
        onClick={() => insertLine('- ')}
      />
      <ToolbarButton
        icon={<ListOrdered size={18} />}
        label="Lista ordenada"
        onClick={() => insertLine('1. ')}
      />
      <ToolbarButton
        icon={<CheckSquare size={18} />}
        label="Lista de tarefas"
        onClick={() => insertLine('- [ ] ')}
      />

      <ToolbarDivider />

      <ToolbarButton
        icon={<Quote size={18} />}
        label="Citação"
        onClick={() => insertLine('> ')}
      />
      <ToolbarButton
        icon={<Code size={18} />}
        label="Código inline"
        onClick={() => insertText('`', '`')}
      />
      <ToolbarButton
        icon={<Minus size={18} />}
        label="Linha horizontal"
        onClick={() => insertLine('\n---\n')}
      />

      <ToolbarDivider />

      <ToolbarButton
        icon={<Link size={18} />}
        label="Link"
        onClick={() => insertText('[', '](url)')}
      />
      <ToolbarButton
        icon={<Image size={18} />}
        label="Imagem"
        onClick={() => insertText('![alt](', ')')}
      />
      <ToolbarButton
        icon={<Table size={18} />}
        label="Tabela"
        onClick={() => insertText('\n| Coluna 1 | Coluna 2 | Coluna 3 |\n|----------|----------|----------|\n| Item 1   | Item 2   | Item 3   |\n')}
      />
    </div>
  );
}
