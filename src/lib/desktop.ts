/**
 * Camada desktop (Tauri 2).
 *
 * No navegador/PWA nada aqui é executado: `isTauri()` é falso e o App usa
 * os fluxos web de sempre (File System Access API / download). Na casca
 * Tauri, abrir/salvar usam os diálogos nativos e o sistema de arquivos do
 * sistema operacional.
 *
 * Segurança: os caminhos lidos/escritos vêm sempre de uma ação do usuário
 * (diálogo nativo, associação de arquivo, arrastar-e-soltar). O plugin de
 * diálogo adiciona o caminho escolhido ao escopo do plugin fs só durante a
 * sessão; para associação/arrastar, quem libera o caminho no escopo é o
 * lado Rust, depois de validar a extensão (ver src-tauri/src/lib.rs).
 * Não há escopo amplo de leitura/escrita liberado nas capabilities.
 *
 * Os pacotes @tauri-apps/* entram por import dinâmico: fora do Tauri eles
 * nem são baixados/executados.
 */

import {
  LANGUAGES,
  SUPPORTED_EXTENSIONS,
  languageById,
  languageForFileName,
  type LanguageId,
} from './languages';

export type DesktopMode = LanguageId;

export interface NativeDocument {
  /** Caminho absoluto no sistema de arquivos. */
  path: string;
  /** Nome do arquivo (sem diretórios), para exibir no cabeçalho. */
  name: string;
  content: string;
}

/** Evento emitido pelo Rust quando um arquivo deve ser aberto no editor. */
export const OPEN_FILE_EVENT = 'zendex://open-file';

/** Verdadeiro quando rodando dentro da casca Tauri (desktop). */
export function isTauri(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in window
  );
}

/** Extensão (minúscula, sem ponto) de um nome/caminho, ou '' se não houver. */
export function fileExtension(nameOrPath: string): string {
  const base = baseName(nameOrPath);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

/** O ZendeX abre este arquivo? (documentos e linguagens da Fase 2) */
export function isSupportedFileName(nameOrPath: string): boolean {
  return SUPPORTED_EXTENSIONS.includes(fileExtension(nameOrPath));
}

/** Linguagem do editor para um arquivo, pela extensão. */
export function modeForFileName(nameOrPath: string): DesktopMode {
  return languageForFileName(nameOrPath).id;
}

/** Nome do arquivo a partir de um caminho Windows ou POSIX. */
export function baseName(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : path;
}

const OPEN_FILTERS = [
  {
    name: 'Documentos e código',
    extensions: [...SUPPORTED_EXTENSIONS],
  },
  ...LANGUAGES.map((language) => ({
    name: language.label,
    extensions: [...language.extensions],
  })),
];

function saveFilters(mode: DesktopMode) {
  const language = languageById(mode);
  return [
    { name: language.label, extensions: [...language.extensions] },
    { name: 'Todos os arquivos suportados', extensions: [...SUPPORTED_EXTENSIONS] },
  ];
}

/** Lê um documento do disco pelo caminho (associação, arrastar, etc.). */
export async function readNativeDocument(
  path: string,
): Promise<NativeDocument> {
  const { readTextFile } = await import('@tauri-apps/plugin-fs');
  const content = await readTextFile(path);
  return { path, name: baseName(path), content };
}

/**
 * Diálogo nativo de abrir. Retorna null se o usuário cancelar.
 * Lança erro se a leitura falhar (permissão, arquivo removido...).
 */
export async function openNativeDocument(): Promise<NativeDocument | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    multiple: false,
    directory: false,
    filters: OPEN_FILTERS,
  });
  if (typeof selected !== 'string') return null;
  return readNativeDocument(selected);
}

/** Escreve o conteúdo no caminho já conhecido (Salvar). */
export async function writeNativeDocument(
  path: string,
  content: string,
): Promise<void> {
  const { writeTextFile } = await import('@tauri-apps/plugin-fs');
  await writeTextFile(path, content);
}

/**
 * Diálogo nativo de salvar como. Retorna o caminho escolhido ou null se o
 * usuário cancelar. Lança erro se a escrita falhar.
 */
export async function saveNativeDocumentAs(
  suggestedName: string,
  mode: DesktopMode,
  content: string,
): Promise<{ path: string; name: string } | null> {
  const { save } = await import('@tauri-apps/plugin-dialog');
  const path = await save({
    defaultPath: suggestedName,
    filters: saveFilters(mode),
  });
  if (!path) return null;
  await writeNativeDocument(path, content);
  return { path, name: baseName(path) };
}

/**
 * Arquivo passado na abertura do app (duplo clique / linha de comando),
 * guardado pelo Rust até o front estar pronto. Null se não houver.
 */
export async function takePendingFile(): Promise<string | null> {
  const { invoke } = await import('@tauri-apps/api/core');
  const path = await invoke<string | null>('take_pending_file');
  return path ?? null;
}

/**
 * Escuta pedidos de abertura vindos do Rust: segunda instância (arquivo
 * aberto com o app já rodando) e arrastar-e-soltar na janela.
 * Retorna a função para cancelar a escuta.
 */
export async function onOpenFileRequest(
  handler: (path: string) => void,
): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<string>(OPEN_FILE_EVENT, (event) => {
    if (typeof event.payload === 'string' && event.payload) {
      handler(event.payload);
    }
  });
}

/** Título da janela nativa (documento + indicador de alterações). */
export async function setNativeWindowTitle(title: string): Promise<void> {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().setTitle(title);
}
