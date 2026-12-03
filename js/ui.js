/* Funciones de interfaz: muestran y limpian errores. Sin reglas de negocio. */

export function limpiarError(form, nombre) {

    const span = form.querySelector(`[data-error-para="${nombre}"]`);
    const campo = form.elements[nombre];

    if (span) span.textContent = "";

    if (campo) {
        campo.classList.remove("invalido");
        campo.removeAttribute("aria-invalid");
        campo.setCustomValidity("");
    }
}


export function limpiarErrores(form) {

    [...form.elements]
        .filter(campo => campo.name)
        .forEach(campo => limpiarError(form, campo.name));
}


/* Registra en cada campo el mensaje devuelto por validators.js */
export function marcarInvalidos(form, errores) {

    Object.entries(errores).forEach(([nombre, mensaje]) => {
        form.elements[nombre]?.setCustomValidity(mensaje);
    });
}


export function mostrarError(form, nombre, mensaje) {

    const span = form.querySelector(`[data-error-para="${nombre}"]`);
    const campo = form.elements[nombre];

    if (span) span.textContent = mensaje;

    if (campo) {
        campo.classList.add("invalido");
        campo.setAttribute("aria-invalid", "true");
    }
}


export function mostrarErroresNativos(form) {

    const invalidos = [...form.elements]
        .filter(campo => campo.name && !campo.checkValidity());

    invalidos.forEach(campo => {
        mostrarError(form, campo.name, campo.validationMessage);
    });

    invalidos[0]?.focus();
}

/* Funciones de interfaz compartidas por Mecánicos e Inventario. Sin reglas de negocio. */

// Globales de app.js (script clásico): el, Swal, swalTema

export function mostrarCargando(host) {
    host.replaceChildren(
        el('div', { class: 'skl', role: 'status', 'aria-live': 'polite' },
            el('span', { style: 'color:var(--muted)', text: 'Cargando datos…' }),
            Array.from({ length: 4 }, () => el('div', { class: 'sk' }))
        )
    );
}

export function mostrarEstadoError(host, err, reintentar) {
    const mensaje = err instanceof TypeError ? 'No hay conexión con el servidor.' : err.message;

    host.replaceChildren(
        el('div', { class: 'state err' },
            el('strong', { text: 'No se pudieron cargar los datos.' }),
            el('span', { text: mensaje }),
            el('button', { class: 'btn', type: 'button', text: 'Reintentar', onclick: reintentar })
        )
    );
}

/* Grupo de chips de filtro. Devuelve una función que da el chip activo. */
export function crearChips(host, opciones, alCambiar) {
    let actual = opciones[0];

    host.replaceChildren(...opciones.map(o =>
        el('button', { class: 'chip' + (o === actual ? ' on' : ''), type: 'button', text: o, 'aria-pressed': String(o === actual) })
    ));

    host.addEventListener('click', e => {
        const chip = e.target.closest('.chip');
        if (!chip) return;

        actual = chip.textContent;

        host.querySelectorAll('.chip').forEach(c => {
            const activo = c === chip;
            c.classList.toggle('on', activo);
            c.setAttribute('aria-pressed', String(activo));
        });

        alCambiar(actual);
    });

    return () => actual;
}

/* ¿Alguno de los campos del objeto contiene el texto buscado? */
export const coincide = (objeto, campos, busqueda) =>
    !busqueda || campos.map(c => objeto[c]).join(' ').toLowerCase().includes(busqueda);

export const iniciales = nombre =>
    nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');

export const formatoTelefono = tel =>
    /^\d{10}$/.test(tel) ? tel.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3') : tel;

export const formatoFecha = fecha =>
    new Date(fecha.replace(' ', 'T')).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

export function avisoExito(titulo, texto) {
    Swal.fire({ ...swalTema(), icon: 'success', title: titulo, text: texto, timer: 2400, showConfirmButton: false });
}

export function avisoError(titulo, texto) {
    return Swal.fire({ ...swalTema(), icon: 'error', title: titulo, text: texto });
}

export async function confirmar({ titulo, texto, textoConfirmar }) {
    const { isConfirmed } = await Swal.fire({
        ...swalTema(),
        icon: 'warning',
        title: titulo,
        text: texto,
        showCancelButton: true,
        confirmButtonText: textoConfirmar,
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    });

    return isConfirmed;
}
