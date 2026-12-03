<?php
// API de refacciones (inventario): GET (lista / uno), POST, PUT y DELETE (baja lógica).
// El stock NO se edita aquí: solo cambia con movimientos (api/movimientos.php).
require __DIR__ . '/utils.php';

const CATEGORIAS = ['Lubricantes', 'Filtros', 'Frenos', 'Encendido', 'Motor', 'Suspensión', 'Eléctrico', 'Diagnóstico'];
const UNIDADES   = ['pza', 'litro', 'juego', 'kit', 'metro'];
const CAMPOS_REFACCION = [
    'codigo', 'nombre', 'categoria', 'proveedor', 'unidad',
    'stock', 'stock_minimo', 'precio_compra', 'precio_venta',
];
const STOCK_MAXIMO  = 999999;
const PRECIO_MAXIMO = 999999.99;

// El estado se calcula en SQL: nunca se guarda, así no puede quedar desactualizado.
const SELECT_REFACCION = "SELECT id, codigo, nombre, categoria, proveedor, unidad, stock, stock_minimo,
                                 precio_compra, precio_venta,
                                 CASE WHEN stock = 0 THEN 'Agotado'
                                      WHEN stock <= stock_minimo THEN 'Stock bajo'
                                      ELSE 'Disponible' END AS estado
                          FROM refacciones";


/* ---------- Validación ---------- */

function normalizar(array $entrada): array
{
    $d = [];
    foreach (CAMPOS_REFACCION as $campo) {
        $v = $entrada[$campo] ?? null;
        $d[$campo] = is_string($v) ? trim($v) : $v;
    }

    if (is_string($d['codigo'])) $d['codigo'] = strtoupper($d['codigo']);

    return $d;
}

/** $creando: el stock inicial solo se pide al crear; al editar se ignora. */
function validar(array $d, bool $creando): array
{
    $e = [];
    $obligatorios = array_diff(CAMPOS_REFACCION, $creando ? [] : ['stock']);

    foreach ($obligatorios as $campo) {
        if (faltaCampo($d, $campo)) $e[$campo] = 'Este campo es obligatorio.';
    }

    if (!isset($e['codigo']) && (!is_string($d['codigo']) || !preg_match('/^[A-Z0-9]{2,6}-\d{3,4}$/', $d['codigo']))) {
        $e['codigo'] = 'Código inválido. Formato: LUB-001 (2 a 6 letras o números, guion y 3 o 4 dígitos).';
    }

    $texto = '/^[\p{L}0-9 .,\'"()\/&\-]+$/u';

    if (!isset($e['nombre'])) {
        $n = $d['nombre'];
        if (!is_string($n) || longitud($n) < 3 || longitud($n) > 80 || !preg_match($texto, $n)) {
            $e['nombre'] = 'Nombre inválido: 3 a 80 caracteres (letras, números, espacios y . , ( ) / & -).';
        }
    }

    if (!isset($e['categoria']) && !in_array($d['categoria'], CATEGORIAS, true)) {
        $e['categoria'] = 'Categoría no permitida.';
    }

    if (!isset($e['proveedor'])) {
        $p = $d['proveedor'];
        if (!is_string($p) || longitud($p) < 2 || longitud($p) > 60 || !preg_match($texto, $p)) {
            $e['proveedor'] = 'Proveedor inválido: 2 a 60 caracteres.';
        }
    }

    if (!isset($e['unidad']) && !in_array($d['unidad'], UNIDADES, true)) {
        $e['unidad'] = 'Unidad no permitida. Usa: ' . implode(', ', UNIDADES) . '.';
    }

    foreach (['stock' => $creando, 'stock_minimo' => true] as $campo => $revisar) {
        if ($revisar && !isset($e[$campo])) {
            if (!esEntero($d[$campo]) || (int) $d[$campo] > STOCK_MAXIMO) {
                $e[$campo] = 'Debe ser un entero entre 0 y ' . STOCK_MAXIMO . '.';
            }
        }
    }

    foreach (['precio_compra', 'precio_venta'] as $campo) {
        if (!isset($e[$campo])) {
            $n = aImporte($d[$campo]);
            if ($n === null || $n <= 0 || $n > PRECIO_MAXIMO) {
                $e[$campo] = 'Importe inválido: mayor a 0, máximo 2 decimales.';
            }
        }
    }

    if (!isset($e['precio_compra'], $e['precio_venta'])
        && aImporte($d['precio_venta']) < aImporte($d['precio_compra'])) {
        $e['precio_venta'] = 'El precio de venta no puede ser menor al de compra.';
    }

    return $e;
}


/* ---------- Consultas ---------- */

function formatear(array $f): array
{
    foreach (['id', 'stock', 'stock_minimo'] as $k) $f[$k] = (int) $f[$k];
    foreach (['precio_compra', 'precio_venta'] as $k) $f[$k] = (float) $f[$k];   // DECIMAL llega como texto
    return $f;
}

function buscar(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(SELECT_REFACCION . ' WHERE id = :id AND activo = 1');
    $stmt->execute(['id' => $id]);
    $fila = $stmt->fetch();

    return $fila ? formatear($fila) : null;
}

function listar(PDO $pdo): array
{
    $stmt = $pdo->query(SELECT_REFACCION . ' WHERE activo = 1 ORDER BY id');
    return array_map('formatear', $stmt->fetchAll());
}

function errorCodigoRepetido(): void
{
    responderDatosInvalidos(['codigo' => 'Ya existe una refacción con ese código.']);
}


/* ---------- Operaciones ---------- */

function crear(PDO $pdo): void
{
    $d = normalizar(leerJson());
    $errores = validar($d, true);
    if ($errores) responderDatosInvalidos($errores);

    $stock = (int) $d['stock'];

    // Refacción + movimiento "Stock inicial": o se guardan las dos cosas, o ninguna.
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            'INSERT INTO refacciones (codigo, nombre, categoria, proveedor, unidad, stock, stock_minimo, precio_compra, precio_venta)
             VALUES (:codigo, :nombre, :categoria, :proveedor, :unidad, :stock, :stock_minimo, :precio_compra, :precio_venta)'
        );
        $stmt->execute([
            'codigo'        => $d['codigo'],
            'nombre'        => $d['nombre'],
            'categoria'     => $d['categoria'],
            'proveedor'     => $d['proveedor'],
            'unidad'        => $d['unidad'],
            'stock'         => $stock,
            'stock_minimo'  => (int) $d['stock_minimo'],
            'precio_compra' => aImporte($d['precio_compra']),
            'precio_venta'  => aImporte($d['precio_venta']),
        ]);
        $id = (int) $pdo->lastInsertId();

        if ($stock > 0) {
            $mov = $pdo->prepare(
                "INSERT INTO movimientos_inventario (refaccion_id, tipo, cantidad, stock_anterior, stock_resultante, motivo)
                 VALUES (:id, 'Entrada', :cantidad, 0, :resultante, 'Stock inicial')"
            );
            $mov->execute(['id' => $id, 'cantidad' => $stock, 'resultante' => $stock]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($e instanceof PDOException && esDuplicado($e)) errorCodigoRepetido();
        throw $e;
    }

    responder(buscar($pdo, $id), 201);
}

function actualizar(PDO $pdo, int $id): void
{
    $d = normalizar(leerJson());

    if (!buscar($pdo, $id)) responder(['error' => 'Refacción no encontrada.'], 404);

    $errores = validar($d, false);
    if ($errores) responderDatosInvalidos($errores);

    try {
        $stmt = $pdo->prepare(
            'UPDATE refacciones
             SET codigo = :codigo, nombre = :nombre, categoria = :categoria, proveedor = :proveedor,
                 unidad = :unidad, stock_minimo = :stock_minimo,
                 precio_compra = :precio_compra, precio_venta = :precio_venta
             WHERE id = :id'
        );
        $stmt->execute([
            'codigo'        => $d['codigo'],
            'nombre'        => $d['nombre'],
            'categoria'     => $d['categoria'],
            'proveedor'     => $d['proveedor'],
            'unidad'        => $d['unidad'],
            'stock_minimo'  => (int) $d['stock_minimo'],
            'precio_compra' => aImporte($d['precio_compra']),
            'precio_venta'  => aImporte($d['precio_venta']),
            'id'            => $id,
        ]);
    } catch (PDOException $e) {
        if (esDuplicado($e)) errorCodigoRepetido();
        throw $e;
    }

    responder(buscar($pdo, $id));
}

function eliminar(PDO $pdo, int $id): void
{
    $refaccion = buscar($pdo, $id);

    if (!$refaccion) responder(['error' => 'Refacción no encontrada.'], 404);

    if ($refaccion['stock'] > 0) {
        responder(['error' => 'Aún hay existencia: registra una salida o un ajuste a 0 antes de dar de baja.'], 409);
    }

    // Baja lógica: el historial de movimientos sigue apuntando a esta refacción.
    $pdo->prepare('UPDATE refacciones SET activo = 0 WHERE id = :id')->execute(['id' => $id]);

    http_response_code(204);
    exit;
}


/* ---------- Rutas ---------- */

try {
    $pdo = conectar();

    switch ($_SERVER['REQUEST_METHOD']) {
        case 'GET':
            if (!isset($_GET['id'])) responder(listar($pdo));
            $refaccion = buscar($pdo, idDeLaUrl());
            $refaccion ? responder($refaccion) : responder(['error' => 'Refacción no encontrada.'], 404);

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
