<?php
// Legacy shim redirecting to the Astro + React AOI Program Tracker page.
$qs = !empty($_SERVER['QUERY_STRING']) ? ('?' . $_SERVER['QUERY_STRING']) : '';
header('Location: programs.html' . $qs, true, 302);
exit;
