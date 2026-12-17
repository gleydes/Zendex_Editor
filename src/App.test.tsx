import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('App (smoke test)', () => {
  it('renderiza menu clássico, editor e preview', () => {
    render(<App />);
    expect(screen.getByText('Arquivo')).toBeInTheDocument();
    expect(screen.getByText('Editar')).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText('Comece a escrever seu markdown aqui...'),
    ).toBeInTheDocument();
  });
});
