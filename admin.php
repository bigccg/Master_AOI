<?php
// Legacy shim redirecting to the Astro + React Administrator page.
$qs = !empty($_SERVER['QUERY_STRING']) ? ('?' . $_SERVER['QUERY_STRING']) : '';
header('Location: admin.html' . $qs, true, 302);
exit;
