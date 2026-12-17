import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('App (smoke test)', () => {
  it('renderiza menu clássico, editor e preview', async () => {
    render(<App />);
    expect(screen.getByText('Arquivo')).toBeInTheDocument();
    expect(screen.getByText('Editar')).toBeInTheDocument();
    // Editor CodeMirror montado (contenteditable com aria-label) e
    // seletor de linguagem na barra de status.
    expect(await screen.findByLabelText('Editor Markdown')).toBeInTheDocument();
    expect(screen.getByLabelText('Linguagem do editor')).toBeInTheDocument();
    expect(screen.getAllByText('Código')[0]).toBeInTheDocument();
  });
});
