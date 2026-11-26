<?php
// Conexión a MariaDB con PDO.

function conectar(): PDO
{
    static $pdo = null;   // persiste entre llamadas: una sola conexión por petición
    if ($pdo !== null) return $pdo;

    $c = require __DIR__ . '/config.php';

    $dsn = "mysql:host={$c['host']};port={$c['port']};dbname={$c['dbname']};charset={$c['charset']}";

    $pdo = new PDO($dsn, $c['user'], $c['pass'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,  // los errores lanzan excepción
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,        // filas como arreglos asociativos
        PDO::ATTR_EMULATE_PREPARES   => false,                   // consultas preparadas reales
    ]);

    return $pdo;
}