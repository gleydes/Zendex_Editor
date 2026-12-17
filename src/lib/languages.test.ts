import { describe, expect, it } from 'vitest';
import {
  LANGUAGES,
  SUPPORTED_EXTENSIONS,
  ensureFileExtension,
  isDocumentLanguage,
  isSupportedFileName,
  languageForFileName,
} from './languages';

describe('linguagens: detecção por extensão', () => {
  it.each([
    ['aula.md', 'markdown'],
    ['notas.markdown', 'markdown'],
    ['artigo.tex', 'latex'],
    ['pagina.HTML', 'html'],
    ['estilo.css', 'css'],
    ['app.js', 'javascript'],
    ['app.tsx', 'typescript'],
    ['script.py', 'python'],
    ['main.c', 'c'],
    ['main.cpp', 'cpp'],
    ['Programa.cs', 'csharp'],
    ['Main.java', 'java'],
    ['main.rs', 'rust'],
    ['dados.json', 'json'],
    ['config.xml', 'xml'],
    ['consulta.sql', 'sql'],
    ['index.php', 'php'],
    ['main.go', 'go'],
    ['rascunho.txt', 'text'],
    ['C:\\Users\\prof\\aula.py', 'python'],
    ['/home/prof/Programa.CS', 'csharp'],
  ])('%s → %s', (fileName, expected) => {
    expect(languageForFileName(fileName).id).toBe(expected);
  });

  it('extensão desconhecida ou ausente abre como texto', () => {
    expect(languageForFileName('foto.png').id).toBe('text');
    expect(languageForFileName('LEIAME').id).toBe('text');
    expect(isSupportedFileName('foto.png')).toBe(false);
    expect(isSupportedFileName('aula.py')).toBe(true);
  });

  it('registro sem extensão duplicada e com loaders', () => {
    expect(new Set(SUPPORTED_EXTENSIONS).size).toBe(
      SUPPORTED_EXTENSIONS.length,
    );
    for (const language of LANGUAGES) {
      expect(language.extensions.length).toBeGreaterThan(0);
      expect(typeof language.load).toBe('function');
    }
  });

  it('só Markdown e LaTeX são documentos com PDF', () => {
    expect(isDocumentLanguage('markdown')).toBe(true);
    expect(isDocumentLanguage('latex')).toBe(true);
    expect(isDocumentLanguage('html')).toBe(false);
    expect(isDocumentLanguage('python')).toBe(false);
  });

  it('ensureFileExtension preserva nome válido e completa o resto', () => {
    expect(ensureFileExtension('aula.py', 'python')).toBe('aula.py');
    expect(ensureFileExtension('aula', 'python')).toBe('aula.py');
    expect(ensureFileExtension('', 'csharp')).toBe('sem-titulo.cs');
    expect(ensureFileExtension('  ', 'markdown')).toBe('sem-titulo.md');
  });
});
