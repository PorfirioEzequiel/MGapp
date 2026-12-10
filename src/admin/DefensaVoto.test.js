import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import DefensaVoto from './DefensaVoto';
import MenuAdmin from '../pages/MenuAdmin';

jest.mock('../hooks/useSectoresCasillas', () => () => ({
  ...require('../data/sectoresCasillas.json'), estado: 'actualizado', recargar: jest.fn(),
}));

const mount = () => render(<MemoryRouter initialEntries={['/admin/defensa-voto']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
  <Routes><Route path="/admin/defensa-voto" element={<DefensaVoto />} /><Route path="/" element={<p>Iniciar sesión</p>} /></Routes>
</MemoryRouter>);
beforeEach(() => sessionStorage.setItem('user', JSON.stringify({ puesto: 'administrador', status: 'ACTIVO', usuario: 'prueba' })));
afterEach(() => sessionStorage.clear());

test('muestra el histórico y los domicilios de la sección elegida', () => {
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'Casillas 2024' }));
  expect(screen.getByRole('heading', { name: 'Defensa del Voto 2027' })).toBeInTheDocument();
  expect(screen.getByText('Referencia histórica de 2024.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Sección 4188' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Sección 4193/ }));
  expect(screen.getByRole('heading', { name: 'Sección 4193' })).toBeInTheDocument();
  expect(screen.getByText('Casilla S1')).toBeInTheDocument();
});

test('los filtros y el selector móvil mantienen una sección válida, con un estado vacío claro', () => {
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'Casillas 2024' }));
  fireEvent.change(screen.getByLabelText('Tipo de casilla'), { target: { value: 'S' } });
  expect(screen.getByRole('status')).toHaveTextContent('2 casillas en 2 secciones coinciden con los filtros');
  fireEvent.change(screen.getByLabelText('Sección electoral'), { target: { value: '6318' } });
  expect(screen.getByRole('heading', { name: 'Sección 6318' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Distrito local de 2024'), { target: { value: '33' } });
  expect(screen.getByRole('heading', { name: 'Sección 4193' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Buscar sección, casilla o domicilio'), { target: { value: '999999' } });
  expect(screen.getByText('Sin coincidencias en el catálogo de 2024')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Exportar consulta (CSV)' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Ver todo el catálogo' }));
  expect(screen.getByRole('status')).toHaveTextContent('599 casillas en 197 secciones en el catálogo');
});

test('las fuentes distinguen la información histórica de las reglas y acreditación de 2027', () => {
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'Fuentes y requisitos' }));
  expect(screen.getByRole('heading', { name: 'Marco de representación 2027' })).toBeInTheDocument();
  expect(screen.getByText(/no constituye un nombramiento ni una acreditación del INE/)).toBeInTheDocument();
  const sources = screen.getByRole('region', { name: 'Fuentes oficiales' });
  expect(within(sources).getAllByRole('link')).toHaveLength(5);
  within(sources).getAllByRole('link').forEach(link => {
    expect(link.href.startsWith('https://')).toBe(true);
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

test('no abre el módulo con una sesión dañada o de otro rol', () => {
  sessionStorage.setItem('user', 'invalid');
  mount();
  expect(screen.getByText('Iniciar sesión')).toBeInTheDocument();
});

test('el menú conserva Control MGS y abre el nuevo visor', () => {
  render(<MemoryRouter initialEntries={['/menu/prueba']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes><Route path="/menu/:usuario" element={<MenuAdmin />} /><Route path="/admin/defensa-voto" element={<DefensaVoto />} /></Routes>
  </MemoryRouter>);
  expect(screen.getByRole('button', { name: 'CONTROL MGS' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'DEFENSA DEL VOTO 2027' }));
  expect(screen.getByRole('heading', { name: 'Defensa del Voto 2027' })).toBeInTheDocument();
});
