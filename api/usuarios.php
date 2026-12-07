<?php

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';

exigirAutenticacion();

// Solo los administradores pueden crear cuentas.
if ($_SESSION['usuario']['rol'] !== 'Administrador') {
    responder(['error' => 'No tienes permisos para crear usuarios.'], 403);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(['error' => 'Método no permitido.'], 405);
}

$datos = json_decode(file_get_contents('php://input'), true);

if (!is_array($datos)) {
    responder(['error' => 'Datos inválidos.'], 400);
}

$nombre = trim($datos['nombre'] ?? '');
$email = trim($datos['email'] ?? '');
$password = $datos['password'] ?? '';
$rol = $datos['rol'] ?? '';

if ($nombre === '' || strlen($nombre) > 60) {
    responder(['error' => 'El nombre es obligatorio y admite máximo 60 caracteres.'], 422);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) {
    responder(['error' => 'Correo electrónico inválido.'], 422);
}

if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72) {
    responder(['error' => 'La contraseña debe tener entre 8 y 72 bytes.'], 422);
}

$rolesPermitidos = ['Administrador', 'Recepcionista', 'Mecánico'];

if (!in_array($rol, $rolesPermitidos, true)) {
    responder(['error' => 'Rol inválido.'], 422);
}

try {
    $pdo = conectar();

    // Generar el hash antes de guardar la contraseña.
    $passwordHash = password_hash($password, PASSWORD_DEFAULT);

    $sql = "INSERT INTO usuarios
            (nombre, email, password_hash, rol)
            VALUES
            (:nombre, :email, :password_hash, :rol)";

    $stmt = $pdo->prepare($sql);

    $stmt->execute([
        'nombre' => $nombre,
        'email' => $email,
        'password_hash' => $passwordHash,
        'rol' => $rol
    ]);

    responder(['mensaje' => 'Usuario creado correctamente.'], 201);

} catch (PDOException $e) {
    error_log($e->getMessage());

    if ($e->getCode() === '23000') {
        responder(['error' => 'Ese correo electrónico ya está registrado.'], 409);
    }

    responder(['error' => 'No se pudo crear el usuario.'], 500);
}