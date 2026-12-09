// Zone selector and Shelf tabs sit side by side in one card. Both carry the
// same kind of caption above their control, so the captions share one line
// and the two controls share one row.
import { render, screen } from '@testing-library/react';
import type { Topology } from '@/aoi/types';
import SheetTabs from '../components/SheetTabs';

const topology: Topology = {
  defaultZone: 'General',
  zoneOrder: ['General'],
  zones: { General: { label: 'General', short: 'GEN', active: true, sheets: ['B200'] } },
  sheets: { B200: { label: 'B200', zone: 'General', prefix: 'B', dot: '#000000', active: true } },
};

const renderTabs = () =>
  render(
    <SheetTabs
      topology={topology}
      zone="General"
      sheet="ALL"
      tabCounts={{ ALL: 3, B200: 3 }}
      onZone={() => {}}
      onSheet={() => {}}
    />,
  );

test('zone and shelf captions are styled alike', () => {
  renderTabs();
  const zoneCaption = screen.getByText('โซน / Zone:');
  const shelfCaption = screen.getByText('Shelf / ชั้นวาง:');
  expect(zoneCaption.className).toBe(shelfCaption.className);
});

test('the zone select keeps its accessible name', () => {
  renderTabs();
  expect(screen.getByRole('combobox', { name: 'โซน / Zone:' })).toBeTruthy();
});
