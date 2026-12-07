<?php

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/auth.php';

iniciarSesion();

if (empty($_SESSION['usuario'])) {
    responder([
        'autenticado' => false
    ]);
}

responder([
    'autenticado' => true,
    'usuario' => $_SESSION['usuario']
]);