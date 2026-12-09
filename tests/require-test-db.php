<?php
/**
 * Guard for CLI tests that write through db(): refuse to run unless AOI_DB_NAME names a throwaway database.
 * Without it config/database.php falls back to the real Master_AoI.
 *
 *   docker exec php_app_web sh -c 'cd /var/www/html/master_aoi && AOI_DB_NAME=aoi_test_mine php tests/<file>.php'
 */

declare(strict_types=1);

$aoiTestDb = getenv('AOI_DB_NAME');
if (!is_string($aoiTestDb) || trim($aoiTestDb) === '' || strcasecmp(trim($aoiTestDb), 'Master_AoI') === 0) {
    fwrite(STDERR, 'Refusing to run: this test writes to the database. Set AOI_DB_NAME to a throwaway database '
        . '(e.g. AOI_DB_NAME=aoi_test_mine, created on first use; drop it afterwards), never Master_AoI.' . PHP_EOL);
    exit(1);
}
unset($aoiTestDb);
