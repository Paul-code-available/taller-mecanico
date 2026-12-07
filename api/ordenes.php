
<?php
// API deordenes de servicio
require __DIR__ . '/utils.php';
require_once __DIR__ . '/auth.php';
exigirAutenticacion();

/* ---------- Consultas ---------- */

function formatearOrden(array $fila): array
{
    $fila['id'] = (int) $fila['id'];
    $fila['total'] = (float) $fila['total'];
    $fila['total_refacciones'] = (float) $fila['total_refacciones'];
    $fila['mano_obra'] = (float) $fila['mano_obra'];
    $fila['pagado'] = (float) $fila['pagado'];
    $fila['saldo'] = (float) $fila['saldo'];

    return $fila;
}

function buscarOrden(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT * FROM v_ordenes_detalle WHERE id = :id'
    );

    $stmt->execute(['id' => $id]);
    $fila = $stmt->fetch(PDO::FETCH_ASSOC);

    return $fila ? formatearOrden($fila) : null;
}

function listarOrdenes(PDO $pdo): array
{
    $stmt = $pdo->query(
        'SELECT * FROM v_ordenes_detalle ORDER BY fecha DESC, id DESC'
    );

    return array_map('formatearOrden', $stmt->fetchAll(PDO::FETCH_ASSOC));
}

/* ---------- Validacion ---------- */

function validarOrden(array $d, array $estados = ['Pendiente', 'En proceso']): array
{
    $errores = [];

    $camposId = ['cliente_id', 'vehiculo_id', 'servicio_id', 'mecanico_id'];

    foreach ($camposId as $campo) {
        $id = filter_var($d[$campo] ?? null, FILTER_VALIDATE_INT);

        if ($id === false || $id === null || $id < 1) {
            $errores[$campo] = 'Selecciona un registro válido.';
        } else {
            $d[$campo] = $id;
        }
    }

    $estados = ['Pendiente', 'En proceso'];

    if (!in_array($d['estado'] ?? null, $estados, true)) {
        $errores['estado'] = 'Selecciona un estado válido.';
    }

    $fecha = $d['fecha'] ?? '';

    if (
        !is_string($fecha) ||
        !preg_match('/^\d{4}-\d{2}-\d{2}$/', $fecha) ||
        !checkdate(
            (int) substr($fecha, 5, 2),
            (int) substr($fecha, 8, 2),
            (int) substr($fecha, 0, 4)
        )
    ) {
        $errores['fecha'] = 'Ingresa una fecha válida.';
    }

    $total = aImporte($d['total'] ?? null);

    if ($total === null || $total < 1 || $total > 999999.99) {
        $errores['total'] = 'El total debe estar entre $1.00 y $999,999.99, con máximo dos decimales.';
    }

    return [$errores, $d, $total];
}

/* ---------- Crear orden ---------- */

function crearOrden(PDO $pdo): void
{
    $entrada = leerJson();

    [$errores, $d, $total] = validarOrden($entrada);

    if ($errores) {
        responderDatosInvalidos($errores);
    }

    // El vehiculo debe pertenecer al cliente seleccionado.
    $stmt = $pdo->prepare(
        'SELECT id FROM vehiculos
        WHERE id = :vehiculo_id AND cliente_id = :cliente_id'
    );
    $stmt->execute([
        'vehiculo_id' => $d['vehiculo_id'],
        'cliente_id' => $d['cliente_id']
    ]);

    if (!$stmt->fetch()) {
        responderDatosInvalidos([
            'vehiculo_id' => 'El vehículo no pertenece al cliente seleccionado.'
        ]);
    }

    // El servicio debe existir y estar activo
    $stmt = $pdo->prepare(
        'SELECT id FROM servicios WHERE id = :id AND activo = 1'
    );
    $stmt->execute(['id' => $d['servicio_id']]);

    if (!$stmt->fetch()) {
        responderDatosInvalidos([
            'servicio_id' => 'El servicio no existe o está inactivo.'
        ]);
    }

    // El mecanico debe estar activo y disponible.
    $stmt = $pdo->prepare(
        "SELECT id FROM mecanicos
        WHERE id = :id AND activo = 1 AND estado = 'Disponible'"
    );
    $stmt->execute(['id' => $d['mecanico_id']]);

    if (!$stmt->fetch()) {
        responderDatosInvalidos([
            'mecanico_id' => 'El mecánico seleccionado no está disponible.'
        ]);
    }

    try {
        $pdo->beginTransaction();

        // Folio temporal unico para poder insertar y obtener el ID.
        $folioTemporal = 'TMP-' . bin2hex(random_bytes(3));

        $stmt = $pdo->prepare(
            'INSERT INTO ordenes_servicio
                (folio, cliente_id, vehiculo_id, servicio_id,mecanico_id, estado, fecha, total)
            VALUES
                (:folio, :cliente_id, :vehiculo_id, :servicio_id, :mecanico_id, :estado, :fecha, :total)'
        );

        $stmt->execute([
            'folio' => $folioTemporal,
            'cliente_id' => $d['cliente_id'],
            'vehiculo_id' => $d['vehiculo_id'],
            'servicio_id' => $d['servicio_id'],
            'mecanico_id' => $d['mecanico_id'],
            'estado' => $d['estado'],
            'fecha' => $d['fecha'],
            'total' => $total
        ]);

        $id = (int) $pdo->lastInsertId();

        // El folio definitivo se genera a partir del id autoincremental
        if ($id > 999999) {
            $pdo->rollBack();
            responder(['error' => 'Se alcanzó el límite de folios disponibles.'], 409);
        }

        $folio = 'OS-' . str_pad((string) $id, 6, '0', STR_PAD_LEFT);

        $stmt = $pdo->prepare(
            'UPDATE ordenes_servicio SET folio = :folio WHERE id = :id'
        );
        $stmt->execute([
            'folio' => $folio,
            'id' => $id
        ]);

        $pdo->commit();

        responder(buscarOrden($pdo, $id), 201);

    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        throw $e;
    }
}



/* ---------- Rutas ---------- */

try {
    $pdo = conectar();

    switch ($_SERVER['REQUEST_METHOD']) {
        case 'GET':
            if (!isset($_GET['id'])) {
                responder(listarOrdenes($pdo));
            }

            $orden = buscarOrden($pdo, idDeLaUrl());

            $orden
                ? responder($orden)
                : responder(['error' => 'Orden no encontrada.'], 404);

        case 'POST':
            crearOrden($pdo);

        default:
            metodoNoPermitido(['GET', 'POST']);
    }

} catch (PDOException $e) {
    registrarError($e);
    responder(['error' => 'Error interno del servidor.'], 500);
} catch (Throwable $e) {
    registrarError($e);
    responder(['error' => 'Error interno del servidor.'], 500);
}
