
<?php
// API de servicios: GET (lista de servicios activos).
require __DIR__ . '/utils.php';
require_once __DIR__ . '/auth.php';
exigirAutenticacion();

try {
    $pdo = conectar();

    $stmt = $pdo->query(
        'SELECT id, nombre, descripcion, precio_base, horas_estimadas
         FROM servicios
         WHERE activo = 1
         ORDER BY nombre'
    );

    $servicios = $stmt->fetchAll();

    foreach ($servicios as &$servicio) {
        $servicio['id'] = (int) $servicio['id'];
        $servicio['precio_base'] = (float) $servicio['precio_base'];
        $servicio['horas_estimadas'] = (float) $servicio['horas_estimadas'];
    }
    unset($servicio);

    responder($servicios);

} catch (PDOException $e) {
    registrarError($e);
    responder(['error' => 'Error interno del servidor.'], 500);
}
