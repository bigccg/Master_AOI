<?php
declare(strict_types=1);

// Under PHP built-in CLI server (tests / offline fallback), mimic Apache DirectoryIndex & .htaccess blocks.
if (php_sapi_name() === 'cli-server') {
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
    if (
        is_string($path)
        && preg_match('#/\.|^/(config|includes|components|frontend|dist|docs)(/|$)|/(package(-lock)?|tsconfig)\.json$|\.(zip|tar|t?gz|7z|rar|bak|old|orig|swp|tmp|log|sql|sqlite|md|sh|bat|dist)$#i', rawurldecode($path))
    ) {
        http_response_code(404);
        exit('Not Found');
    }
    if (($path === '/' || $path === '') && is_file(__DIR__ . '/index.html')) {
        header('Content-Type: text/html; charset=utf-8');
        readfile(__DIR__ . '/index.html');
        exit;
    }
    if (is_string($path) && $path !== '/' && $path !== '' && $path !== '/' . basename(__FILE__) && is_file(__DIR__ . $path)) {
        return false;
    }
}

$qs = !empty($_SERVER['QUERY_STRING']) ? ('?' . $_SERVER['QUERY_STRING']) : '';
header('Location: index.html' . $qs, true, 302);
exit;
