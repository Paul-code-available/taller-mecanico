/* Llamadas a la API de Mecánicos e Inventario (fetch + JSON). Sin DOM. */

// Globales de app.js (script clásico): BASE, ErrorApi

async function pedir(ruta, opciones = {}) {
    const res = await fetch(BASE + ruta, opciones);
    const texto = await res.text();

    let cuerpo = null;
    if (texto) {
        try { cuerpo = JSON.parse(texto); } catch { cuerpo = null; }
    }

    // fetch NO falla con 404/422/500: hay que revisar res.ok
    if (!res.ok) {
        throw new ErrorApi(cuerpo?.error || `Error del servidor (${res.status}).`, res.status, cuerpo?.errores);
    }

    // 204 (DELETE) no trae cuerpo; cualquier otra respuesta debe ser JSON
    if (res.status !== 204 && cuerpo === null) {
        throw new ErrorApi('El servidor no devolvió JSON. ¿Está corriendo PHP (php -S localhost:8000)?', res.status);
    }

    return cuerpo;
}

const enviar = (metodo, ruta, datos) => pedir(ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos)
});

/* ---- Mecánicos ---- */
export const cargarMecanicos     = ()          => pedir('api/mecanicos.php');
export const crearMecanico       = datos       => enviar('POST', 'api/mecanicos.php', datos);
export const actualizarMecanico  = (id, datos) => enviar('PUT', `api/mecanicos.php?id=${id}`, datos);
export const eliminarMecanico    = id          => pedir(`api/mecanicos.php?id=${id}`, { method: 'DELETE' });

/* ---- Refacciones ---- */
export const cargarRefacciones    = ()          => pedir('api/refacciones.php');
export const crearRefaccion       = datos       => enviar('POST', 'api/refacciones.php', datos);
export const actualizarRefaccion  = (id, datos) => enviar('PUT', `api/refacciones.php?id=${id}`, datos);
export const eliminarRefaccion    = id          => pedir(`api/refacciones.php?id=${id}`, { method: 'DELETE' });

/* ---- Movimientos de inventario ---- */
export const cargarMovimientos    = ()    => pedir('api/movimientos.php');
export const registrarMovimiento  = datos => enviar('POST', 'api/movimientos.php', datos);
