<?php
// API de mecánicos: GET (lista / uno), POST, PUT y DELETE (baja lógica).
require __DIR__ . '/utils.php';

const CAMPOS_MECANICO  = ['nombre', 'especialidad', 'telefono', 'email', 'estado'];
const ESTADOS_MECANICO = ['Disponible', 'Ocupado', 'Fuera de servicio'];
const COLUMNAS_MECANICO = 'id, nombre, especialidad, telefono, email, estado,
                           ordenes_activas, ordenes_completadas, ordenes_semana';


/* ---------- Validación ---------- */

// Solo se aceptan los campos de negocio: el cliente nunca decide el id ni los contadores.
function normalizar(array $entrada): array
{
    $d = [];
    foreach (CAMPOS_MECANICO as $campo) {
        $v = $entrada[$campo] ?? null;
        $d[$campo] = is_string($v) ? trim($v) : $v;
    }

    if (is_string($d['telefono'])) $d['telefono'] = preg_replace('/[\s\-().]/', '', $d['telefono']);
    if (is_string($d['email']))    $d['email']    = strtolower($d['email']);

    return $d;
}

function validar(array $d): array
{
    $e = [];

    foreach (CAMPOS_MECANICO as $campo) {
        if (faltaCampo($d, $campo)) $e[$campo] = 'Este campo es obligatorio.';
    }

    if (!isset($e['nombre'])) {
        $n = $d['nombre'];
        if (!is_string($n) || longitud($n) < 3 || longitud($n) > 60 || !preg_match("/^[\p{L} .'\-]+$/u", $n)) {
            $e['nombre'] = 'Nombre inválido: 3 a 60 caracteres (letras, espacios, puntos, guiones o apóstrofes).';
        }
    }

    if (!isset($e['especialidad'])) {
        $s = $d['especialidad'];
        if (!is_string($s) || longitud($s) < 3 || longitud($s) > 60 || !preg_match("/^[\p{L}0-9 .,'\/&\-]+$/u", $s)) {
            $e['especialidad'] = 'Especialidad inválida: 3 a 60 caracteres (letras, números, espacios y . , / & -).';
        }
    }

    if (!isset($e['telefono']) && (!is_string($d['telefono']) || !preg_match('/^\d{10}$/', $d['telefono']))) {
        $e['telefono'] = 'El teléfono debe tener 10 dígitos.';
    }

    if (!isset($e['email'])) {
        $m = $d['email'];
        if (!is_string($m) || strlen($m) > 100 || !filter_var($m, FILTER_VALIDATE_EMAIL)) {
            $e['email'] = 'Correo electrónico inválido.';
        }
    }

    if (!isset($e['estado']) && !in_array($d['estado'], ESTADOS_MECANICO, true)) {
        $e['estado'] = 'Estado no permitido. Usa: ' . implode(', ', ESTADOS_MECANICO) . '.';
    }

    return $e;
}


/* ---------- Consultas ---------- */

function formatear(array $fila): array
{
    foreach (['id', 'ordenes_activas', 'ordenes_completadas', 'ordenes_semana'] as $k) {
        $fila[$k] = (int) $fila[$k];
    }
    return $fila;
}

function buscar(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare('SELECT ' . COLUMNAS_MECANICO . ' FROM mecanicos WHERE id = :id AND activo = 1');
    $stmt->execute(['id' => $id]);
    $fila = $stmt->fetch();

    return $fila ? formatear($fila) : null;
}

function listar(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT ' . COLUMNAS_MECANICO . ' FROM mecanicos WHERE activo = 1 ORDER BY id');
    return array_map('formatear', $stmt->fetchAll());
}


/* ---------- Operaciones ---------- */

function crear(PDO $pdo): void
{
    $d = normalizar(leerJson());
    $errores = validar($d);
    if ($errores) responderDatosInvalidos($errores);

    try {
        $stmt = $pdo->prepare(
            'INSERT INTO mecanicos (nombre, especialidad, telefono, email, estado)
             VALUES (:nombre, :especialidad, :telefono, :email, :estado)'
        );
        $stmt->execute($d);
    } catch (PDOException $e) {
        if (esDuplicado($e)) responderDatosInvalidos(['email' => 'Ya existe un mecánico con ese correo.']);
        throw $e;
    }

    responder(buscar($pdo, (int) $pdo->lastInsertId()), 201);
}

function actualizar(PDO $pdo, int $id): void
{
    $d = normalizar(leerJson());

    if (!buscar($pdo, $id)) responder(['error' => 'Mecánico no encontrado.'], 404);

    $errores = validar($d);
    if ($errores) responderDatosInvalidos($errores);

    try {
        $stmt = $pdo->prepare(
            'UPDATE mecanicos
             SET nombre = :nombre, especialidad = :especialidad, telefono = :telefono,
                 email = :email, estado = :estado
             WHERE id = :id'
        );
        $stmt->execute($d + ['id' => $id]);
    } catch (PDOException $e) {
        if (esDuplicado($e)) responderDatosInvalidos(['email' => 'Ya existe un mecánico con ese correo.']);
        throw $e;
    }

    responder(buscar($pdo, $id));
}

function eliminar(PDO $pdo, int $id): void
{
    $mecanico = buscar($pdo, $id);

    if (!$mecanico) responder(['error' => 'Mecánico no encontrado.'], 404);

    if ($mecanico['ordenes_activas'] > 0) {
        responder(['error' => 'No se puede dar de baja: tiene órdenes activas.'], 409);
    }

    // Baja lógica: el registro se conserva, solo deja de estar activo.
    $pdo->prepare('UPDATE mecanicos SET activo = 0 WHERE id = :id')->execute(['id' => $id]);

    http_response_code(204);   // sin cuerpo
    exit;
}


/* ---------- Rutas (responder() termina el script, no hay "fall through") ---------- */

try {
    $pdo = conectar();

    switch ($_SERVER['REQUEST_METHOD']) {
        case 'GET':
            if (!isset($_GET['id'])) responder(listar($pdo));
            $mecanico = buscar($pdo, idDeLaUrl());
            $mecanico ? responder($mecanico) : responder(['error' => 'Mecánico no encontrado.'], 404);

        case 'POST':
            crear($pdo);

        case 'PUT':
            actualizar($pdo, idDeLaUrl());

        case 'DELETE':
            eliminar($pdo, idDeLaUrl());

        default:
            metodoNoPermitido(['GET', 'POST', 'PUT', 'DELETE']);
    }
} catch (PDOException $e) {
    registrarError($e);
    responder(['error' => 'Error interno del servidor.'], 500);
}
