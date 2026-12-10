import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import CaminataPointReference from './CaminataPointReference';
import { CAMINATA_PLANS } from '../utils/caminataRegeneracion';
import { getCaminataMapLinks } from '../utils/caminataMapLinks';

const plan = CAMINATA_PLANS.walking;
const point = plan.points[1];
const props = { point, incomingLeg: plan.legs[0], outgoingLeg: plan.legs[1], previousPoint: plan.points[0], nextPoint: plan.points[2] };
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const setClipboard = value => Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
afterEach(() => {
  if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
  else delete navigator.clipboard;
});

test('presenta referencias y un croquis de los tramos reales, con enlaces exactos separados de la búsqueda de fotos', () => {
  render(<CaminataPointReference {...props} />);
  expect(screen.getByText(point.reference)).toBeInTheDocument();
  expect(screen.getByText(point.quality)).toBeInTheDocument();
  expect(screen.getByRole('img', { name: `Croquis del tramo en ${point.name}` })).toBeInTheDocument();
  expect(screen.getByText('Croquis del tramo · no es una fotografía')).toBeInTheDocument();
  const paths = screen.getAllByTestId('caminata-reference-trace');
  expect(paths).toHaveLength(2);
  paths.forEach((path, index) => {
    const coordinates = path.getAttribute('points').split(' ').map(pair => pair.split(',').map(Number));
    expect(coordinates).toHaveLength(plan.legs[index].coords.length);
    expect(coordinates.every(pair => pair.every(Number.isFinite))).toBe(true);
  });
  expect(screen.getByRole('link', { name: 'Abrir en Google Maps' })).toHaveAttribute('href', getCaminataMapLinks(point).location);
  fireEvent.click(screen.getByText('Ver entorno y fotos de referencia'));
  expect(screen.getByRole('link', { name: 'Buscar lugar y fotos' })).toHaveAttribute('href', getCaminataMapLinks(point).placeSearch);
  expect(screen.getByText(/Búsqueda por nombre y referencia, distinta al pin exacto/)).toBeInTheDocument();
});

test('actualiza el enlace del borrador al moverlo, oculta la geometría anterior y revierte al cancelar', () => {
  const { rerender } = render(<CaminataPointReference {...props} />);
  const original = screen.getByRole('link', { name: 'Abrir en Google Maps' }).getAttribute('href');
  const draft = { ...point, lat: point.lat + .001, lon: point.lon - .001 };
  rerender(<CaminataPointReference {...props} point={draft} isDraft />);
  expect(screen.getByText('Ubicación propuesta · sin guardar')).toBeInTheDocument();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Abrir en Google Maps' })).toHaveAttribute('href', getCaminataMapLinks(draft).location);
  rerender(<CaminataPointReference {...props} />);
  expect(screen.getByRole('link', { name: 'Abrir en Google Maps' })).toHaveAttribute('href', original);
});

test('copia el enlace de la ubicación actual y confirma únicamente al completarse', async () => {
  const writeText = jest.fn().mockResolvedValue();
  setClipboard({ writeText });
  render(<CaminataPointReference {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }));
  expect(writeText).toHaveBeenCalledWith(getCaminataMapLinks(point).location);
  expect(await screen.findByRole('button', { name: 'Enlace copiado' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Enlace de esta ubicación copiado.');
});

test('permite copiar manualmente cuando el portapapeles falla o no está disponible', async () => {
  setClipboard({ writeText: jest.fn().mockRejectedValue(new Error('Permission denied')) });
  const { rerender } = render(<CaminataPointReference {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }));
  expect(await screen.findByLabelText('Enlace de Google Maps para copiar')).toHaveValue(getCaminataMapLinks(point).location);
  expect(screen.getByRole('status')).toHaveTextContent('No se pudo copiar automáticamente');
  const moved = { ...point, lat: point.lat + .001 };
  setClipboard(undefined);
  rerender(<CaminataPointReference {...props} point={moved} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }));
  expect(await screen.findByLabelText('Enlace de Google Maps para copiar')).toHaveValue(getCaminataMapLinks(moved).location);
});

test('una copia pendiente de un punto anterior no confirma el enlace del punto nuevo', async () => {
  let finish;
  setClipboard({ writeText: jest.fn(() => new Promise(resolve => { finish = resolve; })) });
  const { rerender } = render(<CaminataPointReference {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }));
  const moved = { ...point, lat: point.lat + .002 };
  rerender(<CaminataPointReference {...props} point={moved} isDraft />);
  await act(async () => finish());
  expect(screen.queryByText('Enlace de esta ubicación copiado.')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copiar enlace' })).toBeEnabled();
  expect(screen.getByRole('link', { name: 'Abrir en Google Maps' })).toHaveAttribute('href', getCaminataMapLinks(moved).location);
});

test('no genera enlaces ni croquis con coordenadas incompletas y soporta extremos sin tramos', () => {
  const { rerender } = render(<CaminataPointReference point={{ ...point, lat: '' }} isDraft />);
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(screen.getByText(/Completa coordenadas válidas/)).toBeInTheDocument();
  rerender(<CaminataPointReference point={plan.points[0]} outgoingLeg={plan.legs[0]} />);
  expect(screen.getAllByTestId('caminata-reference-trace')).toHaveLength(1);
  rerender(<CaminataPointReference point={plan.points.at(-1)} incomingLeg={plan.legs.at(-1)} />);
  expect(screen.getAllByTestId('caminata-reference-trace')).toHaveLength(1);
  rerender(<CaminataPointReference point={point} />);
  expect(screen.getByRole('img')).toBeInTheDocument();
  expect(screen.getByTestId('caminata-reference-pin')).toHaveAttribute('cx', '130');
  expect(screen.getByTestId('caminata-reference-pin')).toHaveAttribute('cy', '70');
});
