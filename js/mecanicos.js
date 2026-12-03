import { cargarMecanicos, crearMecanico, actualizarMecanico, eliminarMecanico } from './api-taller.js';
import { validarMecanico, ESTADOS_MECANICO } from './validators.js';
import { limpiarErrores, marcarInvalidos, mostrarErroresNativos } from './ui.js';
import { crearFormularioModal } from './modal-form.js';
import {
    mostrarCargando, mostrarEstadoError, crearChips, coincide,
    iniciales, formatoTelefono, avisoExito, avisoError, confirmar
} from './ui.js';

// Globales de app.js (script clásico): $, el

const lista = $('#lista');
const modal = $('#modal-mecanico');
const form = $('#form-mecanico');
const titulo = $('#titulo-mecanico');
const botonSubmit = form.querySelector('[type="submit"]');

const CAMPOS = ['nombre', 'especialidad', 'telefono', 'email', 'estado'];
const CLASE_ESTADO = { 'Disponible': 'b-ok', 'Ocupado': 'b-on', 'Fuera de servicio': 'b-bad' };

let mecanicos = [];
let filtro = 'Todos';
let busqueda = '';
let listo = false;

// null = registrando; un id = editando
let editandoId = null;

const formulario = crearFormularioModal({
    modal,
    form,
    botonCerrar: $('#cerrar'),
    tituloDescartar: '¿Descartar el mecánico?',
    alReiniciar() {
        editandoId = null;
        titulo.textContent = 'Nuevo mecánico';
        botonSubmit.textContent = 'Guardar mecánico';
    }
});


/* ---------- Dibujar ---------- */

const estadistica = (numero, etiqueta) =>
    el('div', {}, el('strong', { text: String(numero) }), el('small', { text: etiqueta }));

function tarjeta(m) {
    return el('article', { class: 'card mec-card', 'aria-label': m.nombre },
        el('div', { class: 'mec-top' },
            el('span', { class: 'av', 'aria-hidden': 'true', text: iniciales(m.nombre) }),
            el('div', { class: 'mec-info' },
                el('h2', { class: 'mec-nombre', text: m.nombre }),
                el('p', { class: 'mec-esp', text: m.especialidad })
            ),
            el('span', { class: 'badge ' + (CLASE_ESTADO[m.estado] || ''), text: m.estado })
        ),
        el('div', { class: 'mec-stats' },
            estadistica(m.ordenes_activas, 'Activas'),
            estadistica(m.ordenes_completadas, 'Completadas'),
            estadistica(m.ordenes_semana, 'Esta semana')
        ),
        el('p', { class: 'mec-contacto' },
            el('a', { href: `tel:+52${m.telefono}`, text: formatoTelefono(m.telefono) }),
            el('a', { href: `mailto:${m.email}`, text: m.email })
        ),
        el('div', { class: 'mec-acciones' },
            el('button', { class: 'btn btn-sec btn-sm', type: 'button', 'data-accion': 'editar', 'data-id': m.id, text: 'Editar' }),
            el('button', { class: 'btn btn-sec btn-sm', type: 'button', 'data-accion': 'baja', 'data-id': m.id, text: 'Dar de baja' })
        )
    );
}

function dibujar() {
    if (!listo) return;

    const visibles = mecanicos.filter(m =>
        (filtro === 'Todos' || m.estado === filtro) &&
        coincide(m, ['nombre', 'especialidad', 'telefono', 'email', 'estado'], busqueda)
    );

    if (!visibles.length) {
        lista.replaceChildren(el('div', {
            class: 'state',
            text: mecanicos.length
                ? 'No hay mecánicos con ese filtro o búsqueda.'
                : 'Aún no hay mecánicos registrados. Usa «Nuevo mecánico».'
        }));
        return;
    }

    lista.replaceChildren(...visibles.map(tarjeta));
}

async function recargar({ conEsqueleto = true } = {}) {
    if (conEsqueleto) mostrarCargando(lista);

    try {
        mecanicos = await cargarMecanicos();
    } catch (err) {
        listo = false;
        mostrarEstadoError(lista, err, () => recargar());
        return;
    }

    listo = true;
    dibujar();
}


/* ---------- Eventos ---------- */

crearChips($('#chips'), ['Todos', ...ESTADOS_MECANICO], f => {
    filtro = f;
    dibujar();
});

$('#q').addEventListener('input', e => {
    busqueda = e.target.value.toLowerCase().trim();
    dibujar();
});

$('#nuevo').addEventListener('click', () => formulario.abrir());

// Delegación: un solo listener para todos los botones de las tarjetas
lista.addEventListener('click', e => {
    const boton = e.target.closest('[data-accion]');
    if (!boton) return;

    const mecanico = mecanicos.find(m => m.id === Number(boton.dataset.id));
    if (!mecanico) return;

    if (boton.dataset.accion === 'editar') editar(mecanico);
    else darDeBaja(mecanico);
});

function editar(mecanico) {
    CAMPOS.forEach(campo => { form.elements[campo].value = mecanico[campo]; });

    editandoId = mecanico.id;
    titulo.textContent = 'Editar mecánico';
    botonSubmit.textContent = 'Guardar cambios';

    formulario.marcarInicial();
    formulario.abrir();
}

async function darDeBaja(mecanico) {
    const ok = await confirmar({
        titulo: '¿Dar de baja a este mecánico?',
        texto: `${mecanico.nombre}. El registro se conservará, pero dejará de estar activo.`,
        textoConfirmar: 'Sí, dar de baja'
    });

    if (!ok) return;

    try {
        await eliminarMecanico(mecanico.id);
        await recargar({ conEsqueleto: false });
        avisoExito('Mecánico dado de baja', `${mecanico.nombre} ya no está activo.`);
    } catch (err) {
        avisoError('No se pudo dar de baja', err.message);   // p. ej. 409: tiene órdenes activas
    }
}

form.addEventListener('submit', async e => {
    e.preventDefault();

    // 1. Limpiar errores anteriores  2. Leer datos  3. Validar  4. Marcar campos inválidos
    limpiarErrores(form);
    const datos = Object.fromEntries(new FormData(form));
    marcarInvalidos(form, validarMecanico(datos));

    // 5. Comprobar formulario
    if (!form.checkValidity()) {
        mostrarErroresNativos(form);
        return;
    }

    const editando = editandoId !== null;

    try {
        const guardado = editando
            ? await actualizarMecanico(editandoId, datos)
            : await crearMecanico(datos);

        formulario.cerrar();
        await recargar({ conEsqueleto: false });
        avisoExito(editando ? 'Mecánico actualizado' : 'Mecánico registrado', guardado.nombre);

    } catch (err) {
        // El servidor rechazó los datos (422): se muestran junto a cada campo y no se pierde nada
        if (err.estado === 422) {
            marcarInvalidos(form, err.errores);
            mostrarErroresNativos(form);
            return;
        }

        await formulario.avisarFuera({ icon: 'error', title: 'No se pudo guardar el mecánico', text: err.message });
        formulario.abrir();
    }
});

recargar();
