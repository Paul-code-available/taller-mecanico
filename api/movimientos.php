<?php
// API de movimientos de inventario: GET (historial) y POST (registrar).
// El historial es inmutable: no hay PUT ni DELETE.
require __DIR__ . '/utils.php';

const TIPOS_MOVIMIENTO = ['Entrada', 'Salida', 'Ajuste'];
const STOCK_MAXIMO = 999999;

const SELECT_MOVIMIENTO = 'SELECT m.id, m.refaccion_id, r.codigo, r.nombre AS refaccion, m.tipo, m.cantidad,
                                  m.stock_anterior, m.stock_resultante, m.motivo, m.creado
                           FROM movimientos_inventario m
                           JOIN refacciones r ON r.id = m.refaccion_id';


function formatear(array $f): array
{
    foreach (['id', 'refaccion_id', 'cantidad', 'stock_anterior', 'stock_resultante'] as $k) {
        $f[$k] = (int) $f[$k];
    }
    return $f;
}

function normalizar(array $entrada): array
{
    $motivo = $entrada['motivo'] ?? null;

    return [
        'refaccion_id' => $entrada['refaccion_id'] ?? null,
        'tipo'         => $entrada['tipo'] ?? null,
        'cantidad'     => $entrada['cantidad'] ?? null,
        'motivo'       => is_string($motivo) ? trim($motivo) : $motivo,
    ];
}

function validar(array $d): array
{
    $e = [];

    if (!esEntero($d['refaccion_id']) || (int) $d['refaccion_id'] < 1) {
        $e['refaccion_id'] = 'Selecciona una refacción.';
    }

    if (!in_array($d['tipo'], TIPOS_MOVIMIENTO, true)) {
        $e['tipo'] = 'Tipo no permitido. Usa: ' . implode(', ', TIPOS_MOVIMIENTO) . '.';
    }

    // En un Ajuste la cantidad es el stock real contado, y 0 es válido.
    $minimo = $d['tipo'] === 'Ajuste' ? 0 : 1;
    if (!esEntero($d['cantidad']) || (int) $d['cantidad'] < $minimo || (int) $d['cantidad'] > STOCK_MAXIMO) {
        $e['cantidad'] = "Debe ser un entero entre $minimo y " . STOCK_MAXIMO . '.';
    }

    if (!is_string($d['motivo']) || longitud($d['motivo']) < 3 || longitud($d['motivo']) > 120) {
        $e['motivo'] = 'El motivo debe tener de 3 a 120 caracteres.';
    }

    return $e;
}

function listar(PDO $pdo): array
{
    $sql = SELECT_MOVIMIENTO;
    $params = [];

    if (isset($_GET['refaccion_id'])) {
        $sql .= ' WHERE m.refaccion_id = :rid';
        $params['rid'] = idDeRefaccion();
    }

    $stmt = $pdo->prepare($sql . ' ORDER BY m.id DESC LIMIT 200');
    $stmt->execute($params);

    return array_map('formatear', $stmt->fetchAll());
}

function idDeRefaccion(): int
{
    $id = filter_var($_GET['refaccion_id'], FILTER_VALIDATE_INT);
    if ($id === false || $id < 1) responder(['error' => 'refaccion_id inválido.'], 400);
    return $id;
}

function registrar(PDO $pdo): void
{
    $d = normalizar(leerJson());
    $errores = validar($d);
    if ($errores) responderDatosInvalidos($errores);

    $refaccionId = (int) $d['refaccion_id'];
    $cantidad    = (int) $d['cantidad'];

    // Actualizar el stock y guardar el movimiento es "todo o nada".
    $pdo->beginTransaction();
    try {
        // FOR UPDATE bloquea la fila: dos salidas simultáneas no pueden dejar el stock en negativo.
        $stmt = $pdo->prepare('SELECT stock FROM refacciones WHERE id = :id AND activo = 1 FOR UPDATE');
        $stmt->execute(['id' => $refaccionId]);
        $fila = $stmt->fetch();

        if (!$fila) throw new ErrorNegocio('Refacción no encontrada.', 404);

        $anterior = (int) $fila['stock'];

        $nuevo = match ($d['tipo']) {
            'Entrada' => $anterior + $cantidad,
            'Salida'  => $anterior - $cantidad,
            'Ajuste'  => $cantidad,
        };

        if ($nuevo < 0) {
            throw new ErrorNegocio('Datos inválidos.', 422, ['cantidad' => "Solo hay $anterior en existencia."]);
        }
        if ($nuevo > STOCK_MAXIMO) {
            throw new ErrorNegocio('Datos inválidos.', 422, ['cantidad' => 'El stock resultante superaría ' . STOCK_MAXIMO . '.']);
        }

        $pdo->prepare('UPDATE refacciones SET stock = :stock WHERE id = :id')
            ->execute(['stock' => $nuevo, 'id' => $refaccionId]);

        $ins = $pdo->prepare(
            'INSERT INTO movimientos_inventario (refaccion_id, tipo, cantidad, stock_anterior, stock_resultante, motivo)
             VALUES (:refaccion_id, :tipo, :cantidad, :anterior, :resultante, :motivo)'
        );
        $ins->execute([
            'refaccion_id' => $refaccionId,
            'tipo'         => $d['tipo'],
            'cantidad'     => $cantidad,
            'anterior'     => $anterior,
            'resultante'   => $nuevo,
            'motivo'       => $d['motivo'],
        ]);
        $movimientoId = (int) $pdo->lastInsertId();

        $pdo->commit();
    } catch (ErrorNegocio $e) {
        $pdo->rollBack();
        responder(['error' => $e->getMessage(), 'errores' => $e->errores], $e->estado);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    $stmt = $pdo->prepare(SELECT_MOVIMIENTO . ' WHERE m.id = :id');
    $stmt->execute(['id' => $movimientoId]);

    responder(formatear($stmt->fetch()), 201);
}


/* ---------- Rutas ---------- */

try {
    $pdo = conectar();

    switch ($_SERVER['REQUEST_METHOD']) {
        case 'GET':
            responder(listar($pdo));

        case 'POST':
            registrar($pdo);

        default:
            metodoNoPermitido(['GET', 'POST']);
    }
} catch (PDOException $e) {
    registrarError($e);
    responder(['error' => 'Error interno del servidor.'], 500);
}
