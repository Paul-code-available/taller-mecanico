<?php
require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';

const CAMPOS   = ['placa', 'estado', 'vehiculo', 'anio', 'cliente'];
const ESTADOS  = ['En espera', 'En taller'];
const ANIO_MIN = 1980;


/* ---------- Validación ---------- */

// Longitud en caracteres (no en bytes) sin depender de la extensión mbstring
function longitud(string $texto): int
{
    return (int) preg_match_all('/./us', $texto);
}

// Solo se aceptan los cinco campos de negocio (el cliente nunca decide el id).
function normalizar(array $entrada): array
{
    $datos = [];
    foreach (CAMPOS as $campo) {
        $v = $entrada[$campo] ?? null;
        $datos[$campo] = is_string($v) ? trim($v) : $v;
    }
    if (is_string($datos['placa'])) $datos['placa'] = strtoupper($datos['placa']);
    return $datos;
}

function validar(array $d, array $existentes): array
{
    $e = [];

    foreach (CAMPOS as $campo) {
        if (!isset($d[$campo]) || $d[$campo] === '') $e[$campo] = 'Este campo es obligatorio.';
    }

    if (!isset($e['placa'])) {
        $p = $d['placa'];
        if (!is_string($p) || strlen($p) < 5 || strlen($p) > 10 || !preg_match('/^[A-Z0-9]+(-[A-Z0-9]+){0,2}$/', $p)) {
            $e['placa'] = 'Placa inválida: 5 a 10 caracteres con letras, números y guiones (ej. BCS-421-A).';
        } elseif (in_array($p, array_column($existentes, 'placa'), true)) {
            $e['placa'] = 'Ya existe un vehículo con esa placa.';
        }
    }

    if (!isset($e['estado']) && !in_array($d['estado'], ESTADOS, true)) {
        $e['estado'] = 'Estado no permitido. Usa: ' . implode(' o ', ESTADOS) . '.';
    }

    if (!isset($e['vehiculo'])) {
        $v = $d['vehiculo'];
        if (!is_string($v) || longitud($v) < 3 || longitud($v) > 40 || !preg_match('/^[\p{L}0-9 .\-]+$/u', $v)) {
            $e['vehiculo'] = 'Marca y modelo inválidos: 3 a 40 caracteres (letras, números, espacios, puntos o guiones).';
        }
    }

    if (!isset($e['anio'])) {
        $a = $d['anio'];
        $maximo = (int) date('Y') + 1;
        if (!is_int($a) && !(is_string($a) && ctype_digit($a))) {
            $e['anio'] = 'El año debe ser un número entero.';
        } elseif ((int) $a < ANIO_MIN || (int) $a > $maximo) {
            $e['anio'] = "El año debe estar entre " . ANIO_MIN . " y $maximo.";
        }
    }

    if (!isset($e['cliente'])) {
        $c = $d['cliente'];
        if (!is_string($c) || longitud($c) < 3 || longitud($c) > 60 || !preg_match("/^[\p{L} .'\-]+$/u", $c)) {
            $e['cliente'] = 'Cliente inválido: 3 a 60 caracteres (letras, espacios, puntos, guiones o apóstrofes).';
        }
    }

    return $e;
}

/* ---------- POST ---------- */


function crearVehiculo(): void
{
    // Leer el cuerpo JSON de la petición.
    $entrada = json_decode(file_get_contents('php://input'), true);

    if (!is_array($entrada)) {
        responder(['error' => 'El cuerpo debe ser un JSON válido.'], 400);
    }

    $datos = normalizar($entrada);

    try {
        $pdo = conectar();

        // Consultar las placas existentes para conservar la validación.
        $stmt = $pdo->query("SELECT placa FROM vehiculos");
        $existentes = $stmt->fetchAll();

        $errores = validar($datos, $existentes);

        if ($errores) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => $errores
            ], 422);
        }

        // Convertir el año a entero.
        $datos['anio'] = (int) $datos['anio'];

        // Insertar el vehículo.
        $sql = "INSERT INTO vehiculos
                (placa, estado, vehiculo, anio, cliente)
                VALUES
                (:placa, :estado, :vehiculo, :anio, :cliente)";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($datos);

        // Recuperar el ID generado por AUTO_INCREMENT.
        $nuevo = ['id' => (int) $pdo->lastInsertId()] + $datos;

        responder($nuevo, 201);

    } catch (PDOException $e) {

        // MySQL 1062 = entrada duplicada en un índice UNIQUE.
        if (isset($e->errorInfo[1]) && (int) $e->errorInfo[1] === 1062) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => [
                    'placa' => 'Ya existe un vehículo con esa placa.'
                ]
            ], 422);
        }

        responder(['error' => 'No se pudo guardar el vehículo.'], 500);
    }
}


function actualizarVehiculo(int $id): void
{
    $entrada = json_decode(file_get_contents('php://input'), true);

    if (!is_array($entrada)) {
        responder(['error' => 'El cuerpo debe ser un JSON válido.'], 400);
    }

    $datos = normalizar($entrada);

    try {
        $pdo = conectar();

        // Comprobar que el vehículo exista.
        $stmt = $pdo->prepare(
            "SELECT id FROM vehiculos WHERE id = :id AND activo = 1"
        );
        $stmt->execute(['id' => $id]);

        if (!$stmt->fetch()) {
            responder(['error' => 'Vehículo no encontrado.'], 404);
        }

        // Obtener las placas de los demás vehículos.
        // Excluimos el vehículo actual para permitir conservar su placa.
        $stmt = $pdo->prepare(
            "SELECT placa FROM vehiculos WHERE id <> :id"
        );
        $stmt->execute(['id' => $id]);
        $existentes = $stmt->fetchAll();

        $errores = validar($datos, $existentes);

        if ($errores) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => $errores
            ], 422);
        }

        $datos['anio'] = (int) $datos['anio'];

        $sql = "UPDATE vehiculos
                SET placa = :placa,
                    estado = :estado,
                    vehiculo = :vehiculo,
                    anio = :anio,
                    cliente = :cliente
                WHERE id = :id";

        $stmt = $pdo->prepare($sql);

        $stmt->execute([
            'placa' => $datos['placa'],
            'estado' => $datos['estado'],
            'vehiculo' => $datos['vehiculo'],
            'anio' => $datos['anio'],
            'cliente' => $datos['cliente'],
            'id' => $id
        ]);

        $actualizado = ['id' => $id] + $datos;

        responder($actualizado);

    } catch (PDOException $e) {

        if (isset($e->errorInfo[1]) && (int) $e->errorInfo[1] === 1062) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => [
                    'placa' => 'Ya existe un vehículo con esa placa.'
                ]
            ], 422);
        }

        responder(['error' => 'No se pudo actualizar el vehículo.'], 500);
    }
}

function eliminarVehiculo(int $id): void
{
    try {
        $pdo = conectar();

        // Comprobar que el vehículo existe y sigue activo.
        $stmt = $pdo->prepare(
            "SELECT id FROM vehiculos
             WHERE id = :id AND activo = 1"
        );

        $stmt->execute(['id' => $id]);

        if (!$stmt->fetch()) {
            responder(['error' => 'Vehículo no encontrado o ya dado de baja.'], 404);
        }

        // Baja lógica: no se elimina el registro.
        $stmt = $pdo->prepare(
            "UPDATE vehiculos
             SET activo = 0
             WHERE id = :id"
        );

        $stmt->execute(['id' => $id]);

        responder([
            'mensaje' => 'Vehículo dado de baja correctamente.',
            'id' => $id
        ]);

    } catch (PDOException $e) {
        responder(['error' => 'No se pudo dar de baja el vehículo.'], 500);
    }
}

/* ---------- Rutas ---------- */

$metodo = $_SERVER['REQUEST_METHOD'];

if ($metodo === 'GET') {
    try {
        $pdo = conectar();

        if (isset($_GET['id'])) {
            $id = filter_var($_GET['id'], FILTER_VALIDATE_INT);

            if ($id === false) {
                responder(['error' => 'Vehículo no encontrado'], 404);
            }

            $sql = "SELECT id, placa, estado, vehiculo, anio, cliente
                    FROM vehiculos
                    WHERE id = :id AND activo = 1";

            $stmt = $pdo->prepare($sql);
            $stmt->execute(['id' => $id]);

            $vehiculo = $stmt->fetch();

            if (!$vehiculo) {
                responder(['error' => 'Vehículo no encontrado'], 404);
            }

            responder($vehiculo);
        }

        $sql = "SELECT id, placa, estado, vehiculo, anio, cliente
                FROM vehiculos
                WHERE activo = 1
                ORDER BY id DESC";

        $stmt = $pdo->query($sql);
        $todos = $stmt->fetchAll();

        responder($todos);

    } catch (PDOException $e) {
        responder(['error' => 'Error al consultar los vehículos.'], 500);
    }
}

if ($metodo === 'POST') crearVehiculo();

if ($metodo === 'PUT') {
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);

    if ($id === false || $id === null || $id < 1) {
        responder(['error' => 'ID de vehículo inválido.'], 400);
    }

    actualizarVehiculo($id);
}

if ($metodo === 'DELETE') {
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);

    if ($id === false || $id === null || $id < 1) {
        responder(['error' => 'ID de vehículo inválido.'], 400);
    }

    eliminarVehiculo($id);
}

header('Allow: GET, POST, PUT, DELETE');
responder(['error' => 'Método no permitido. Usa GET, POST, PUT o DELETE.'], 405);

