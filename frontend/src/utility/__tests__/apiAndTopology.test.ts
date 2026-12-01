import { describe, it, expect, vi } from 'vitest';
import { normalizeApiError } from '../Service/API/apiClient';
import {
  normalizeZone,
  zoneSheets,
  resolveSheetInZone,
  insertBlockedReason,
  zoneOptionLabel,
  INSERT_MESSAGES,
} from '../topologyHelpers';
import { shouldSkipAutoSync } from '../../hooks/useLiveSync';
import type { TopologyData } from '../../types/topology';

const SAMPLE_TOPOLOGY: TopologyData = {
  defaultZone: 'General',
  zoneOrder: ['General', 'EmptyZone', 'DisabledZone', 'NoActiveSheets'],
  zones: {
    General: {
      label: 'General Line',
      short: 'GEN',
      active: true,
      sheets: ['B200_Gen', 'DisabledSheet'],
    },
    EmptyZone: {
      label: 'Empty Line',
      short: 'EMP',
      active: true,
      sheets: [],
    },
    DisabledZone: {
      label: 'Disabled Line',
      short: 'DIS',
      active: false,
      sheets: ['D_Sheet'],
    },
    NoActiveSheets: {
      label: 'No Active Sheets',
      short: 'NAS',
      active: true,
      sheets: ['Off_Sheet'],
    },
  },
  sheets: {
    B200_Gen: {
      label: '200x250 mm',
      dot: 'emerald',
      prefix: 'B',
      zone: 'General',
      active: true,
    },
    DisabledSheet: {
      label: 'Disabled Shelf',
      dot: 'amber',
      prefix: 'A',
      zone: 'General',
      active: false,
    },
    D_Sheet: {
      label: 'D Shelf',
      dot: 'blue',
      prefix: 'B',
      zone: 'DisabledZone',
      active: true,
    },
    Off_Sheet: {
      label: 'Off Shelf',
      dot: 'rose',
      prefix: 'CD',
      zone: 'NoActiveSheets',
      active: false,
    },
  },
};

describe('normalizeApiError', () => {
  it('parses HTTP 422/403 error payloads and rotates csrf token when supplied', () => {
    const onCsrfRotate = vi.fn();
    const err = normalizeApiError(
      {
        response: {
          status: 422,
          data: {
            success: false,
            errors: ['err1'],
            field_errors: { code: 'duplicate code' },
            csrf: 'new_tok',
          },
        },
      },
      onCsrfRotate,
    );

    expect(onCsrfRotate).toHaveBeenCalledWith('new_tok');
    expect(err.status).toBe(422);
    expect(err.errors).toEqual(['err1']);
    expect(err.fieldErrors).toEqual({ code: 'duplicate code' });
    expect(err.csrf).toBe('new_tok');
  });

  it('parses HTTP 429 admin lockout responses cleanly', () => {
    const onCsrfRotate = vi.fn();
    const err = normalizeApiError(
      {
        response: {
          status: 429,
          data: {
            success: false,
            error: 'bad pass',
            locked: 300,
            auth: 'locked',
          },
        },
      },
      onCsrfRotate,
    );

    expect(onCsrfRotate).not.toHaveBeenCalled();
    expect(err.status).toBe(429);
    expect(err.errors).toEqual(['bad pass']);
    expect(err.locked).toBe(300);
    expect(err.auth).toBe('locked');
  });
});

describe('topologyHelpers', () => {
  it('normalizes zones and resolves sheets within zones', () => {
    expect(normalizeZone(SAMPLE_TOPOLOGY, 'unknown')).toBe('General');
    expect(normalizeZone(SAMPLE_TOPOLOGY, 'ALL')).toBe('ALL');
    expect(normalizeZone(SAMPLE_TOPOLOGY, 'EmptyZone')).toBe('EmptyZone');

    expect(zoneSheets(SAMPLE_TOPOLOGY, 'General', false)).toEqual(['B200_Gen']);
    expect(zoneSheets(SAMPLE_TOPOLOGY, 'General', true)).toEqual(['B200_Gen', 'DisabledSheet']);

    expect(resolveSheetInZone(SAMPLE_TOPOLOGY, 'General', 'DisabledSheet')).toBe('DisabledSheet');
    expect(resolveSheetInZone(SAMPLE_TOPOLOGY, 'General', 'NotReal')).toBe('ALL');
    expect(resolveSheetInZone(SAMPLE_TOPOLOGY, 'ALL', 'B200_Gen')).toBe('ALL');
  });

  it('returns exact insert blocked reasons and empty string when active', () => {
    expect(insertBlockedReason(SAMPLE_TOPOLOGY, 'ALL', 'ALL')).toBe(INSERT_MESSAGES.ALL_ZONES);
    expect(insertBlockedReason(SAMPLE_TOPOLOGY, 'EmptyZone', 'ALL')).toBe(INSERT_MESSAGES.EMPTY_ZONE);
    expect(insertBlockedReason(SAMPLE_TOPOLOGY, 'DisabledZone', 'D_Sheet')).toBe(INSERT_MESSAGES.INACTIVE_ZONE);
    expect(insertBlockedReason(SAMPLE_TOPOLOGY, 'NoActiveSheets', 'Off_Sheet')).toBe(INSERT_MESSAGES.NO_ACTIVE_SHEET);
    expect(insertBlockedReason(SAMPLE_TOPOLOGY, 'General', 'DisabledSheet')).toBe(INSERT_MESSAGES.INACTIVE_SHEET);
    expect(insertBlockedReason(SAMPLE_TOPOLOGY, 'General', 'ALL')).toBe(INSERT_MESSAGES.ALL_SIZE);
    expect(insertBlockedReason(SAMPLE_TOPOLOGY, 'General', 'B200_Gen')).toBe('');
  });

  it('formats zone selector labels consistently with PHP zoneOptionLabel()', () => {
    expect(zoneOptionLabel(SAMPLE_TOPOLOGY, 'ALL')).toBe('ทุกโซน / All Zones (2 โซน)');
    expect(zoneOptionLabel(SAMPLE_TOPOLOGY, 'General')).toBe('General Line (1 Shelf)');
    expect(zoneOptionLabel(SAMPLE_TOPOLOGY, 'DisabledZone')).toBe('Disabled Line (ปิดใช้งาน / Disabled)');
    expect(zoneOptionLabel(SAMPLE_TOPOLOGY, 'NoActiveSheets')).toBe('No Active Sheets (ไม่มี Shelf ที่เปิดใช้งาน / No active shelves)');
    expect(zoneOptionLabel(SAMPLE_TOPOLOGY, 'EmptyZone')).toBe('Empty Line (ยังไม่มี Shelf / No shelves)');
  });
});

describe('shouldSkipAutoSync', () => {
  it('skips when modal is open, input/textarea/select is focused, or tab is hidden', () => {
    expect(shouldSkipAutoSync(true, 'BODY', 'visible')).toBe(true);
    expect(shouldSkipAutoSync(false, 'INPUT', 'visible')).toBe(true);
    expect(shouldSkipAutoSync(false, 'textarea', 'visible')).toBe(true);
    expect(shouldSkipAutoSync(false, 'SELECT', 'visible')).toBe(true);
    expect(shouldSkipAutoSync(false, 'DIV', 'hidden')).toBe(true);
    expect(shouldSkipAutoSync(false, 'BUTTON', 'visible')).toBe(false);
    expect(shouldSkipAutoSync(false, null, 'visible')).toBe(false);
  });
});
