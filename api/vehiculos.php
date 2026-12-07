
<?php
require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';
exigirAutenticacion();

const CAMPOS = ['placa', 'estado', 'vehiculo', 'anio', 'cliente_id'];
const ESTADOS = ['En espera', 'En taller'];
const ANIO_MIN = 1980;


/* ---------- Validación ---------- */

// Longitud en caracteres (no en bytes) sin depender de mbstring.
function longitud(string $texto): int
{
    return (int) preg_match_all('/./us', $texto);
}

// Solo se aceptan los cinco campos de negocio.
function normalizar(array $entrada): array
{
    $datos = [];

    foreach (CAMPOS as $campo) {
        $v = $entrada[$campo] ?? null;
        $datos[$campo] = is_string($v) ? trim($v) : $v;
    }

    if (is_string($datos['placa'])) {
        $datos['placa'] = strtoupper($datos['placa']);
    }

    return $datos;
}

function validar(array $d, array $existentes): array
{
    $e = [];

    foreach (CAMPOS as $campo) {
        if (!isset($d[$campo]) || $d[$campo] === '') {
            $e[$campo] = 'Este campo es obligatorio.';
        }
    }

    // Validar placa.
    if (!isset($e['placa'])) {
        $p = $d['placa'];

        if (
            !is_string($p) ||
            strlen($p) < 5 ||
            strlen($p) > 10 ||
            !preg_match('/^[A-Z0-9]+(-[A-Z0-9]+){0,2}$/', $p)
        ) {
            $e['placa'] = 'Placa inválida: 5 a 10 caracteres con letras, números y guiones (ej. BCS-421-A).';

        } elseif (in_array($p, array_column($existentes, 'placa'), true)) {
            $e['placa'] = 'Ya existe un vehículo con esa placa.';
        }
    }

    // Validar estado.
    if (
        !isset($e['estado']) &&
        !in_array($d['estado'], ESTADOS, true)
    ) {
        $e['estado'] = 'Estado no permitido. Usa: ' . implode(' o ', ESTADOS) . '.';
    }

    // Validar marca y modelo.
    if (!isset($e['vehiculo'])) {
        $v = $d['vehiculo'];

        if (
            !is_string($v) ||
            longitud($v) < 3 ||
            longitud($v) > 40 ||
            !preg_match('/^[\p{L}0-9 .\-]+$/u', $v)
        ) {
            $e['vehiculo'] = 'Marca y modelo inválidos: 3 a 40 caracteres (letras, números, espacios, puntos o guiones).';
        }
    }

    // Validar año.
    if (!isset($e['anio'])) {
        $a = $d['anio'];
        $maximo = (int) date('Y') + 1;

        if (
            !is_int($a) &&
            !(is_string($a) && ctype_digit($a))
        ) {
            $e['anio'] = 'El año debe ser un número entero.';

        } elseif (
            (int) $a < ANIO_MIN ||
            (int) $a > $maximo
        ) {
            $e['anio'] = "El año debe estar entre " . ANIO_MIN . " y $maximo.";
        }
    }

    // Validar ID del cliente.
    if (!isset($e['cliente_id'])) {
        $idCliente = filter_var(
            $d['cliente_id'],
            FILTER_VALIDATE_INT
        );

        if ($idCliente === false || $idCliente < 1) {
            $e['cliente_id'] = 'Selecciona un cliente válido.';
        }
    }

    return $e;
}

// Consultar cliente activo.
function obtenerCliente(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(
        "SELECT id, nombre
         FROM clientes
         WHERE id = :id AND activo = 1"
    );

    $stmt->execute(['id' => $id]);

    $cliente = $stmt->fetch();

    return $cliente ?: null;
}


/* ---------- POST ---------- */

function crearVehiculo(): void
{
    // Leer cuerpo JSON.
    $entrada = json_decode(file_get_contents('php://input'), true);

    if (!is_array($entrada)) {
        responder(['error' => 'El cuerpo debe ser un JSON válido.'], 400);
    }

    $datos = normalizar($entrada);

    try {
        $pdo = conectar();

        // Consultar placas existentes.
        $stmt = $pdo->query("SELECT placa FROM vehiculos");
        $existentes = $stmt->fetchAll();

        $errores = validar($datos, $existentes);

        if ($errores) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => $errores
            ], 422);
        }

        // Comprobar que el cliente exista y esté activo.
        $cliente = obtenerCliente(
            $pdo,
            (int) $datos['cliente_id']
        );

        if (!$cliente) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => [
                    'cliente_id' => 'El cliente seleccionado no existe o está inactivo.'
                ]
            ], 422);
        }

        $datos['cliente_id'] = (int) $cliente['id'];
        $datos['cliente'] = $cliente['nombre'];

        // Convertir año a entero.
        $datos['anio'] = (int) $datos['anio'];

        // Insertar vehículo.
        $sql = "INSERT INTO vehiculos
                (placa, estado, vehiculo, anio, cliente_id, cliente)
                VALUES
                (:placa, :estado, :vehiculo, :anio, :cliente_id, :cliente)";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($datos);

        // Recuperar ID generado.
        $nuevo = [
            'id' => (int) $pdo->lastInsertId()
        ] + $datos;

        responder($nuevo, 201);

    } catch (PDOException $e) {

        // MySQL 1062 = entrada duplicada.
        if (
            isset($e->errorInfo[1]) &&
            (int) $e->errorInfo[1] === 1062
        ) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => [
                    'placa' => 'Ya existe un vehículo con esa placa.'
                ]
            ], 422);
        }

        responder([
            'error' => 'No se pudo guardar el vehículo.'
        ], 500);
    }
}


/* ---------- PUT ---------- */

function actualizarVehiculo(int $id): void
{
    $entrada = json_decode(file_get_contents('php://input'), true);

    if (!is_array($entrada)) {
        responder(['error' => 'El cuerpo debe ser un JSON válido.'], 400);
    }

    $datos = normalizar($entrada);

    try {
        $pdo = conectar();

        // Comprobar que el vehículo exista y esté activo.
        $stmt = $pdo->prepare(
            "SELECT id
             FROM vehiculos
             WHERE id = :id AND activo = 1"
        );

        $stmt->execute(['id' => $id]);

        if (!$stmt->fetch()) {
            responder(['error' => 'Vehículo no encontrado.'], 404);
        }

        // Obtener placas de los demás vehículos.
        $stmt = $pdo->prepare(
            "SELECT placa
             FROM vehiculos
             WHERE id <> :id"
        );

        $stmt->execute(['id' => $id]);
        $existentes = $stmt->fetchAll();

        // Validar datos.
        $errores = validar($datos, $existentes);

        if ($errores) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => $errores
            ], 422);
        }

        // Comprobar que el cliente exista y esté activo.
        $cliente = obtenerCliente(
            $pdo,
            (int) $datos['cliente_id']
        );

        if (!$cliente) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => [
                    'cliente_id' => 'El cliente seleccionado no existe o está inactivo.'
                ]
            ], 422);
        }

        $datos['cliente_id'] = (int) $cliente['id'];
        $datos['cliente'] = $cliente['nombre'];
        $datos['anio'] = (int) $datos['anio'];

        // Actualizar vehículo.
        $sql = "UPDATE vehiculos
                SET placa = :placa,
                    estado = :estado,
                    vehiculo = :vehiculo,
                    anio = :anio,
                    cliente_id = :cliente_id,
                    cliente = :cliente
                WHERE id = :id";

        $stmt = $pdo->prepare($sql);

        $stmt->execute([
            'placa' => $datos['placa'],
            'estado' => $datos['estado'],
            'vehiculo' => $datos['vehiculo'],
            'anio' => $datos['anio'],
            'cliente_id' => $datos['cliente_id'],
            'cliente' => $datos['cliente'],
            'id' => $id
        ]);

        $actualizado = ['id' => $id] + $datos;

        responder($actualizado);

    } catch (PDOException $e) {

        if (
            isset($e->errorInfo[1]) &&
            (int) $e->errorInfo[1] === 1062
        ) {
            responder([
                'error' => 'Datos inválidos.',
                'errores' => [
                    'placa' => 'Ya existe un vehículo con esa placa.'
                ]
            ], 422);
        }

        responder([
            'error' => 'No se pudo actualizar el vehículo.'
        ], 500);
    }
}


/* ---------- DELETE ---------- */

function eliminarVehiculo(int $id): void
{
    try {
        $pdo = conectar();

        // Comprobar que el vehículo exista y siga activo.
        $stmt = $pdo->prepare(
            "SELECT id
             FROM vehiculos
             WHERE id = :id AND activo = 1"
        );

        $stmt->execute(['id' => $id]);

        if (!$stmt->fetch()) {
            responder([
                'error' => 'Vehículo no encontrado o ya dado de baja.'
            ], 404);
        }

        // Baja lógica.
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
        responder([
            'error' => 'No se pudo dar de baja el vehículo.'
        ], 500);
    }
}


/* ---------- RUTAS ---------- */

$metodo = $_SERVER['REQUEST_METHOD'];

if ($metodo === 'GET') {
    try {
        $pdo = conectar();

        // Consultar un vehículo por ID.
        if (isset($_GET['id'])) {
            $id = filter_var(
                $_GET['id'],
                FILTER_VALIDATE_INT
            );

            if ($id === false || $id < 1) {
                responder(['error' => 'Vehículo no encontrado.'], 404);
            }

            $sql = "SELECT id, placa, estado, vehiculo, anio,
                           cliente_id, cliente
                    FROM vehiculos
                    WHERE id = :id AND activo = 1";

            $stmt = $pdo->prepare($sql);
            $stmt->execute(['id' => $id]);

            $vehiculo = $stmt->fetch();

            if (!$vehiculo) {
                responder(['error' => 'Vehículo no encontrado.'], 404);
            }

            responder($vehiculo);
        }

        // Consultar todos los vehículos activos.
        $sql = "SELECT id, placa, estado, vehiculo, anio,
                       cliente_id, cliente
                FROM vehiculos
                WHERE activo = 1
                ORDER BY id DESC";

        $stmt = $pdo->query($sql);
        $todos = $stmt->fetchAll();

        responder($todos);

    } catch (PDOException $e) {
        responder([
            'error' => 'Error al consultar los vehículos.'
        ], 500);
    }
}

// Crear vehículo.
if ($metodo === 'POST') {
    crearVehiculo();
}

// Actualizar vehículo.
if ($metodo === 'PUT') {
    $id = filter_var(
        $_GET['id'] ?? null,
        FILTER_VALIDATE_INT
    );

    if ($id === false || $id === null || $id < 1) {
        responder(['error' => 'ID de vehículo inválido.'], 400);
    }

    actualizarVehiculo($id);
}

// Dar de baja vehículo.
if ($metodo === 'DELETE') {
    $id = filter_var(
        $_GET['id'] ?? null,
        FILTER_VALIDATE_INT
    );

    if ($id === false || $id === null || $id < 1) {
        responder(['error' => 'ID de vehículo inválido.'], 400);
    }

    eliminarVehiculo($id);
}

// Método HTTP no permitido.
header('Allow: GET, POST, PUT, DELETE');

responder([
    'error' => 'Método no permitido. Usa GET, POST, PUT o DELETE.'
], 405);
