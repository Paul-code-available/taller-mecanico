<?php

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';

exigirAutenticacion();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(['error' => 'Método no permitido.'], 405);
}

$datos = json_decode(file_get_contents('php://input'), true);

if (!is_array($datos)) {
    responder(['error' => 'El cuerpo debe ser un JSON válido.'], 400);
}

$actual = $datos['actual'] ?? '';
$nueva = $datos['nueva'] ?? '';

if (!is_string($actual) || !is_string($nueva)) {
    responder(['error' => 'Datos inválidos.'], 422);
}

// Validar longitud de la nueva contraseña.
if (strlen($nueva) < 8 || strlen($nueva) > 72) {
    responder([
        'error' => 'La contraseña debe tener entre 8 y 72 bytes.'
    ], 422);
}

try {
    $pdo = conectar();

    // Obtener el hash actual del usuario autenticado.
    $stmt = $pdo->prepare(
        "SELECT password_hash
         FROM usuarios
         WHERE id = :id AND activo = 1"
    );

    $stmt->execute([
        'id' => $_SESSION['usuario']['id']
    ]);

    $usuario = $stmt->fetch();

    if (!$usuario || !password_verify($actual, $usuario['password_hash'])) {
        responder(['error' => 'La contraseña actual es incorrecta.'], 401);
    }

    // Generar un nuevo hash antes de guardarlo.
    $hash = password_hash($nueva, PASSWORD_DEFAULT);

    $stmt = $pdo->prepare(
        "UPDATE usuarios
         SET password_hash = :hash
         WHERE id = :id"
    );

    $stmt->execute([
        'hash' => $hash,
        'id' => $_SESSION['usuario']['id']
    ]);

    responder([
        'mensaje' => 'Contraseña actualizada correctamente.'
    ]);

} catch (PDOException $e) {
    error_log($e->getMessage());
    responder(['error' => 'No se pudo actualizar la contraseña.'], 500);
}