<?php
declare(strict_types=1);

// Public marketing form only. Private leads survive a replacement of public_html.
if (PHP_SAPI !== 'cli') { ini_set('display_errors', '0'); }
const SALES_MAILBOX = 'gaston@crenex.io';
const WEBSITE_MAILBOX = 'website@crenex.io';
const OPERATIONS = ['specialty-leasing', 'data-centres', 'gpu-infrastructure', 'coworking', 'marinas', 'other'];

function reject(int $status, string $message): void {
    http_response_code($status);
    header('Content-Type: text/plain; charset=UTF-8');
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'HEAD') {
        echo $message, "\n";
    }
    exit;
}

function privateDirectory(string $path): string {
    if (!is_dir($path) && !@mkdir($path, 0700) && !is_dir($path)) {
        throw new RuntimeException('Private storage is unavailable.');
    }
    $resolved = realpath($path);
    if ($resolved === false || is_link($path) || (fileperms($path) & 0077) !== 0) {
        throw new RuntimeException('Private storage permissions are invalid.');
    }
    return $resolved;
}

function storageRoot(): string {
    umask(0077);
    $servedRoot = $_SERVER['DOCUMENT_ROOT'] ?? '';
    $public = $servedRoot !== '' ? (realpath($servedRoot) ?: dirname(__DIR__)) : dirname(__DIR__);
    // Relative to the installed web files, independent of the CLI working directory.
    $path = getenv('CRENEX_DEMO_STORAGE') ?: dirname(dirname(__DIR__)) . '/crenex-private-demo';
    if ($path[0] !== '/') {
        throw new RuntimeException('Private storage requires an absolute path.');
    }
    $parent = realpath(dirname($path));
    if (!$parent) {
        throw new RuntimeException('Private storage parent is unavailable.');
    }
    $candidate = $parent . '/' . basename($path);
    // Reject public locations before creating anything there, including CLI invocation.
    foreach (array_unique([$public, dirname(__DIR__)]) as $docroot) {
        if ($candidate === $docroot || strpos($candidate, rtrim($docroot, '/') . '/') === 0) {
            throw new RuntimeException('Storage must be outside the web root.');
        }
    }
    $root = privateDirectory($candidate);
    privateDirectory($root . '/requests');
    return $root;
}

function writePrivate(string $path, string $data): void {
    $temp = dirname($path) . '/.' . bin2hex(random_bytes(16)) . '.tmp';
    $file = @fopen($temp, 'xb');
    if (!$file) {
        throw new RuntimeException('Private write failed.');
    }
    try {
        if (fwrite($file, $data) !== strlen($data) || !fflush($file) ||
            (function_exists('fsync') && !fsync($file))) {
            throw new RuntimeException('Incomplete private write.');
        }
        fclose($file);
        $file = null;
        if (!rename($temp, $path)) {
            throw new RuntimeException('Private write could not be committed.');
        }
    } finally {
        if (is_resource($file)) { fclose($file); }
        if (file_exists($temp)) { @unlink($temp); }
    }
}

function readRecord(string $path): array {
    $data = file_get_contents($path);
    if ($data === false) { throw new RuntimeException('Private read failed.'); }
    $result = json_decode($data, true, 32, JSON_THROW_ON_ERROR);
    if (!is_array($result)) { throw new RuntimeException('Invalid private record.'); }
    return $result;
}

function saveRecord(string $path, array $record): void {
    writePrivate($path, json_encode($record, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n");
}

function withLock(string $root, callable $operation) {
    $file = fopen($root . '/state.lock', 'c');
    if (!$file || !flock($file, LOCK_EX)) { throw new RuntimeException('Unable to lock private storage.'); }
    try { return $operation(); }
    finally { flock($file, LOCK_UN); fclose($file); }
}

function textField(string $name, int $limit, bool $required = false, bool $multiline = false): string {
    $value = $_POST[$name] ?? '';
    if (!is_string($value) || strlen($value) > $limit || !preg_match('//u', $value) ||
        preg_match($multiline ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/' : '/[\x00-\x1F\x7F]/', $value)) {
        reject(422, 'Please review the form fields and try again.');
    }
    $value = trim(str_replace(["\r\n", "\r"], "\n", $value));
    if ($required && $value === '') { reject(422, 'Please complete the required form fields.'); }
    return $value;
}

function enquiry(): array {
    $fields = [
        'name' => textField('name', 240, true),
        'company' => textField('company', 320, true),
        'email' => textField('email', 254, true),
        'operation' => textField('operation', 50, true),
        'erp' => textField('erp', 320),
        'interest' => textField('interest', 8000, false, true),
    ];
    if (!filter_var($fields['email'], FILTER_VALIDATE_EMAIL) || !in_array($fields['operation'], OPERATIONS, true)) {
        reject(422, 'Please check your work email and operation.');
    }
    return $fields;
}

function attribution(): array {
    // PHP converts spaces in incoming form names to underscores.
    $patterns = [
        'Website_landing_page' => '#^/(?!/)[a-z0-9_/-]*(?:\.html)?$#iD',
        'Website_source' => '/^(?:[a-z0-9_-]{1,80}|[a-z0-9.-]{1,253}|\(direct\))$/iD',
        'Website_medium' => '/^(?:[a-z0-9_-]{1,80}|\(none\))$/iD',
        'Website_campaign' => '/^[a-z0-9_-]{1,80}$/iD',
    ];
    $result = [];
    foreach ($patterns as $name => $pattern) {
        $value = $_POST[$name] ?? '';
        if (is_string($value) && strlen($value) <= 255 && preg_match($pattern, $value)) {
            $result[$name] = $value;
        }
    }
    return $result;
}

function recordPath(string $root, string $id): string {
    if (!preg_match('/^[a-f0-9]{32}$/D', $id)) { throw new InvalidArgumentException('Invalid request reference.'); }
    return "$root/requests/$id.json";
}

function recordEnquiry(string $root, string $requestedId, array $fields, array $source): string {
    return withLock($root, function () use ($root, $requestedId, $fields, $source) {
        $keyPath = $root . '/private.key';
        if (!is_file($keyPath)) { writePrivate($keyPath, random_bytes(32)); }
        $key = file_get_contents($keyPath);
        if ($key === false || strlen($key) !== 32) { throw new RuntimeException('Invalid storage key.'); }
        $fingerprint = hash_hmac('sha256', json_encode($fields, JSON_THROW_ON_ERROR), $key);
        $now = time();
        if ($requestedId !== '') {
            $id = $requestedId;
        } else {
            // A native form without JS has no client ID. Deduplicate identical retries for 30 min.
            $window = intdiv($now, 1800);
            $nativeId = function (int $slot) use ($fingerprint, $key): string {
                return substr(hash_hmac('sha256', "native|$slot|$fingerprint", $key), 0, 32);
            };
            $id = $nativeId($window);
            $previous = $nativeId($window - 1);
            if (is_file(recordPath($root, $previous)) && readRecord(recordPath($root, $previous))['created_at'] + 1800 > $now) {
                $id = $previous;
            }
        }
        $path = recordPath($root, $id);
        if (is_file($path)) {
            if (!hash_equals(readRecord($path)['fingerprint'], $fingerprint)) {
                reject(409, 'This reference already belongs to another request. Return to the form and start a new request.');
            }
            return $id;
        }
        // Keep a bounded ten-minute rate counter. Never store raw addresses or trust forwarded IPs.
        $ratesPath = $root . '/rate.json';
        $rates = is_file($ratesPath) ? readRecord($ratesPath) : [];
        $bucket = intdiv($now, 600);
        if (($rates['bucket'] ?? -1) !== $bucket) { $rates = ['bucket' => $bucket, 'total' => 0, 'clients' => []]; }
        $client = hash_hmac('sha256', $bucket . '|' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), $key);
        $count = $rates['clients'][$client] ?? 0;
        if ($count >= 15 || $rates['total'] >= 300) {
            header('Retry-After: ' . (600 - ($now % 600)));
            reject(429, 'Too many requests. Please wait a few minutes and try again.');
        }
        $rates['clients'][$client] = $count + 1;
        $rates['total']++;
        saveRecord($ratesPath, $rates);
        saveRecord($path, ['reference' => $id, 'created_at' => $now, 'received_utc' => gmdate('c', $now),
            'fingerprint' => $fingerprint, 'fields' => $fields, 'attribution' => $source,
            'notification' => ['status' => 'pending', 'attempts' => 0]]);
        return $id;
    });
}

function notifySales(string $root, string $id, bool $retry = false): void {
    $path = recordPath($root, $id);
    $record = withLock($root, function () use ($path, $retry) {
        $record = readRecord($path);
        $notice = $record['notification'];
        // Never automatically repeat a handoff with an uncertain outcome.
        if ($notice['status'] !== 'pending' && !($retry && $notice['status'] === 'failed')) { return null; }
        $record['notification'] = ['status' => 'sending', 'attempts' => $notice['attempts'] + 1, 'attempt_utc' => gmdate('c')];
        saveRecord($path, $record);
        return $record;
    });
    if ($record === null) { return; }
    $fields = $record['fields'];
    $body = "New Crenex website enquiry\nReference: $id\nReceived (UTC): " . $record['received_utc'] . "\n";
    foreach ($fields + $record['attribution'] as $name => $value) {
        if ($value !== '') { $body .= "\n" . ucfirst(str_replace('_', ' ', $name)) . ": " . $value . "\n"; }
    }
    $qa = preg_match('/\b(?:QA|SEO_QA|7K4P[-_][AR])\b/i', implode("\n", $fields)) ? ' [QA]' : '';
    $messageId = '<demo-' . $id . '-' . $record['notification']['attempts'] . '@crenex.io>';
    $headers = ['From' => 'Crenex website <' . WEBSITE_MAILBOX . '>', 'Reply-To' => $fields['email'],
        'Message-ID' => $messageId, 'MIME-Version' => '1.0', 'Content-Type' => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => 'base64'];
    try {
        $accepted = function_exists('mail') && @mail(SALES_MAILBOX, "New Crenex demo request$qa [$id]",
            chunk_split(base64_encode($body)), $headers);
    } catch (Throwable $error) { $accepted = false; }
    withLock($root, function () use ($path, $record, $accepted, $messageId) {
        $record['notification']['status'] = $accepted ? 'accepted_by_mail_transport' : 'failed';
        $record['notification']['message_id'] = $messageId;
        saveRecord($path, $record);
    });
}

// Owner-only recovery: the hosting account can read the JSON in the private requests directory.
// php api/demo-request.php list                             # reconcile receipts against the mailbox
// php api/demo-request.php pending                          # references needing attention
// php api/demo-request.php retry <32-character-reference>   # retry only a pending or rejected handoff
// A "sending" status after interruption needs a mail-log check before any manual resend.
if (PHP_SAPI === 'cli') {
    try {
        $op = $argv[1] ?? '';
        if (!in_array($op, ['list', 'pending', 'retry'], true)) { fwrite(STDERR, "Usage: php demo-request.php list | pending | retry REFERENCE\n"); exit(2); }
        $root = storageRoot();
        if ($op !== 'retry') {
            foreach (new DirectoryIterator($root . '/requests') as $file) {
                if ($file->getExtension() !== 'json') { continue; }
                $item = readRecord($file->getPathname());
                if ($op === 'list' || $item['notification']['status'] !== 'accepted_by_mail_transport') {
                    echo $item['received_utc'], ' ', $item['reference'], ' ', $item['notification']['status'], "\n";
                }
            }
        } else {
            $id = $argv[2] ?? '';
            notifySales($root, $id, true);
            echo readRecord(recordPath($root, $id))['notification']['status'], "\n";
        }
    } catch (Throwable $error) { fwrite(STDERR, "Unable to access this request or its private storage.\n"); exit(1); }
    exit;
}

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    reject(405, 'Method not allowed.');
}
$contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
if (!in_array($contentType, ['application/x-www-form-urlencoded', 'multipart/form-data'], true)) {
    reject(415, 'Please submit the website form.');
}
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 65536 || !empty($_FILES)) {
    reject(413, 'The submission is too large.');
}
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (($origin !== '' && !in_array($origin, ['https://crenex.io', 'https://www.crenex.io'], true)) ||
    ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
    reject(403, 'Please submit the form from the Crenex website.');
}
if (textField('_honey', 400) !== '') { reject(422, 'Unable to accept this request.'); }
$requestedId = textField('request_id', 32);
if ($requestedId !== '' && !preg_match('/^[a-f0-9]{32}$/D', $requestedId)) { reject(422, 'Invalid request reference.'); }
$fields = enquiry();
try {
    $root = storageRoot();
    $id = recordEnquiry($root, $requestedId, $fields, attribution());
} catch (Throwable $error) {
    error_log('Crenex demo: unable to commit a request to private storage.');
    reject(503, 'Your request could not be saved. Please return to the form and try again.');
}
try { notifySales($root, $id); }
catch (Throwable $error) { error_log('Crenex demo: notification requires review for reference ' . $id); }
if ($requestedId !== '') {
    // The browser can distinguish a saved submission from a copied or interrupted attempt.
    setcookie('crenex_demo_saved_' . $id, '1', ['expires' => time() + 120, 'path' => '/demo.html',
        'secure' => true, 'httponly' => false, 'samesite' => 'Lax']);
    header('Location: /demo.html?submission=' . $id . '#demo-confirmation', true, 303);
    exit;
}
http_response_code(201);
header('Content-Type: text/html; charset=UTF-8');
echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demo request received | Crenex</title><main><h1>Thank you. Your request has been received.</h1><p>We’ll review your details and follow up by email.</p><p>Your reference: ' . $id . '</p><p><a href="/demo.html">Back to Crenex</a></p></main></html>';
