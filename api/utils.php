<?php
// Utilidades compartidas por mecanicos.php, refacciones.php y movimientos.php.
// (helpers.php de la API de vehículos no se toca: aquí solo se reutiliza responder()).
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/db.php';

/** Regla de negocio incumplida: se responde con el código HTTP y los errores indicados. */
class ErrorNegocio extends Exception
{
    public function __construct(string $mensaje, public int $estado = 422, public array $errores = [])
    {
        parent::__construct($mensaje);
    }
}

/** Lee el cuerpo JSON de la petición (POST/PUT). Si no es un objeto JSON, responde 400. */
function leerJson(): array
{
    $entrada = json_decode(file_get_contents('php://input'), true);

    if (!is_array($entrada)) {
        responder(['error' => 'El cuerpo debe ser un JSON válido.'], 400);
    }

    return $entrada;
}

/** Longitud en caracteres (no en bytes): "Café" mide 4, no 5. */
function longitud(string $texto): int
{
    return (int) preg_match_all('/./us', $texto);
}

/** Id de ?id=... Todo lo que llega por la URL es texto: se valida y se convierte a entero. */
function idDeLaUrl(): int
{
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);

    if ($id === false || $id === null || $id < 1) {
        responder(['error' => 'ID inválido.'], 400);
    }

    return $id;
}

function esEntero($valor): bool
{
    return is_int($valor) || (is_string($valor) && ctype_digit($valor));
}

/** Devuelve el número (máx. 2 decimales) o null si el valor no es un importe válido. */
function aImporte($valor): ?float
{
    if (is_string($valor) && preg_match('/^\d+(\.\d{1,2})?$/', $valor)) return (float) $valor;
    if (is_int($valor)) return (float) $valor;
    if (is_float($valor) && abs($valor * 100 - round($valor * 100)) < 1e-6) return $valor;
    return null;
}

function faltaCampo(array $d, string $campo): bool
{
    return !isset($d[$campo]) || $d[$campo] === '';
}

function responderDatosInvalidos(array $errores): void
{
    responder(['error' => 'Datos inválidos.', 'errores' => $errores], 422);
}

function metodoNoPermitido(array $permitidos): void
{
    header('Allow: ' . implode(', ', $permitidos));
    responder(['error' => 'Método no permitido. Usa ' . implode(', ', $permitidos) . '.'], 405);
}

/** MySQL 1062 = valor repetido en un índice UNIQUE. */
function esDuplicado(PDOException $e): bool
{
    return (int) ($e->errorInfo[1] ?? 0) === 1062;
}

/** El detalle técnico va al log del servidor; el cliente solo ve un mensaje genérico. */
function registrarError(Throwable $e): void
{
    error_log($e->getMessage());
}

