<?php
// Utilidades compartidas por la API.

ini_set('display_errors', '0'); // un warning de PHP impreso rompería el JSON

function responder($datos, int $codigo = 200): void
{
    http_response_code($codigo);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}