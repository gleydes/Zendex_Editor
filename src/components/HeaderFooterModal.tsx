import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  applyPreset,
  sectionHasContent,
  substituteVariables,
  HEADER_FOOTER_VARIABLES,
  type HeaderFooterConfig,
  type HeaderFooterPosition,
  type HeaderFooterPreset,
  type HeaderFooterSection,
  type HeaderFooterVariables,
} from '../lib/headerFooter';

interface HeaderFooterModalProps {
  config: HeaderFooterConfig;
  variables: HeaderFooterVariables;
  onChange: (config: HeaderFooterConfig) => void;
  onClose: () => void;
  onGeneratePdf: () => void;
}

type SectionKey = 'header' | 'footer';

const POSITIONS: Array<{ key: HeaderFooterPosition; label: string }> = [
  { key: 'left', label: 'Esquerda' },
  { key: 'center', label: 'Centro' },
  { key: 'right', label: 'Direita' },
];

const inputClass =
  'w-full rounded-lg border border-gray-200 dark:border-[#2a2a36] bg-white dark:bg-[#121218] px-2.5 py-1.5 text-sm text-gray-800 dark:text-[#e8e8f0] outline-none focus:border-cyan-500 disabled:opacity-40';

function SectionEditor({
  title,
  section,
  onUpdate,
  onFocusField,
  registerInput,
}: {
  title: string;
  section: HeaderFooterSection;
  onUpdate: (section: HeaderFooterSection) => void;
  onFocusField: (id: string) => void;
  registerInput: (id: string, el: HTMLInputElement | null) => void;
}) {
  const idPrefix = title === 'Cabeçalho' ? 'header' : 'footer';
  return (
    <fieldset className="rounded-xl border border-gray-200 dark:border-[#2a2a36] p-3">
      <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm font-semibold text-gray-800 dark:text-[#e8e8f0]">
        <input
          type="checkbox"
          checked={section.enabled}
          onChange={(e) => onUpdate({ ...section, enabled: e.target.checked })}
          className="h-4 w-4 accent-cyan-600"
        />
        {title}
      </label>
      <div className="grid grid-cols-3 gap-2">
        {POSITIONS.map(({ key, label }) => (
          <label key={key} className="block">
            <span className="mb-1 block text-[11px] font-medium text-gray-400 dark:text-[#8a8a9e]">
              {label}
            </span>
            <input
              ref={(el) => registerInput(`${idPrefix}-${key}`, el)}
              type="text"
              value={section[key]}
              disabled={!section.enabled}
              onFocus={() => onFocusField(`${idPrefix}-${key}`)}
              onChange={(e) => onUpdate({ ...section, [key]: e.target.value })}
              placeholder={key === 'left' ? 'Texto…' : ''}
              className={inputClass}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Miniatura de página A4 mostrando cabeçalho/rodapé como sairão no PDF. */
function PagePreview({
  config,
  variables,
}: {
  config: HeaderFooterConfig;
  variables: HeaderFooterVariables;
}) {
  const fontSize = config.fontSize === 'medium' ? '9px' : '7.5px';
  const renderRow = (section: HeaderFooterSection) => (
    <div
      className="grid grid-cols-3 gap-1 text-[#787774]"
      style={{ fontSize, lineHeight: 1.3 }}
    >
      <span className="break-words text-left">
        {substituteVariables(section.left, variables)}
      </span>
      <span className="break-words text-center">
        {substituteVariables(section.center, variables)}
      </span>
      <span className="break-words text-right">
        {substituteVariables(section.right, variables)}
      </span>
    </div>
  );

  return (
    <div>
      <p className="mb-1.5 text-[11px] font-medium text-gray-400 dark:text-[#8a8a9e]">
        Pré-visualização
      </p>
      <div
        className="mx-auto flex aspect-[210/297] w-full max-w-[230px] flex-col rounded-sm bg-white p-[9%] shadow-md ring-1 ring-black/10"
        aria-hidden="true"
      >
        {sectionHasContent(config.header) && (
          <div
            className={
              config.showSeparators ? 'border-b border-[#e3e2de] pb-1' : ''
            }
          >
            {renderRow(config.header)}
          </div>
        )}
        <div className="mt-[8%] space-y-[6%]">
          <div className="h-[9px] w-3/5 rounded-sm bg-[#37352f]/80" />
          {[100, 96, 100, 88, 100, 94, 70].map((w, i) => (
            <div
              key={i}
              className="h-[5px] rounded-sm bg-[#37352f]/25"
              style={{ width: `${w}%` }}
            />
          ))}
          <div className="h-[7px] w-2/5 rounded-sm bg-[#37352f]/60" />
          {[100, 92, 100, 60].map((w, i) => (
            <div
              key={i}
              className="h-[5px] rounded-sm bg-[#37352f]/25"
              style={{ width: `${w}%` }}
            />
          ))}
        </div>
        <div className="mt-auto">
          {sectionHasContent(config.footer) && (
            <div
              className={
                config.showSeparators ? 'border-t border-[#e3e2de] pt-1' : ''
              }
            >
              {renderRow(config.footer)}
            </div>
          )}
          {config.showPageNumbers && (
            <div
              className="mt-1 text-[#787774]"
              style={{
                fontSize,
                textAlign: config.pageNumberPosition,
              }}
            >
              Página 1 de 3
            </div>
          )}
        </div>
      </div>
      {!sectionHasContent(config.header) &&
        !sectionHasContent(config.footer) &&
        !config.showPageNumbers && (
          <p className="mt-2 text-center text-[11px] text-gray-400 dark:text-[#8a8a9e]">
            Sem cabeçalho nem rodapé: o PDF sai só com o documento.
          </p>
        )}
    </div>
  );
}

export function HeaderFooterModal({
  config,
  variables,
  onChange,
  onClose,
  onGeneratePdf,
}: HeaderFooterModalProps) {
  const inputsRef = useRef<Map<string, HTMLInputElement>>(new Map());
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const registerInput = (id: string, el: HTMLInputElement | null) => {
    if (el) inputsRef.current.set(id, el);
    else inputsRef.current.delete(id);
  };

  const updateSection = (key: SectionKey, section: HeaderFooterSection) =>
    onChange({ ...config, [key]: section });

  /** Insere a variável no campo focado, na posição do cursor. */
  const insertVariable = (token: string) => {
    const id = focusedField ?? 'header-left';
    const [sectionKey, position] = id.split('-') as [
      SectionKey,
      HeaderFooterPosition,
    ];
    const section = config[sectionKey];
    const input = inputsRef.current.get(id);
    const start = input?.selectionStart ?? section[position].length;
    const end = input?.selectionEnd ?? section[position].length;
    const next =
      section[position].substring(0, start) +
      token +
      section[position].substring(end);
    onChange({
      ...config,
      [sectionKey]: { ...section, enabled: true, [position]: next },
    });
    requestAnimationFrame(() => {
      const el = inputsRef.current.get(id);
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const presets: Array<{ key: HeaderFooterPreset; label: string }> = [
    { key: 'academico', label: 'Acadêmico' },
    { key: 'simples', label: 'Simples' },
    { key: 'limpar', label: 'Limpar' },
  ];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Cabeçalho e rodapé do PDF"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white dark:bg-[#1a1a22] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-start justify-between">
          <h2 className="text-lg font-bold text-gray-800 dark:text-[#e8e8f0]">
            Cabeçalho e rodapé
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <X size={18} />
          </button>
        </div>
        <p className="mb-4 text-sm text-gray-500 dark:text-[#8a8a9e]">
          Personalize o que aparece em todas as páginas do PDF gerado. A
          configuração fica salva neste navegador.
        </p>

        <div className="grid gap-5 md:grid-cols-[1fr_240px]">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-gray-400 dark:text-[#8a8a9e]">
                Modelos:
              </span>
              {presets.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChange(applyPreset(key))}
                  className="rounded-lg bg-gray-100 dark:bg-[#23232e] px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-[#c9c9d6] transition-all hover:bg-cyan-50 hover:text-cyan-700 dark:hover:bg-[#2e2e3c] dark:hover:text-cyan-300"
                >
                  {label}
                </button>
              ))}
            </div>

            <SectionEditor
              title="Cabeçalho"
              section={config.header}
              onUpdate={(s) => updateSection('header', s)}
              onFocusField={setFocusedField}
              registerInput={registerInput}
            />
            <SectionEditor
              title="Rodapé"
              section={config.footer}
              onUpdate={(s) => updateSection('footer', s)}
              onFocusField={setFocusedField}
              registerInput={registerInput}
            />

            <div>
              <p className="mb-1.5 text-xs font-medium text-gray-400 dark:text-[#8a8a9e]">
                Variáveis — clique para inserir no campo selecionado:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {HEADER_FOOTER_VARIABLES.map(({ token, description }) => (
                  <button
                    key={token}
                    type="button"
                    title={description}
                    onClick={() => insertVariable(token)}
                    className="rounded-md bg-cyan-50 dark:bg-[#23232e] px-2 py-1 font-mono text-xs text-cyan-700 dark:text-cyan-300 transition-all hover:bg-cyan-100 dark:hover:bg-[#2e2e3c]"
                  >
                    {token}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-gray-200 dark:border-[#2a2a36] p-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-[#c9c9d6]">
                <input
                  type="checkbox"
                  checked={config.showPageNumbers}
                  onChange={(e) =>
                    onChange({ ...config, showPageNumbers: e.target.checked })
                  }
                  className="h-4 w-4 accent-cyan-600"
                />
                Numeração de página (“Página X de Y”)
              </label>
              {config.showPageNumbers && (
                <div className="flex items-center gap-2 pl-6">
                  <span className="text-xs text-gray-400 dark:text-[#8a8a9e]">
                    Posição:
                  </span>
                  {POSITIONS.map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        onChange({ ...config, pageNumberPosition: key })
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                        config.pageNumberPosition === key
                          ? 'bg-gradient-to-br from-[#00c8e0] to-[#a855f7] font-semibold text-[#0a0a0f]'
                          : 'bg-gray-100 dark:bg-[#23232e] text-gray-600 dark:text-[#c9c9d6]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-[#c9c9d6]">
                <input
                  type="checkbox"
                  checked={config.showSeparators}
                  onChange={(e) =>
                    onChange({ ...config, showSeparators: e.target.checked })
                  }
                  className="h-4 w-4 accent-cyan-600"
                />
                Linha separadora
              </label>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-700 dark:text-[#c9c9d6]">
                  Tamanho da fonte:
                </span>
                {(
                  [
                    { key: 'small', label: 'Pequeno' },
                    { key: 'medium', label: 'Médio' },
                  ] as const
                ).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onChange({ ...config, fontSize: key })}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                      config.fontSize === key
                        ? 'bg-gradient-to-br from-[#00c8e0] to-[#a855f7] font-semibold text-[#0a0a0f]'
                        : 'bg-gray-100 dark:bg-[#23232e] text-gray-600 dark:text-[#c9c9d6]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <PagePreview config={config} variables={variables} />
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 dark:text-[#c9c9d6] transition-all hover:bg-gray-100 dark:hover:bg-[#23232e]"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={onGeneratePdf}
            className="rounded-lg bg-gradient-to-br from-[#00c8e0] to-[#a855f7] px-4 py-2 text-sm font-semibold text-[#0a0a0f] shadow-sm transition-all hover:opacity-90"
          >
            Gerar PDF
          </button>
        </div>
      </div>
    </div>
  );
}
