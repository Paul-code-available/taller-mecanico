<?php
// Configuración y control de sesiones.

function iniciarSesion(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Lax'
    ]);

    session_start();
}

// Comprueba que el usuario haya iniciado sesión.
function exigirAutenticacion(): void
{
    iniciarSesion();

    if (empty($_SESSION['usuario'])) {
        http_response_code(401);
        header('Content-Type: application/json; charset=utf-8');

        echo json_encode([
            'error' => 'Debes iniciar sesión.'
        ]);

        exit;
    }
}