import type {
  BoardRecord,
  BoardSaveResponse,
  BoardsListResponse,
  MatrixResponse,
  SheetDataResponse,
} from '../../../types/board';
import { apiGet, apiPost } from './apiClient';

export interface BoardsQueryParams {
  zone: string;
  sheet: string;
  search?: string;
  shelf?: string;
  period?: string;
  board_type?: string;
  status?: string;
  other?: string;
  sort?: string;
  dir?: 'asc' | 'desc';
  limit?: number | 'all';
  offset?: number;
}

export function fetchBoards(params: BoardsQueryParams): Promise<BoardsListResponse> {
  return apiGet<BoardsListResponse>('api/boards.php', { ...params });
}

export function fetchDefectMatrix(
  params: Omit<BoardsQueryParams, 'sort' | 'dir' | 'limit' | 'offset'>,
): Promise<MatrixResponse> {
  return apiGet<MatrixResponse>('api/boards.php', { ...params, matrix: 1 });
}

export function fetchSheetData(params: {
  zone: string;
  sheet: string;
  period?: string;
}): Promise<SheetDataResponse> {
  return apiGet<SheetDataResponse>('api/sheet_data.php', params);
}

export async function fetchBoardById(id: number): Promise<BoardRecord> {
  const res = await apiGet<{ success: boolean; data: BoardRecord }>('api/get.php', { id });
  return res.data;
}

export interface SaveBoardPayload {
  id?: number;
  zone: string;
  sheet: string;
  code: string;
  shelf_no: number;
  product: string;
  side: string;
  board_type: string;
  status: string;
  pcs_status?: string;
  defects?: string;
}

export function saveBoard(payload: SaveBoardPayload): Promise<BoardSaveResponse> {
  return apiPost<BoardSaveResponse>('api/save.php', { ...payload });
}

export function deleteBoard(id: number): Promise<{ success: boolean; message: string }> {
  return apiPost<{ success: boolean; message: string }>('api/delete.php', { id });
}

export function addMagazine(payload: {
  zone: string;
  sheet: string;
  magazines: number;
}): Promise<{ success: boolean; message?: string; magazines?: number }> {
  return apiPost<{ success: boolean; message?: string; magazines?: number }>(
    'api/magazine.php',
    payload,
  );
}
