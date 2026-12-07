<?php

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';

iniciarSesion();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(['error' => 'Método no permitido.'], 405);
}

$datos = json_decode(file_get_contents('php://input'), true);

if (!is_array($datos)) {
    responder(['error' => 'El cuerpo debe ser un JSON válido.'], 400);
}

$email = trim($datos['email'] ?? '');
$password = $datos['password'] ?? '';

if (!is_string($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    responder(['error' => 'Correo electrónico inválido.'], 422);
}

if (!is_string($password) || $password === '' || strlen($password) > 72) {
    responder(['error' => 'Credenciales incorrectas.'], 401);
}

try {
    $pdo = conectar();

    $sql = "SELECT id, nombre, email, password_hash, rol
            FROM usuarios
            WHERE email = :email
              AND activo = 1
            LIMIT 1";

    $stmt = $pdo->prepare($sql);
    $stmt->execute(['email' => $email]);

    $usuario = $stmt->fetch();

    if (!$usuario || !password_verify($password, $usuario['password_hash'])) {
        responder(['error' => 'Correo o contraseña incorrectos.'], 401);
    }

    session_regenerate_id(true);

    $_SESSION['usuario'] = [
        'id' => $usuario['id'],
        'nombre' => $usuario['nombre'],
        'email' => $usuario['email'],
        'rol' => $usuario['rol']
    ];

    $stmt = $pdo->prepare(
        "UPDATE usuarios SET ultimo_acceso = NOW() WHERE id = :id"
    );

    $stmt->execute(['id' => $usuario['id']]);

    responder([
        'mensaje' => 'Inicio de sesión correcto.',
        'usuario' => $_SESSION['usuario']
    ]);

} catch (PDOException $e) {
    error_log($e->getMessage());
    responder(['error' => 'Error al iniciar sesión.'], 500);
}