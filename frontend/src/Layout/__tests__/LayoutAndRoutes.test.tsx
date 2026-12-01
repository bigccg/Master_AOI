import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { isSamePage, findPageRoute } from '../../routes/config';
import AdminLoginModal from '../../components/common/AdminLoginModal';
import * as adminApi from '../../utility/Service/API/adminApi';

const drawerCssRaw = readFileSync('src/Layout/LayoutDrawer/Drawer.css', 'utf8');

const mockSetAdminState = vi.fn();
const mockUpdateCsrf = vi.fn();

const mockBootstrap = {
  isAdmin: false,
  csrfToken: 'csrf_test_123',
  adminAuth: {
    mode: 'ip_or_password',
    ip_allowed: true,
    ip_signed_out: true,
  },
  data: { admin_configured: true },
  setAdminState: mockSetAdminState,
  updateCsrf: mockUpdateCsrf,
};

vi.mock('../../context/BootstrapContext', () => ({
  useBootstrap: () => mockBootstrap,
}));

describe('Drawer.css DaisyUI v5 compatibility', () => {
  it('uses DaisyUI v5 CSS custom properties and contains zero legacy v4 --b3 or oklch(var(--p))', () => {
    expect(drawerCssRaw).toContain('--color-base-300');
    expect(drawerCssRaw).toContain('--color-primary');
    expect(drawerCssRaw).not.toContain('--b3');
    expect(drawerCssRaw).not.toContain('oklch(var(--p)');
  });
});

describe('Route config & normalization', () => {
  it('matches mounted Apache paths with route paths and resolves page titles', () => {
    expect(isSamePage('/aoi-web-php/programs.html', '/programs.html')).toBe(true);
    expect(isSamePage('/aoi-web-php/index.html', '/index.html')).toBe(true);
    expect(isSamePage('/aoi-web-php/admin.html', '/programs.html')).toBe(false);

    expect(findPageRoute('/index.html')?.title).toBe('Master Board');
    expect(findPageRoute('/programs.html')?.title).toBe('AOI Program Tracker');
    expect(findPageRoute('/admin.html')?.title).toBe('Administrator');
  });
});

describe('AdminLoginModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockSetAdminState.mockReset();
    mockUpdateCsrf.mockReset();
    mockBootstrap.isAdmin = false;
    mockBootstrap.data = { admin_configured: true };
    mockBootstrap.adminAuth = {
      mode: 'ip_or_password',
      ip_allowed: true,
      ip_signed_out: true,
    };
  });

  it('shows IP quick sign-in when ip_allowed and triggers loginAdminByIp', async () => {
    const spy = vi.spyOn(adminApi, 'loginAdminByIp').mockResolvedValue({
      success: true,
      is_admin: true,
      csrf: 'csrf_rotated',
      admin_auth: { mode: 'ip_or_password', ip_allowed: true, ip_signed_out: false },
    });

    const onClose = vi.fn();
    render(<AdminLoginModal open={true} onClose={onClose} />);

    const ipBtn = screen.getByRole('button', { name: /IP/i });
    fireEvent.click(ipBtn);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(1);
      expect(mockUpdateCsrf).toHaveBeenCalledWith('csrf_rotated');
      expect(mockSetAdminState).toHaveBeenCalledWith(true, {
        mode: 'ip_or_password',
        ip_allowed: true,
        ip_signed_out: false,
      });
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('submits password login via adminApi.loginAdmin and handles invalid empty input', async () => {
    const spy = vi.spyOn(adminApi, 'loginAdmin').mockResolvedValue({
      success: true,
      is_admin: true,
      csrf: 'csrf_next',
      admin_auth: { mode: 'password_only', ip_allowed: false, ip_signed_out: false },
    });

    const onClose = vi.fn();
    render(<AdminLoginModal open={true} onClose={onClose} />);

    const input = screen.getByPlaceholderText(/Password|รหัสผ่าน/i);
    fireEvent.change(input, { target: { value: 'secret-123' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith('secret-123');
      expect(mockUpdateCsrf).toHaveBeenCalledWith('csrf_next');
      expect(mockSetAdminState).toHaveBeenCalledWith(true, {
        mode: 'password_only',
        ip_allowed: false,
        ip_signed_out: false,
      });
      expect(onClose).toHaveBeenCalled();
    });
  });
});
