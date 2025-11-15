<?php
/**
 * Health Report Endpoint
 * Receives error reports from the game client and sends email notifications
 */

// Configuration
$ADMIN_EMAIL = 'admin@example.com'; // Change this to actual admin email
$LOG_FILE = 'health_log.txt';

// Set response header
header('Content-Type: application/json');

// Only accept POST requests
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

// Get JSON payload
$jsonInput = file_get_contents('php://input');
$report = json_decode($jsonInput, true);

if (!$report) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid JSON']);
    exit;
}

// Validate required fields
if (!isset($report['timestamp']) || !isset($report['installationId']) || !isset($report['errors'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing required fields']);
    exit;
}

// Format email message
$subject = "[WWII Morse Game] Health Error - " . $report['installationId'];

$message = "WWII Morse Radio Game - Health Check Error Report\n";
$message .= "==============================================\n\n";
$message .= "Installation ID: " . $report['installationId'] . "\n";
$message .= "Timestamp: " . $report['timestamp'] . "\n";
$message .= "User Agent: " . ($report['userAgent'] ?? 'Unknown') . "\n\n";
$message .= "Errors:\n";
$message .= "-------\n";

foreach ($report['errors'] as $index => $error) {
    $message .= ($index + 1) . ". Type: " . $error['type'] . "\n";

    if (isset($error['path'])) {
        $message .= "   Path: " . $error['path'] . "\n";
    }

    if (isset($error['error'])) {
        $message .= "   Error: " . $error['error'] . "\n";
    }

    $message .= "\n";
}

$message .= "\n";
$message .= "This is an automated message from the WWII Morse Radio Game health monitoring system.\n";
$message .= "Please check the installation and fix any missing or corrupted files.\n";

// Try to send email
$headers = "From: noreply@morse-game.museum\r\n";
$headers .= "Reply-To: noreply@morse-game.museum\r\n";
$headers .= "X-Mailer: PHP/" . phpversion();

$mailSent = @mail($ADMIN_EMAIL, $subject, $message, $headers);

// Log to file (always, as backup)
$logEntry = date('Y-m-d H:i:s') . " | ";
$logEntry .= $report['installationId'] . " | ";
$logEntry .= count($report['errors']) . " error(s) | ";
$logEntry .= "Mail sent: " . ($mailSent ? 'yes' : 'no') . " | ";
$logEntry .= json_encode($report['errors']) . "\n";

$logSuccess = @file_put_contents($LOG_FILE, $logEntry, FILE_APPEND | LOCK_EX);

// Prepare response
$response = [
    'success' => true,
    'mailSent' => $mailSent,
    'logged' => (bool)$logSuccess,
    'message' => 'Health report received'
];

if (!$mailSent) {
    $response['warning'] = 'Email could not be sent. Report logged to file.';
}

if (!$logSuccess) {
    $response['warning'] = 'Could not write to log file. Check permissions.';
}

echo json_encode($response);
?>
