/* Reglas de validación. No toca el DOM: recibe datos y devuelve { campo: mensaje }. */

const SOLO_LETRAS = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'-]+$/;
const texto = v => (v ?? "").trim();

/* Fecha local de hoy en formato YYYY-MM-DD (compatible con <input type="date">) */
export function fechaHoy() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
}

export function validarOrden(datos) {

    const errores = {};

    // Cliente
    const cliente = texto(datos.cliente);
    if (!cliente) errores.cliente = "Escribe el nombre del cliente.";
    else if (cliente.length < 3) errores.cliente = "El nombre debe tener al menos 3 caracteres.";
    else if (cliente.length > 60) errores.cliente = "El nombre no puede superar 60 caracteres.";
    else if (!SOLO_LETRAS.test(cliente)) errores.cliente = "Usa solo letras, espacios, puntos, guiones o apóstrofes.";

    // Vehículo (regla personalizada: debe incluir un año válido)
    const vehiculo = texto(datos.vehiculo);
    const anio = vehiculo.match(/\b(19[89]\d|20\d{2})\b/);
    if (!vehiculo) errores.vehiculo = "Escribe el vehículo.";
    else if (vehiculo.length < 3) errores.vehiculo = "Describe el vehículo con al menos 3 caracteres.";
    else if (vehiculo.length > 40) errores.vehiculo = "El vehículo no puede superar 40 caracteres.";
    else if (!anio || Number(anio[1]) > new Date().getFullYear() + 1)
        errores.vehiculo = "Incluye el año del vehículo (ej. Nissan Versa 2019).";

    // Selectores obligatorios
    if (!texto(datos.servicio)) errores.servicio = "Selecciona un servicio.";
    if (!texto(datos.mecanico)) errores.mecanico = "Selecciona un mecánico.";
    if (!texto(datos.estado)) errores.estado = "Selecciona un estado.";

    // Fecha de ingreso (regla personalizada: no puede ser futura)
    const fecha = texto(datos.fecha);
    if (!fecha) errores.fecha = "Selecciona la fecha de ingreso.";
    else if (fecha > fechaHoy()) errores.fecha = "La fecha de ingreso no puede ser futura.";

    // Total
    const raw = texto(datos.total);
    const n = Number(raw);
    if (!raw) errores.total = "Escribe el total estimado.";
    else if (!Number.isFinite(n)) errores.total = "Ingresa un monto válido.";
    else if (n < 1) errores.total = "El total debe ser de al menos $1.00.";
    else if (n > 999999) errores.total = "El total no puede superar $999,999.";
    else if (!/^\d+(\.\d{1,2})?$/.test(raw)) errores.total = "Usa máximo dos decimales.";

    return errores;
}

export function validarVehiculo(datos, placasExistentes = []) {

    const errores = {};

    // Placa (regla personalizada: no puede repetirse)
    const placa = texto(datos.placa).toUpperCase();
    if (!placa) errores.placa = "Escribe la placa.";
    else if (placa.length < 5 || placa.length > 10) errores.placa = "La placa debe tener entre 5 y 10 caracteres.";
    else if (!/^[A-Z0-9]+(-[A-Z0-9]+){0,2}$/.test(placa)) errores.placa = "Usa solo letras, números y guiones (ej. BCS-421-A).";
    else if (placasExistentes.some(p => p.toUpperCase() === placa)) errores.placa = "Ya existe un vehículo con esa placa.";

    // Marca y modelo
    const vehiculo = texto(datos.vehiculo);
    if (!vehiculo) errores.vehiculo = "Escribe la marca y el modelo.";
    else if (vehiculo.length < 3) errores.vehiculo = "Debe tener al menos 3 caracteres.";
    else if (vehiculo.length > 40) errores.vehiculo = "No puede superar 40 caracteres.";
    else if (!/^[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ .-]+$/.test(vehiculo)) errores.vehiculo = "Usa solo letras, números, espacios, puntos o guiones.";

    // Año
    const maxAnio = new Date().getFullYear() + 1;
    const rawAnio = texto(datos.anio);
    if (!rawAnio) errores.anio = "Escribe el año.";
    else if (!/^\d{4}$/.test(rawAnio)) errores.anio = "El año debe tener 4 dígitos.";
    else if (Number(rawAnio) < 1980 || Number(rawAnio) > maxAnio) errores.anio = `El año debe estar entre 1980 y ${maxAnio}.`;

    // Cliente
    const cliente = texto(datos.cliente);
    if (!cliente) errores.cliente = "Escribe el nombre del cliente.";
    else if (cliente.length < 3) errores.cliente = "El nombre debe tener al menos 3 caracteres.";
    else if (cliente.length > 60) errores.cliente = "El nombre no puede superar 60 caracteres.";
    else if (!SOLO_LETRAS.test(cliente)) errores.cliente = "Usa solo letras, espacios, puntos, guiones o apóstrofes.";

    // Estado
    if (!texto(datos.estado)) errores.estado = "Selecciona un estado.";

    return errores;
}



/* Reglas de validación de Mecánicos e Inventario.
No toca el DOM: recibe datos y devuelve { campo: mensaje }.
   Espejo de las reglas de api/*.php (el servidor valida otra vez). */

export const ESTADOS_MECANICO = ['Disponible', 'Ocupado', 'Fuera de servicio'];
export const CATEGORIAS = ['Lubricantes', 'Filtros', 'Frenos', 'Encendido', 'Motor', 'Suspensión', 'Eléctrico', 'Diagnóstico'];
export const UNIDADES = ['pza', 'litro', 'juego', 'kit', 'metro'];
export const TIPOS_MOVIMIENTO = ['Entrada', 'Salida', 'Ajuste'];

const STOCK_MAXIMO = 999999;
const PRECIO_MAXIMO = 999999.99;

const NOMBRE_PERSONA = /^[\p{L} .'\-]+$/u;
const ESPECIALIDAD = /^[\p{L}0-9 .,'\/&\-]+$/u;
const TEXTO_PRODUCTO = /^[\p{L}0-9 .,'"()\/&\-]+$/u;
const IMPORTE = /^\d+(\.\d{1,2})?$/;


export function validarMecanico(datos) {
    const errores = {};

    const nombre = texto(datos.nombre);
    if (!nombre) errores.nombre = 'Escribe el nombre del mecánico.';
    else if (nombre.length < 3) errores.nombre = 'El nombre debe tener al menos 3 caracteres.';
    else if (nombre.length > 60) errores.nombre = 'El nombre no puede superar 60 caracteres.';
    else if (!NOMBRE_PERSONA.test(nombre)) errores.nombre = 'Usa solo letras, espacios, puntos, guiones o apóstrofes.';

    const especialidad = texto(datos.especialidad);
    if (!especialidad) errores.especialidad = 'Escribe la especialidad.';
    else if (especialidad.length < 3) errores.especialidad = 'Debe tener al menos 3 caracteres.';
    else if (especialidad.length > 60) errores.especialidad = 'No puede superar 60 caracteres.';
    else if (!ESPECIALIDAD.test(especialidad)) errores.especialidad = 'Usa letras, números, espacios y . , / & -';

    const telefono = texto(datos.telefono).replace(/[\s\-().]/g, '');
    if (!telefono) errores.telefono = 'Escribe el teléfono.';
    else if (!/^\d{10}$/.test(telefono)) errores.telefono = 'El teléfono debe tener 10 dígitos (ej. 613 155 6681).';

    const email = texto(datos.email);
    if (!email) errores.email = 'Escribe el correo electrónico.';
    else if (email.length > 100) errores.email = 'El correo no puede superar 100 caracteres.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errores.email = 'Escribe un correo válido (ej. mecanico@taller.mx).';

    if (!ESTADOS_MECANICO.includes(datos.estado)) errores.estado = 'Selecciona un estado.';

    return errores;
}


/* editando: al editar no se pide el stock (solo cambia con movimientos) */
export function validarRefaccion(datos, { editando = false } = {}) {
    const errores = {};

    const codigo = texto(datos.codigo).toUpperCase();
    if (!codigo) errores.codigo = 'Escribe el código.';
    else if (!/^[A-Z0-9]{2,6}-\d{3,4}$/.test(codigo)) errores.codigo = 'Formato: LUB-001 (letras, guion y 3 o 4 dígitos).';

    const nombre = texto(datos.nombre);
    if (!nombre) errores.nombre = 'Escribe el nombre de la refacción.';
    else if (nombre.length < 3) errores.nombre = 'Debe tener al menos 3 caracteres.';
    else if (nombre.length > 80) errores.nombre = 'No puede superar 80 caracteres.';
    else if (!TEXTO_PRODUCTO.test(nombre)) errores.nombre = 'Usa letras, números, espacios y . , ( ) / & -';

    if (!CATEGORIAS.includes(datos.categoria)) errores.categoria = 'Selecciona una categoría.';

    const proveedor = texto(datos.proveedor);
    if (!proveedor) errores.proveedor = 'Escribe el proveedor.';
    else if (proveedor.length < 2) errores.proveedor = 'Debe tener al menos 2 caracteres.';
    else if (proveedor.length > 60) errores.proveedor = 'No puede superar 60 caracteres.';
    else if (!TEXTO_PRODUCTO.test(proveedor)) errores.proveedor = 'Contiene caracteres no permitidos.';

    if (!UNIDADES.includes(datos.unidad)) errores.unidad = 'Selecciona una unidad.';

    const campos = editando ? ['stock_minimo'] : ['stock', 'stock_minimo'];
    for (const campo of campos) {
        const raw = texto(datos[campo]);
        if (!raw) errores[campo] = 'Escribe un número (puede ser 0).';
        else if (!/^\d+$/.test(raw)) errores[campo] = 'Debe ser un número entero, sin decimales.';
        else if (Number(raw) > STOCK_MAXIMO) errores[campo] = `No puede superar ${STOCK_MAXIMO}.`;
    }

    for (const campo of ['precio_compra', 'precio_venta']) {
        const raw = texto(datos[campo]);
        if (!raw) errores[campo] = 'Escribe el importe.';
        else if (!IMPORTE.test(raw)) errores[campo] = 'Importe inválido (máximo dos decimales).';
        else if (Number(raw) <= 0) errores[campo] = 'Debe ser mayor a $0.00.';
        else if (Number(raw) > PRECIO_MAXIMO) errores[campo] = 'El importe es demasiado alto.';
    }

    if (!errores.precio_compra && !errores.precio_venta
        && Number(datos.precio_venta) < Number(datos.precio_compra)) {
        errores.precio_venta = 'El precio de venta no puede ser menor al de compra.';
    }

    return errores;
}


/* refacciones: lista actual, para comprobar que existe y que la salida no excede el stock */
export function validarMovimiento(datos, refacciones = []) {
    const errores = {};

    const refaccion = refacciones.find(r => String(r.id) === texto(datos.refaccion_id));
    if (!refaccion) errores.refaccion_id = 'Selecciona una refacción.';

    if (!TIPOS_MOVIMIENTO.includes(datos.tipo)) errores.tipo = 'Selecciona el tipo de movimiento.';

    // En un Ajuste la cantidad es el stock real contado, y 0 es válido
    const minimo = datos.tipo === 'Ajuste' ? 0 : 1;
    const raw = texto(datos.cantidad);
    if (!raw) errores.cantidad = 'Escribe la cantidad.';
    else if (!/^\d+$/.test(raw)) errores.cantidad = 'Debe ser un número entero, sin decimales.';
    else if (Number(raw) < minimo) errores.cantidad = `Debe ser al menos ${minimo}.`;
    else if (Number(raw) > STOCK_MAXIMO) errores.cantidad = `No puede superar ${STOCK_MAXIMO}.`;
    else if (datos.tipo === 'Salida' && refaccion && Number(raw) > refaccion.stock) {
        errores.cantidad = `Solo hay ${refaccion.stock} ${refaccion.unidad} en existencia.`;
    }

    const motivo = texto(datos.motivo);
    if (!motivo) errores.motivo = 'Escribe el motivo del movimiento.';
    else if (motivo.length < 3) errores.motivo = 'El motivo debe tener al menos 3 caracteres.';
    else if (motivo.length > 120) errores.motivo = 'El motivo no puede superar 120 caracteres.';

    return errores;
}
