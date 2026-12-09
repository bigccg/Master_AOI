import { afterEach, expect, test } from 'vitest';
import Swal from 'sweetalert2';
import { showFlash, type FlashKind } from '@/aoi/flash';

// jsdom has no matchMedia (SweetAlert2's icon renderer and flash.ts read it).
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

afterEach(() => {
  Swal.close();
  document.body.innerHTML = '';
  document.body.className = '';
  document.documentElement.className = '';
});

test('showFlash opens a SweetAlert2 toast without throwing and sets status/alert role', async () => {
  expect(() => showFlash('ok', 'เข้าสู่ระบบผู้ดูแลสำเร็จ')).not.toThrow();

  const okPopup = Swal.getPopup();
  expect(okPopup).not.toBeNull();
  expect(okPopup).toHaveClass('swal2-toast', 'aoi-flash');
  const titleEl = Swal.getTitle();
  expect(titleEl?.textContent || titleEl?.innerText).toBe('เข้าสู่ระบบผู้ดูแลสำเร็จ');
  await expect
    .poll(() => Swal.getPopup()?.getAttribute('role'))
    .toBe('status');

  showFlash('unknown' as FlashKind, 'ข้อผิดพลาด');
  expect(Swal.getPopup()?.classList.contains('swal2-icon-error')).toBe(true);
  await expect
    .poll(() => Swal.getPopup()?.getAttribute('role'))
    .toBe('alert');
});
