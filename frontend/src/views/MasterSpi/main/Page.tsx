// Master SPI (spi.html): the Master Board page on the SPI data set (spi_*
// tables: own zones / shelves and own Number Code SPI-P1-YY-MM-000).
// Same components and hooks as the Master Board, not a copy: the data line
// "spi" makes every request of the page send line=spi.
import { DataLineProvider } from '@/aoi/dataLine';
import MasterBoardPage from '@/views/MasterBoard/main/Page';

const MasterSpiPage = () => (
  <DataLineProvider line="spi">
    <MasterBoardPage />
  </DataLineProvider>
);

export default MasterSpiPage;
