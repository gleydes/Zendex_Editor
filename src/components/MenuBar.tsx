import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

export interface MenuItemDef {
  label?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  separator?: boolean;
  onSelect?: () => void;
}

export interface MenuDef {
  label: string;
  items: MenuItemDef[];
}

interface MenuBarProps {
  menus: MenuDef[];
}

/** Barra de menus clássica (Arquivo, Editar, Exibir, Ajuda). */
export function MenuBar({ menus }: MenuBarProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openIndex === null) return;
    const onPointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenIndex(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenIndex(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openIndex]);

  return (
    <div
      ref={barRef}
      className="relative flex items-center gap-0.5 px-3 py-1 bg-white dark:bg-[#1a1a22] border-b border-gray-100 dark:border-[#2a2a36] select-none print:hidden"
      role="menubar"
      aria-label="Menu principal"
    >
      {menus.map((menu, index) => {
        const open = openIndex === index;
        return (
          <div key={menu.label} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={() => setOpenIndex(open ? null : index)}
              onMouseEnter={() => {
                if (openIndex !== null && !open) setOpenIndex(index);
              }}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                open
                  ? 'bg-cyan-100 text-cyan-900 dark:bg-purple-900/40 dark:text-cyan-100'
                  : 'text-gray-700 dark:text-[#e8e8f0] hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              {menu.label}
            </button>
            {open && (
              <div
                role="menu"
                aria-label={menu.label}
                className="absolute left-0 top-full z-50 mt-1 max-h-[70vh] min-w-64 overflow-y-auto rounded-lg border border-gray-200 dark:border-[#343444] bg-white dark:bg-[#1a1a22] py-1 shadow-xl"
              >
                {menu.items.map((item, itemIndex) =>
                  item.separator ? (
                    <div
                      key={`sep-${itemIndex}`}
                      role="separator"
                      className="my-1 border-t border-gray-100 dark:border-[#2a2a36]"
                    />
                  ) : (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={() => {
                        setOpenIndex(null);
                        item.onSelect?.();
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-gray-700 dark:text-[#e8e8f0] hover:bg-cyan-50 dark:hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="flex w-4 shrink-0 justify-center">
                        {item.checked && <Check size={14} aria-hidden />}
                      </span>
                      <span className="flex-1">{item.label}</span>
                      {item.shortcut && (
                        <span className="pl-6 text-xs text-gray-400 dark:text-[#8a8a9e]">
                          {item.shortcut}
                        </span>
                      )}
                    </button>
                  ),
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
