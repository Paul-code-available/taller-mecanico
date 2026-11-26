<?php
require __DIR__ . '/helpers.php';

const ARCHIVO  = __DIR__ . '/data/vehiculos.json';
const CAMPOS   = ['placa', 'estado', 'vehiculo', 'anio', 'cliente'];
const ESTADOS  = ['En espera', 'En taller'];
const ANIO_MIN = 1980;

$iniciales = require __DIR__ . '/data/vehiculos.php';

/* ---------- Archivo JSON ---------- */

// Texto JSON -> arreglo. Vacío = []. null = archivo dañado.
function decodificar(string $texto): ?array
{
    if (trim($texto) === '') return [];
    $datos = json_decode($texto, true);
    return is_array($datos) ? $datos : null;
}

function leerGuardados(): array
{
    if (!file_exists(ARCHIVO)) return [];

    $texto = @file_get_contents(ARCHIVO);
    if ($texto === false) responder(['error' => 'No se pudo leer el archivo de datos.'], 500);

    $datos = decodificar($texto);
    if ($datos === null) responder(['error' => 'El archivo de datos está dañado.'], 500);

    return $datos;
}

function siguienteId(array $todos): int
{
    return max(0, ...array_column($todos, 'id')) + 1;
}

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

function crearVehiculo(array $iniciales): void
{
    // php://input = cuerpo crudo de la petición
    $entrada = json_decode(file_get_contents('php://input'), true);
    if (!is_array($entrada)) responder(['error' => 'El cuerpo debe ser un JSON válido.'], 400);

    $datos = normalizar($entrada);

    // 'c+' crea el archivo si no existe; el bloqueo evita que dos POST simultáneos repitan id o placa
    $archivo = @fopen(ARCHIVO, 'c+');
    if (!$archivo || !flock($archivo, LOCK_EX)) {
        responder(['error' => 'No se pudo abrir el archivo de datos.'], 500);
    }

    $guardados = decodificar(stream_get_contents($archivo));
    if ($guardados === null) responder(['error' => 'El archivo de datos está dañado.'], 500);

    $todos = array_merge($iniciales, $guardados);

    $errores = validar($datos, $todos);
    if ($errores) responder(['error' => 'Datos inválidos.', 'errores' => $errores], 422);

    $datos['anio'] = (int) $datos['anio'];
    $nuevo = ['id' => siguienteId($todos)] + $datos;
    $guardados[] = $nuevo;

    $json = json_encode($guardados, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    ftruncate($archivo, 0);
    rewind($archivo);
    $ok = $json !== false && fwrite($archivo, $json) !== false && fflush($archivo);

    flock($archivo, LOCK_UN);
    fclose($archivo);

    if (!$ok) responder(['error' => 'No se pudo guardar el vehículo.'], 500);

    responder($nuevo, 201);
}

/* ---------- Rutas ---------- */

$metodo = $_SERVER['REQUEST_METHOD'];

if ($metodo === 'GET') {
    // Los más recientes primero, luego los iniciales
    $todos = array_merge(array_reverse(leerGuardados()), $iniciales);

    if (isset($_GET['id'])) {
        $id = filter_var($_GET['id'], FILTER_VALIDATE_INT);
        foreach ($todos as $vehiculo) {
            if ($vehiculo['id'] === $id) responder($vehiculo);
        }
        responder(['error' => 'Vehículo no encontrado'], 404);
    }

    responder($todos);
}

if ($metodo === 'POST') crearVehiculo($iniciales);

header('Allow: GET, POST');
responder(['error' => 'Método no permitido. Usa GET o POST.'], 405);