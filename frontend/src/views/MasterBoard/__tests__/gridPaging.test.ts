// DataGrid paging helpers (hooks/boardQuery.ts): 0-based grid pages <-> AOI's
// 1-based page, and the offset / limit sent to api/boards.php staying AOI's.
import { boardsParams, fromGridPage, NO_FILTERS, pageRange, toGridPaging, type BoardState } from '@/views/MasterBoard/hooks/boardQuery';

const state = (page: number, pageSize: BoardState['pageSize']): BoardState => ({
  ...NO_FILTERS,
  zone: 'General',
  sheet: 'A150_Gen',
  page,
  pageSize,
});

test('grid page index is AOI page - 1, and back', () => {
  expect(toGridPaging(1, 10)).toEqual({ page: 0, pageSize: 10 });
  expect(toGridPaging(3, 50)).toEqual({ page: 2, pageSize: 50 });
  expect(fromGridPage(2)).toBe(3);
});

test('500 and ALL go past the MIT grid cap as -1, the PHP query is unchanged', () => {
  expect(toGridPaging(2, 500)).toEqual({ page: 1, pageSize: -1 });
  expect(toGridPaging(1, 'all')).toEqual({ page: 0, pageSize: -1 });
  expect(boardsParams(state(2, 500))).toMatchObject({ limit: '500', offset: '500' });
  expect(boardsParams(state(1, 'all'))).toMatchObject({ limit: 'all' });
});

test('footer range follows AOI pagination.js', () => {
  expect(pageRange(12, 10, 118)).toEqual({ from: 111, to: 118, pages: 12 });
  expect(pageRange(1, 'all', 118)).toBeNull();
  expect(pageRange(1, 10, 0)).toBeNull();
});
