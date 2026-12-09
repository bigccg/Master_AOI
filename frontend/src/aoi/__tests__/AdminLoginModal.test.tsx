// AdminLoginModal — AOI's components/popups/admin-login-modal.php +
// assets/js/components/admin-auth.js: POST api/admin_auth.php
// { action: 'login', password, csrf } and show the server's error text as is
// (wrong password with attempts left, temporary lock).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminLoginModal, { openAdminLogin } from '@/aoi/AdminLoginModal';
import { setCsrfToken, getCsrf } from '@/aoi/api/client';
import { showFlash } from '@/aoi/flash';

vi.mock('@/aoi/flash', () => ({ showFlash: vi.fn() }));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Server texts from AOI includes/admin-auth.php (adminSignIn / adminLockedMessage, ADMIN_MAX_FAILURES = 5).
const WRONG =
  'เข้าสู่ระบบไม่สำเร็จ เนื่องจากรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบแป้นภาษา/Caps Lock แล้วลองใหม่ (ลองได้อีก 4 ครั้ง ก่อนถูกล็อกชั่วคราว 5 นาที) / Sign-in failed because the password is incorrect. Check the keyboard language and Caps Lock, then try again (4 attempt(s) left before a 5-minute lock).';
const LOCKED =
  'เข้าสู่ระบบไม่ได้ชั่วคราว เนื่องจากใส่รหัสผ่านผิดครบ 5 ครั้ง กรุณารอประมาณ 5 นาทีแล้วลองใหม่ หรือติดต่อผู้ดูแลเซิร์ฟเวอร์ / Sign-in is temporarily locked because the password was wrong 5 times. Please wait about 5 minute(s) and try again, or contact the server administrator.';

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken('csrf-a');
  vi.mocked(showFlash).mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const openModal = () => {
  let result!: Promise<boolean>;
  act(() => {
    result = openAdminLogin();
  });
  return result;
};

const password = () => screen.getByLabelText(/รหัสผ่านผู้ดูแล/) as HTMLInputElement;
const submit = () => screen.getByRole('button', { name: 'เข้าสู่ระบบ / Sign in' });

describe('AdminLoginModal', () => {
  it('opens with the AOI texts and closes with Cancel -> false', async () => {
    render(<AdminLoginModal />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const result = openModal();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('เข้าสู่ระบบผู้ดูแล')).toBeInTheDocument();
    expect(screen.getByText('สำหรับจัดการโซน, Shelf และระบบสำรองข้อมูล / Administrator Sign-in')).toBeInTheDocument();
    expect(password()).toHaveAttribute('placeholder', 'กรอกรหัสผ่านผู้ดูแล...');
    expect(password()).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'ยกเลิก / Cancel' }));
    await expect(result).resolves.toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Esc closes', async () => {
    render(<AdminLoginModal />);
    const result = openModal();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await expect(result).resolves.toBe(false);
  });

  it('empty password: AOI message, no request', () => {
    render(<AdminLoginModal />);
    openModal();
    fireEvent.click(submit());
    expect(screen.getByRole('alert')).toHaveTextContent('กรุณากรอกรหัสผ่านผู้ดูแล / Please enter administrator password.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('show/hide password toggle', () => {
    render(<AdminLoginModal />);
    openModal();
    fireEvent.click(screen.getByTitle('แสดง/ซ่อนรหัสผ่าน'));
    expect(password()).toHaveAttribute('type', 'text');
  });

  it('wrong password: POSTs login to api/admin_auth.php and shows the server text verbatim', async () => {
    fetchMock.mockResolvedValue(json({ success: false, error: WRONG, locked: 0, is_admin: false, csrf: 'csrf-b' }, 401));
    render(<AdminLoginModal />);
    openModal();
    fireEvent.change(password(), { target: { value: 'nope' } });
    fireEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent(WRONG);
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/admin_auth.php');
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ csrf: 'csrf-a', action: 'login', password: 'nope' });
    // the fresh token from the response replaces the page token (updatePageCsrfTokens)
    expect(getCsrf()).toBe('csrf-b');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(submit()).not.toBeDisabled();
  });

  it('locked: shows the lock text verbatim', async () => {
    fetchMock.mockResolvedValue(json({ success: false, error: LOCKED, locked: 300, is_admin: false, csrf: 'c' }, 429));
    render(<AdminLoginModal />);
    openModal();
    fireEvent.change(password(), { target: { value: 'x' } });
    fireEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent(LOCKED);
  });

  it('no error text from the server: AOI fallback text', async () => {
    fetchMock.mockResolvedValue(json({ success: false }, 500));
    render(<AdminLoginModal />);
    openModal();
    fireEvent.change(password(), { target: { value: 'x' } });
    fireEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('รหัสผ่านไม่ถูกต้อง หรือเซสชันหมดอายุ กรุณาลองใหม่');
  });

  it('network error: AOI network text', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<AdminLoginModal />);
    openModal();
    fireEvent.change(password(), { target: { value: 'x' } });
    fireEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบเครือข่าย / Network error.');
  });

  it('success: closes, flashes the server message, resolves true, calls onSignedIn', async () => {
    fetchMock.mockResolvedValue(
      json({ success: true, is_admin: true, message: 'เข้าสู่ระบบผู้ดูแลสำเร็จ / Signed in as administrator.', csrf: 'csrf-new' }),
    );
    const onSignedIn = vi.fn(async () => {});
    render(<AdminLoginModal onSignedIn={onSignedIn} />);
    const result = openModal();
    fireEvent.change(password(), { target: { value: 'right' } });
    fireEvent.click(submit());
    await expect(result).resolves.toBe(true);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(showFlash).toHaveBeenCalledWith('ok', 'เข้าสู่ระบบผู้ดูแลสำเร็จ / Signed in as administrator.');
    expect(onSignedIn).toHaveBeenCalledTimes(1);
    expect(getCsrf()).toBe('csrf-new');
  });

  it('success but the reload after sign-in fails: error flash with the AOI network text, no unhandled rejection', async () => {
    fetchMock.mockResolvedValue(json({ success: true, is_admin: true, message: 'ok', csrf: 'c2' }));
    const onSignedIn = vi.fn(async () => {
      throw new Error('bootstrap down');
    });
    render(<AdminLoginModal onSignedIn={onSignedIn} />);
    const result = openModal();
    fireEvent.change(password(), { target: { value: 'right' } });
    fireEvent.click(submit());
    await expect(result).resolves.toBe(true);
    await waitFor(() =>
      expect(showFlash).toHaveBeenCalledWith(
        'err',
        'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบเครือข่ายแล้วลองอีกครั้ง / Network error. Please check your connection and retry.',
      ),
    );
  });

  it('a second openAdminLogin while open shares the same result', async () => {
    render(<AdminLoginModal />);
    const a = openModal();
    const b = openModal();
    fireEvent.click(screen.getByRole('button', { name: 'ยกเลิก / Cancel' }));
    await expect(a).resolves.toBe(false);
    await expect(b).resolves.toBe(false);
  });
});
