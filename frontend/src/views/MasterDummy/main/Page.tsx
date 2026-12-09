// Master Dummy (dummy.html): the Master Board page on the Dummy data set (dummy_*
// tables: own zones / shelves and own Number Code DUM-P1-YY-MM-000). Dummy boards
// are only there to fool the machines. Same components and hooks as the Master
// Board, not a copy: the data line "dummy" makes every request send line=dummy.
import { DataLineProvider } from '@/aoi/dataLine';
import MasterBoardPage from '@/views/MasterBoard/main/Page';

const MasterDummyPage = () => (
  <DataLineProvider line="dummy">
    <MasterBoardPage />
  </DataLineProvider>
);

export default MasterDummyPage;
