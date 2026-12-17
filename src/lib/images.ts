import type { LanguageId } from './languages';

/**
 * Imagens embutidas (Fase 3): colar ou arrastar uma imagem para o
 * Markdown/HTML insere a imagem como data URI no próprio documento,
 * então preview, PDF e HTML exportado saem completos sem arquivo
 * externo. Há limite de tamanho para o documento não explodir
 * (data URI infla ~33% e vai junto no autosave).
 *
 * SVG fica de fora de propósito: é XML executável e a sanitização o
 * bloquearia de qualquer forma.
 */

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export const ACCEPTED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
] as const;

export function isEmbeddableImage(file: { type: string }): boolean {
  return (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type);
}

export function imageSizeError(file: { size: number }): string | null {
  if (file.size <= MAX_IMAGE_BYTES) return null;
  const mb = (file.size / (1024 * 1024)).toFixed(1).replace('.', ',');
  return `A imagem tem ${mb} MB e o limite para embutir é 2 MB. Reduza a imagem ou referencie o arquivo externo.`;
}

/** Texto a inserir no editor para uma imagem já convertida em data URI. */
export function imageSnippet(
  language: LanguageId,
  fileName: string,
  dataUri: string,
): string | null {
  const alt = fileName.replace(/\.[^.]+$/, '').replace(/[[\\]()]/g, ' ').trim() || 'imagem';
  if (language === 'markdown') return `![${alt}](${dataUri})`;
  if (language === 'html') {
    return `<img src="${dataUri}" alt="${alt.replace(/"/g, '&quot;')}" />`;
  }
  return null;
}

export function readFileAsDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
