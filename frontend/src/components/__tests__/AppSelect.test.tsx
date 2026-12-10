import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AppSelect from '../AppSelect';

const OPTIONS = [
  { value: 'ALL', label: 'ทั้งหมด / All' },
  { value: 'D', label: 'Defect (D)' },
  { value: 'GD', label: 'Mixed (G+D)' },
  { value: 'OFF', label: 'Disabled option', disabled: true },
];

describe('AppSelect', () => {
  it('opens the custom popover on click and picks an option', () => {
    const onChange = vi.fn();
    render(<AppSelect id="status-select" label="สถานะ / Status:" value="ALL" options={OPTIONS} onChange={onChange} />);

    const trigger = screen.getByRole('button', { expanded: false });
    expect(trigger).toHaveTextContent('ทั้งหมด / All');

    fireEvent.click(trigger);
    const list = screen.getByRole('listbox', { name: 'สถานะ / Status:' });
    expect(within(list).getByRole('option', { name: 'ทั้งหมด / All', selected: true })).toBeInTheDocument();

    fireEvent.mouseDown(within(list).getByRole('option', { name: 'Mixed (G+D)' }));
    expect(onChange).toHaveBeenCalledWith('GD');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('supports keyboard navigation and ignores disabled options', () => {
    const onChange = vi.fn();
    render(<AppSelect id="status-select" ariaLabel="Status" value="ALL" options={OPTIONS} onChange={onChange} />);

    const trigger = screen.getByRole('button');
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('D');

    // Escape closes without calling onChange again
    fireEvent.click(trigger);
    fireEvent.mouseDown(within(screen.getByRole('listbox')).getByRole('option', { name: 'Disabled option' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('keeps native combobox and label association in sync', () => {
    const onChange = vi.fn();
    render(<AppSelect id="zone-select" label="โซน / Zone:" value="D" options={OPTIONS} onChange={onChange} />);

    const combo = screen.getByRole('combobox', { name: 'โซน / Zone:' });
    expect(combo).toHaveValue('D');
    fireEvent.change(combo, { target: { value: 'GD' } });
    expect(onChange).toHaveBeenCalledWith('GD');
  });
});
