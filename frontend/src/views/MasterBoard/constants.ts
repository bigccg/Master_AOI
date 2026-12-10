// Constants of AOI config/database.php that api/bootstrap.php does not send
// (the PHP templates print them straight into the page).
export const BOARD_SIDES = ['F-Side', 'B-Side'] as const;
export const BOARD_TYPES = ['ES3261A', 'Aluminum', 'L67068'] as const;
export const OTHER_OPTIONS = ['Bare', 'Bad Mark'] as const;
export const MAGAZINE_SIZE = 50;
export const RACK_PER_PAGE = 6; // Magazines shown per Rack Map page
// components/filters.php #page-size-select
export const PAGE_SIZES = ['10', '50', '100', '500'] as const;
