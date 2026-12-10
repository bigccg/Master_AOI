<?php
// Legacy shim redirecting to the Astro + React AOI PM page.
$qs = !empty($_SERVER['QUERY_STRING']) ? ('?' . $_SERVER['QUERY_STRING']) : '';
header('Location: pm.html' . $qs, true, 302);
exit;
