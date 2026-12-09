// Rack map in Recharts (components/RackMap.tsx): cells per shelf, the click
// callback Task 4 plugs the board modal into, Magazine pager, "Magazine is Max".
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import sheetOne from '@/test/fixtures/sheet_data-sheet.json';
import type { Rack, RackMagazine } from '@/aoi/types';
import RackMap from '@/views/MasterBoard/components/RackMap';
import { RACK_PER_PAGE } from '@/views/MasterBoard/constants';

const flash = vi.hoisted(() => vi.fn());
vi.mock('@/aoi/flash', () => ({ showFlash: flash }));

const rack = sheetOne.data.rack as unknown as Rack;

const magazine = (mag: number): RackMagazine => ({
  mag,
  title: `Magazine ${mag}`,
  from: (mag - 1) * 50 + 1,
  to: mag * 50,
  used: 0,
  full: false,
  shelves: Array.from({ length: 50 }, (_, i) => ({
    no: (mag - 1) * 50 + i + 1,
    shelf: `A${(mag - 1) * 50 + i + 1}`,
    occupied: false,
    status: null,
    data: null,
  })),
});

const slot = (c: HTMLElement, shelf: string) => c.querySelector(`[data-slot="${shelf}"]`) as HTMLElement;

describe('RackMap', () => {
  it('clicking an occupied cell calls onSlotClick with the board; an empty one with occupied=false', () => {
    const onSlotClick = vi.fn();
    const { container } = render(
      <RackMap rack={rack} shelfPrefix="A" otherNoClass={[]} blockedReason="" onSlotClick={onSlotClick} />,
    );
    const shelves = rack.magazines.flatMap((m) => m.shelves);
    const busy = shelves.find((s) => s.occupied)!;
    const free = shelves.find((s) => !s.occupied)!;
    fireEvent.click(slot(container, busy.shelf));
    expect(onSlotClick).toHaveBeenLastCalledWith({ shelf: busy.shelf, no: busy.no, occupied: true, boardId: String(busy.data!.id) });
    fireEvent.click(slot(container, free.shelf));
    expect(onSlotClick).toHaveBeenLastCalledWith({ shelf: free.shelf, no: free.no, occupied: false });
    // keyboard: Enter on a focused cell does the same
    fireEvent.keyDown(slot(container, busy.shelf), { key: 'Enter' });
    expect(onSlotClick).toHaveBeenCalledTimes(3);
    expect(flash).not.toHaveBeenCalled();
  });

  it('an empty cell where adding is blocked shows the AOI reason instead of calling onSlotClick', () => {
    const onSlotClick = vi.fn();
    const { container } = render(
      <RackMap rack={rack} shelfPrefix="A" otherNoClass={[]} blockedReason="BLOCKED-REASON" onSlotClick={onSlotClick} />,
    );
    const free = rack.magazines.flatMap((m) => m.shelves).find((s) => !s.occupied)!;
    fireEvent.click(slot(container, free.shelf));
    expect(flash).toHaveBeenCalledWith('err', 'BLOCKED-REASON');
    expect(onSlotClick).not.toHaveBeenCalled();
  });

  it('Bare / Bad Mark (otherNoClass) cells take the pcs_status as their status', () => {
    const r = structuredClone(rack);
    const s = r.magazines[0].shelves.find((x) => x.occupied)!;
    s.data!.pcs_status = 'Bare';
    const { container } = render(<RackMap rack={r} shelfPrefix="A" otherNoClass={['Bare', 'Bad Mark']} blockedReason="" />);
    expect(slot(container, s.shelf)).toHaveAttribute('data-status', 'Bare');
  });

  it(`pages Magazines ${RACK_PER_PAGE} at a time like AOI`, () => {
    const r: Rack = { ...rack, mag_count: 8, capacity: 400, magazines: Array.from({ length: 8 }, (_, i) => magazine(i + 1)) };
    const { container } = render(<RackMap rack={r} shelfPrefix="A" otherNoClass={[]} blockedReason="" />);
    expect(container.querySelectorAll('[data-mag]')).toHaveLength(RACK_PER_PAGE);
    const pager = document.getElementById('rack-pager')!;
    expect(pager).toHaveTextContent('Showing Magazine 1 to 6 of 8');
    fireEvent.click(within(pager).getByRole('button', { name: 'Magazine page 2' }));
    expect(container.querySelectorAll('[data-mag]')).toHaveLength(2);
    expect(pager).toHaveTextContent('Showing Magazine 7 to 8 of 8');
    expect(container.querySelector('[data-mag="7"]')).toBeInTheDocument();
  });

  it('"Magazine is Max" banner with the AOI text and an Add Magazine button', () => {
    const r: Rack = { ...rack, is_max: true, can_add_mag: true, next_range: [151, 200] };
    const onAddMagazine = vi.fn();
    render(<RackMap rack={r} shelfPrefix="A" otherNoClass={[]} blockedReason="" onAddMagazine={onAddMagazine} />);
    const banner = document.getElementById('rack-max-banner')!;
    expect(banner).toHaveTextContent('Magazine is Max');
    expect(banner).toHaveTextContent(`— ชั้นวาง Shelf A1-A${r.capacity} เต็มทั้งหมดแล้ว กรุณาเพิ่ม Magazine เพื่อเปิดชั้นวางใหม่`);
    fireEvent.click(within(banner).getByRole('button', { name: 'เพิ่ม Magazine / Add Magazine' }));
    expect(banner).toHaveTextContent('(Shelf 151-200) อีก 50 Shelf ?');
    fireEvent.click(screen.getByRole('button', { name: 'ยืนยัน / Confirm' }));
    expect(onAddMagazine).toHaveBeenCalledTimes(1);
  });

  it('a full rack that cannot take another Magazine shows the AOI note instead of the button', () => {
    const r: Rack = { ...rack, is_max: true, can_add_mag: false, add_mag_note: '' };
    render(<RackMap rack={r} shelfPrefix="A" otherNoClass={[]} blockedReason="" />);
    const banner = document.getElementById('rack-max-banner')!;
    expect(banner).toHaveTextContent('ครบจำนวนสูงสุดแล้ว');
    expect(within(banner).queryByRole('button')).toBeNull();
  });
});
