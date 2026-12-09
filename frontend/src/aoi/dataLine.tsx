// Data line of a page: 'aoi' (Master Board) or 'spi' (Master SPI, the same
// page on the SPI data set). The PHP side reads ?line=spi and then uses the
// spi_* tables (config/database.php dataLine() / tbl()).
//  - <DataLineProvider line="spi"> around a page; useDataLine() anywhere
//    under it (no provider = 'aoi').
//  - lineQuery(line): the query parameter to send — { line: 'spi' } on SPI,
//    nothing on AOI, so the Master Board's requests stay exactly as before.
//  - lineOfPath(): the line of a route (spi.html -> 'spi';
//    dummy.html -> 'dummy' = the machine-decoy data set, dummy_* tables).
import { createContext, useContext, type ReactNode } from 'react';

export type DataLine = 'aoi' | 'spi' | 'dummy';

const DataLineCtx = createContext<DataLine>('aoi');

export function DataLineProvider({ line, children }: { line: DataLine; children: ReactNode }) {
  return <DataLineCtx.Provider value={line}>{children}</DataLineCtx.Provider>;
}

export const useDataLine = (): DataLine => useContext(DataLineCtx);

export const lineQuery = (line: DataLine): { line?: 'spi' | 'dummy' } => (line === 'aoi' ? {} : { line });

export const lineOfPath = (pathname: string): DataLine =>
  /\/spi(\.html)?$/.test(pathname) ? 'spi' : /\/dummy(\.html)?$/.test(pathname) ? 'dummy' : 'aoi';
