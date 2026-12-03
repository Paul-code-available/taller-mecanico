import {
    cargarRefacciones, crearRefaccion, actualizarRefaccion, eliminarRefaccion,
    cargarMovimientos, registrarMovimiento
} from './api-taller.js';
import {
    validarRefaccion, validarMovimiento, CATEGORIAS, TIPOS_MOVIMIENTO
} from './validators.js';
import { limpiarErrores, marcarInvalidos, mostrarErroresNativos } from './ui.js';
import { crearFormularioModal } from './modal-form.js';
import {
    mostrarCargando, mostrarEstadoError, crearChips, coincide,
    formatoFecha, avisoExito, avisoError, confirmar
} from './ui.js';

// Globales de app.js (script clasico): $, el, money, table

const kpis = $('#kpis');
const hostRefacciones = $('#tbl');
const hostMovimientos = $('#tbl-mov');

const CLASE_ESTADO = { 'Disponible': 'b-ok', 'Stock bajo': 'b-warn', 'Agotado': 'b-bad' };
const CLASE_TIPO = { 'Entrada': 'b-ok', 'Salida': 'b-on', 'Ajuste': '' };
const SIGNO_TIPO = { 'Entrada': '+', 'Salida': '−', 'Ajuste': '=' };

let refacciones = [];
let movimientos = [];
let listo = false;

let filtroEstado = 'Todos';
let filtroCategoria = 'Todas';
let filtroTipo = 'Todos';
let busqueda = '';


/* ---------- Tablas ---------- */

const boton = (accion, id, texto) =>
    el('button', { class: 'btn btn-sec btn-sm', type: 'button', 'data-accion': accion, 'data-id': id, text: texto });

/* Columnas: [encabezado, render(fila) -> texto o nodo, clase] */
const COLUMNAS_REFACCIONES = [
    ['Código', r => r.codigo, 'id'],
    ['Refacción', r => el('strong', { text: r.nombre })],
    ['Categoría', r => r.categoria],
    ['Proveedor', r => r.proveedor],
    ['Stock', r => el('span', { class: 'stock' }, String(r.stock), el('small', { text: r.unidad }))],
    ['Mín.', r => r.stock_minimo],
    ['P. compra', r => money(r.precio_compra), 'r'],
    ['P. venta', r => el('strong', { text: money(r.precio_venta) }), 'r'],
    ['Estado', r => el('span', { class: 'badge ' + CLASE_ESTADO[r.estado], text: r.estado })],
    ['Acciones', r => el('div', { class: 'acciones-fila' }, boton('editar', r.id, 'Editar'), boton('baja', r.id, 'Dar de baja'))]
];

const COLUMNAS_MOVIMIENTOS = [
    ['Fecha', m => formatoFecha(m.creado)],
    ['Código', m => m.codigo, 'id'],
    ['Refacción', m => m.refaccion],
    ['Tipo', m => el('span', { class: 'badge ' + CLASE_TIPO[m.tipo], text: m.tipo })],
    ['Cantidad', m => `${SIGNO_TIPO[m.tipo]}${m.cantidad}`, 'r'],
    ['Stock', m => `${m.stock_anterior} → ${m.stock_resultante}`],
    ['Motivo', m => m.motivo]
];

function dibujarKpis() {
    const bajos = refacciones.filter(r => r.estado === 'Stock bajo').length;
    const agotados = refacciones.filter(r => r.estado === 'Agotado').length;
    const valor = Math.round(refacciones.reduce((s, r) => s + r.stock * r.precio_compra, 0) * 100) / 100;

    const tarjetas = [
        ['Total productos', refacciones.length, 'Refacciones activas', ''],
        ['Valor inventario', money(valor), 'A precio de compra', ''],
        ['Stock bajo', bajos, 'Requieren reorden', bajos ? 'alert' : ''],
        ['Agotados', agotados, 'Sin existencia', agotados ? 'alert' : '']
    ];

    kpis.replaceChildren(...tarjetas.map(([titulo, valorTarjeta, nota, extra]) =>
        el('div', { class: 'card kpi ' + extra },
            el('small', { text: titulo }),
            el('strong', { text: String(valorTarjeta) }),
            el('small', { class: 'nota-kpi', text: nota })
        )
    ));
}

function dibujar() {
    if (!listo) return;

    dibujarKpis();

    table(hostRefacciones, COLUMNAS_REFACCIONES, refacciones.filter(r =>
        (filtroEstado === 'Todos' || r.estado === filtroEstado) &&
        (filtroCategoria === 'Todas' || r.categoria === filtroCategoria) &&
        coincide(r, ['codigo', 'nombre', 'proveedor', 'categoria'], busqueda)
    ));

    table(hostMovimientos, COLUMNAS_MOVIMIENTOS, movimientos.filter(m =>
        (filtroTipo === 'Todos' || m.tipo === filtroTipo) &&
        coincide(m, ['codigo', 'refaccion', 'motivo'], busqueda)
    ));
}

async function recargar({ conEsqueleto = true } = {}) {
    if (conEsqueleto) {
        mostrarCargando(hostRefacciones);
        mostrarCargando(hostMovimientos);
        kpis.replaceChildren(el('div', { class: 'card state', style: 'grid-column:1/-1', role: 'status', text: 'Cargando indicadores…' }));
    }

    try {
        [refacciones, movimientos] = await Promise.all([cargarRefacciones(), cargarMovimientos()]);
    } catch (err) {
        listo = false;
        mostrarEstadoError(hostRefacciones, err, () => recargar());
        mostrarEstadoError(hostMovimientos, err, () => recargar());
        kpis.replaceChildren(el('div', { class: 'card state err', style: 'grid-column:1/-1', text: 'No se pudieron cargar los indicadores.' }));
        return;
    }

    listo = true;
    dibujar();
}


/* ---------- Pestañas y filtros ---------- */

function seleccionarTab(nombre) {
    document.querySelectorAll('.tab').forEach(t => {
        t.setAttribute('aria-selected', String(t.dataset.tab === nombre));
    });

    $('#panel-refacciones').hidden = nombre !== 'refacciones';
    $('#panel-movimientos').hidden = nombre !== 'movimientos';

    const panel = $('#panel-' + nombre);
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('#tabs').addEventListener('click', e => {
    const tab = e.target.closest('[data-tab]');
    if (tab) seleccionarTab(tab.dataset.tab);
});

crearChips($('#chips-estado'), ['Todos', 'Disponible', 'Stock bajo', 'Agotado'], f => { filtroEstado = f; dibujar(); });
crearChips($('#chips-cat'), ['Todas', ...CATEGORIAS], f => { filtroCategoria = f; dibujar(); });
crearChips($('#chips-tipo'), ['Todos', ...TIPOS_MOVIMIENTO], f => { filtroTipo = f; dibujar(); });

$('#q').addEventListener('input', e => {
    busqueda = e.target.value.toLowerCase().trim();
    dibujar();
});


/* ---------- Formulario refacción ---------- */

const modalRef = $('#modal-refaccion');
const formRef = $('#form-refaccion');
const tituloRef = $('#titulo-refaccion');
const submitRef = formRef.querySelector('[type="submit"]');

const CAMPOS_REF = ['codigo', 'nombre', 'categoria', 'proveedor', 'unidad', 'stock', 'stock_minimo', 'precio_compra', 'precio_venta'];

let editandoRefId = null;   // null = registrando; un id = editando

const formularioRef = crearFormularioModal({
    modal: modalRef,
    form: formRef,
    botonCerrar: $('#cerrar-refaccion'),
    tituloDescartar: '¿Descartar la refacción?',
    alReiniciar() {
        editandoRefId = null;
        tituloRef.textContent = 'Nueva refacción';
        submitRef.textContent = 'Guardar refacción';
        formRef.elements.stock.disabled = false;   // al editar, el stock solo cambia con movimientos
        $('#ayuda-stock').textContent = '';
    }
});

$('#nueva-refaccion').addEventListener('click', () => formularioRef.abrir());

function editarRefaccion(r) {
    CAMPOS_REF.forEach(campo => { formRef.elements[campo].value = r[campo]; });

    formRef.elements.stock.disabled = true;
    $('#ayuda-stock').textContent = 'Para cambiar el stock usa «Registrar movimiento».';

    editandoRefId = r.id;
    tituloRef.textContent = 'Editar refacción';
    submitRef.textContent = 'Guardar cambios';

    formularioRef.marcarInicial();
    formularioRef.abrir();
}

async function darDeBajaRefaccion(r) {
    const ok = await confirmar({
        titulo: '¿Dar de baja esta refacción?',
        texto: `${r.codigo} · ${r.nombre}. El historial de movimientos se conservará.`,
        textoConfirmar: 'Sí, dar de baja'
    });

    if (!ok) return;

    try {
        await eliminarRefaccion(r.id);
        await recargar({ conEsqueleto: false });
        avisoExito('Refacción dada de baja', `${r.codigo} ya no está activa.`);
    } catch (err) {
        avisoError('No se pudo dar de baja', err.message); 
    }
}

hostRefacciones.addEventListener('click', e => {
    const btn = e.target.closest('[data-accion]');
    if (!btn) return;

    const refaccion = refacciones.find(r => r.id === Number(btn.dataset.id));
    if (!refaccion) return;

    if (btn.dataset.accion === 'editar') editarRefaccion(refaccion);
    else darDeBajaRefaccion(refaccion);
});

formRef.addEventListener('submit', async e => {
    e.preventDefault();

    limpiarErrores(formRef);
    const datos = Object.fromEntries(new FormData(formRef));   // el stock deshabilitado no viaja
    const editando = editandoRefId !== null;

    marcarInvalidos(formRef, validarRefaccion(datos, { editando }));

    if (!formRef.checkValidity()) {
        mostrarErroresNativos(formRef);
        return;
    }

    const payload = {
        codigo: datos.codigo.trim().toUpperCase(),
        nombre: datos.nombre.trim(),
        categoria: datos.categoria,
        proveedor: datos.proveedor.trim(),
        unidad: datos.unidad,
        stock: Number(datos.stock ?? 0),
        stock_minimo: Number(datos.stock_minimo),
        precio_compra: Number(datos.precio_compra),
        precio_venta: Number(datos.precio_venta)
    };

    try {
        const guardada = editando
            ? await actualizarRefaccion(editandoRefId, payload)
            : await crearRefaccion(payload);

        formularioRef.cerrar();
        await recargar({ conEsqueleto: false });
        avisoExito(editando ? 'Refacción actualizada' : 'Refacción registrada', `${guardada.codigo} · ${guardada.nombre}`);

    } catch (err) {
        if (err.estado === 422) {
            marcarInvalidos(formRef, err.errores);
            mostrarErroresNativos(formRef);
            return;
        }

        await formularioRef.avisarFuera({ icon: 'error', title: 'No se pudo guardar la refacción', text: err.message });
        formularioRef.abrir();
    }
});


/* ---------- Formulario movimiento ---------- */

const modalMov = $('#modal-movimiento');
const formMov = $('#form-movimiento');
const selectRefaccion = formMov.elements.refaccion_id;

const AYUDA_TIPO = {
    'Entrada': 'Suma la cantidad al stock (compra o devolución).',
    'Salida': 'Resta la cantidad del stock (uso en una orden, merma). No puede exceder la existencia.',
    'Ajuste': 'La cantidad es el stock real contado: reemplaza al stock actual.'
};

function actualizarTipo() {
    const tipo = formMov.elements.tipo.value;
    const ajuste = tipo === 'Ajuste';

    $('#etiqueta-cantidad').textContent = ajuste ? 'Stock contado' : 'Cantidad';
    $('#ayuda-tipo').textContent = AYUDA_TIPO[tipo] ?? '';
    formMov.elements.cantidad.min = ajuste ? 0 : 1;
}

const formularioMov = crearFormularioModal({
    modal: modalMov,
    form: formMov,
    botonCerrar: $('#cerrar-movimiento'),
    tituloDescartar: '¿Descartar el movimiento?',
    alReiniciar: actualizarTipo
});

formMov.elements.tipo.addEventListener('change', actualizarTipo);

function abrirMovimiento() {
    selectRefaccion.replaceChildren(
        el('option', { value: '', text: 'Selecciona una refacción' }),
        ...refacciones.map(r => el('option', { value: r.id, text: `${r.codigo} — ${r.nombre} (${r.stock} ${r.unidad})` }))
    );

    formularioMov.marcarInicial();
    formularioMov.abrir();
}

$('#nuevo-movimiento').addEventListener('click', abrirMovimiento);

formMov.addEventListener('submit', async e => {
    e.preventDefault();

    limpiarErrores(formMov);
    const datos = Object.fromEntries(new FormData(formMov));
    marcarInvalidos(formMov, validarMovimiento(datos, refacciones));

    if (!formMov.checkValidity()) {
        mostrarErroresNativos(formMov);
        return;
    }

    try {
        const mov = await registrarMovimiento({
            refaccion_id: Number(datos.refaccion_id),
            tipo: datos.tipo,
            cantidad: Number(datos.cantidad),
            motivo: datos.motivo.trim()
        });

        formularioMov.cerrar();
        await recargar({ conEsqueleto: false });
        avisoExito('Movimiento registrado', `${mov.codigo} · ${mov.tipo} de ${mov.cantidad}. Stock: ${mov.stock_anterior} → ${mov.stock_resultante}`);

    } catch (err) {
        if (err.estado === 422) {
            marcarInvalidos(formMov, err.errores);
            mostrarErroresNativos(formMov);
            return;
        }

        await formularioMov.avisarFuera({ icon: 'error', title: 'No se pudo registrar el movimiento', text: err.message });
        formularioMov.abrir();
    }
});

recargar();
