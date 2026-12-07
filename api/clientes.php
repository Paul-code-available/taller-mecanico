
<?php
require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';
exigirAutenticacion();

try {
    $pdo = conectar();

    $sql = "SELECT id, nombre
            FROM clientes
            WHERE activo = 1
            ORDER BY nombre ASC";

    $stmt = $pdo->query($sql);

    responder($stmt->fetchAll());

} catch (PDOException $e) {
    responder([
        'error' => 'Error al consultar los clientes.'
    ], 500);
}
