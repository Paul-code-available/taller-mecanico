const $ = s => document.querySelector(s);

const money = n => n.toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN'
});

/* Crea elementos con la API del DOM. Los textos se insertan como nodos de texto
   (nunca como HTML), así que el contenido del usuario no puede inyectar código. */
function el(tag, props = {}, ...hijos) {
    const e = document.createElement(tag);

    for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;

        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
    }

    e.append(...hijos.flat().filter(h => h != null && h !== false));
    return e;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function icono(formas) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');

    formas.forEach(([tag, attrs]) => {
        const n = document.createElementNS(SVG_NS, tag);
        Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
        svg.append(n);
    });

    return svg;
}

const BADGE = {
    'En proceso': 'b-on',
    'En taller': 'b-on',
    'Completada': 'b-ok',
    'Entregado': 'b-ok',
    'Retrasada': 'b-bad',
    'Cancelada': 'b-bad'
};

const badge = s => el('span', { class: 'badge ' + (BADGE[s] || ''), text: s });

const page = document.body.dataset.page;
const inPages = location.pathname.includes('/pages/');
const BASE = inPages ? '../' : '';

async function obtenerSesion() {
    try {
        const respuesta = await fetch(BASE + 'api/sesion.php');
        const datos = await respuesta.json();

        if (!respuesta.ok || !datos.autenticado) {
            window.location.href = BASE + 'pages/login.html';
            return null;
        }

        return datos.usuario;

    } catch (error) {
        console.error('Error al comprobar la sesión:', error);
        window.location.href = BASE + 'pages/login.html';
        return null;
    }
}

/* ===== Datos: fetch (JSON) + localStorage ===== */
async function cargarJSON(ruta) {
    const res = await fetch(BASE + ruta);

    if (!res.ok) throw new Error(`No se pudo leer ${ruta} (error ${res.status}).`);

    return res.json();
}

const LS = {
    leer(clave, porDefecto = []) {
        try {
            return JSON.parse(localStorage.getItem(clave)) ?? porDefecto;
        } catch (e) {
            return porDefecto;
        }
    },

    guardar(clave, valor) {
        try {
            localStorage.setItem(clave, JSON.stringify(valor));
            return true;
        } catch (e) {
            return false;
        }
    }
};

const KEY_ORDENES = 'ordenes_nuevas';

/* ===== Vehículos: API PHP (api/vehiculos.php) ===== */
class ErrorApi extends Error {
    constructor(mensaje, estado, errores = {}) {
        super(mensaje);
        this.estado = estado;     // código HTTP
        this.errores = errores;   // errores por campo (422)
    }
}

const cargarVehiculos = () => cargarJSON('api/vehiculos.php');
const cargarOrdenes = () => cargarJSON('api/ordenes.php');
const cargarClientes = () => cargarJSON('api/clientes.php');
const cargarMecanicos = () => cargarJSON('api/mecanicos.php');
const cargarServicios = () => cargarJSON('api/servicios.php');

/* Agrega las opciones recibidas de la API a un select. */
function llenarSelect(select, registros, texto, placeholder) {
    select.replaceChildren(new Option(placeholder, ''));

    registros.forEach(registro => {
        select.add(new Option(texto(registro), registro.id));
    });
}

/* Carga los datos necesarios para crear una orden. */
async function cargarCatalogosOrden() {
    const cliente = $('#cliente_id');
    const vehiculo = $('#vehiculo_id');
    const servicio = $('#servicio_id');
    const mecanico = $('#mecanico_id');
    const total = $('#total');

    if (!cliente || !vehiculo || !servicio || !mecanico || !total) return;

    try {
        const [clientes, vehiculos, servicios, mecanicos] = await Promise.all([
            cargarClientes(),
            cargarVehiculos(),
            cargarServicios(),
            cargarMecanicos()
        ]);

        // Clientes
        llenarSelect(
            cliente,
            clientes,
            c => c.nombre,
            'Selecciona un cliente…'
        );

        // Vehículos: inicialmente no se muestra ninguno.
        vehiculo.replaceChildren(
            new Option('Primero selecciona un cliente…', '')
        );
        vehiculo.disabled = true;

        // Servicios activos
        llenarSelect(
            servicio,
            servicios,
            s => `${s.nombre} — ${money(Number(s.precio_base))}`,
            'Selecciona un servicio…'
        );

        // Solo mecánicos disponibles
        llenarSelect(
            mecanico,
            mecanicos.filter(m => m.estado === 'Disponible'),
            m => m.nombre,
            'Selecciona un mecánico…'
        );

        // Al seleccionar un cliente, filtrar sus vehículos.
        cliente.addEventListener('change', () => {
            const clienteId = cliente.value;

            const propios = vehiculos.filter(
                v => String(v.cliente_id) === clienteId
            );

            llenarSelect(
                vehiculo,
                propios,
                v => `${v.vehiculo} ${v.anio} — ${v.placa}`,
                propios.length
                    ? 'Selecciona un vehículo…'
                    : 'Este cliente no tiene vehículos'
            );

            vehiculo.disabled = propios.length === 0;
        });

        // Al seleccionar un servicio, proponer su precio base.
        servicio.addEventListener('change', () => {
            const seleccionado = servicios.find(
                s => String(s.id) === servicio.value
            );

            total.value = seleccionado
                ? Number(seleccionado.precio_base).toFixed(2)
                : '';
        });

        document.addEventListener('orden:form-reset', () => {
        vehiculo.replaceChildren(
                new Option('Primero selecciona un cliente…', '')
            );

            vehiculo.disabled = true;
        });

    } catch (error) {
        console.error('Error al cargar catálogos:', error);
        toast('No se pudieron cargar los datos del formulario.');
    }
}

async function guardarVehiculo(datos) {
    const res = await fetch(BASE + 'api/vehiculos.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            placa: datos.placa,
            estado: datos.estado,
            vehiculo: datos.vehiculo,
            anio: Number(datos.anio),
            cliente_id: Number(datos.cliente_id)
        })
    });

    const cuerpo = await res.json().catch(() => ({}));

    if (!res.ok) {
        throw new ErrorApi(cuerpo.error || `Error del servidor (${res.status}).`, res.status, cuerpo.errores);
    }

    return cuerpo;   // el vehículo creado, con su id
}

async function actualizarVehiculo(id, datos) {
    const res = await fetch(`${BASE}api/vehiculos.php?id=${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            placa: datos.placa,
            estado: datos.estado,
            vehiculo: datos.vehiculo,
            anio: Number(datos.anio),
            cliente_id: Number(datos.cliente_id)
        })
    });

    const cuerpo = await res.json().catch(() => ({}));

    if (!res.ok) {
        throw new ErrorApi(
            cuerpo.error || `Error del servidor (${res.status}).`,
            res.status,
            cuerpo.errores
        );
    }

    return cuerpo;
}

async function eliminarVehiculo(id) {
    const res = await fetch(`${BASE}api/vehiculos.php?id=${id}`, {
        method: 'DELETE'
    });

    const cuerpo = await res.json().catch(() => ({}));

    if (!res.ok) {
        throw new ErrorApi(
            cuerpo.error || `Error del servidor (${res.status}).`,
            res.status,
            cuerpo.errores
        );
    }

    return cuerpo;
}


async function guardarOrden(datos) {
    const res = await fetch(BASE + 'api/ordenes.php', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            cliente_id: Number(datos.cliente_id),
            vehiculo_id: Number(datos.vehiculo_id),
            servicio_id: Number(datos.servicio_id),
            mecanico_id: Number(datos.mecanico_id),
            estado: datos.estado,
            fecha: datos.fecha,
            total: datos.total
        })
    });

    const cuerpo = await res.json().catch(() => ({}));

    if (!res.ok) {
        throw new ErrorApi(
            cuerpo.error || `Error del servidor (${res.status}).`,
            res.status,
            cuerpo.errores || {}
        );
    }

    return cuerpo;
}

async function solicitarOrden(url, opciones = {}) {
    const res = await fetch(BASE + url, {
        ...opciones,
        headers: {
            'Content-Type': 'application/json',
            ...opciones.headers
        }
    });

    const cuerpo = await res.json().catch(() => ({}));

    if (!res.ok) {
        throw new ErrorApi(
            cuerpo.error || `Error del servidor (${res.status}).`,
            res.status,
            cuerpo.errores || {}
        );
    }

    return cuerpo;
}
// Editar una orden existente.
async function actualizarOrden(id, datos) {
    return solicitarOrden(`api/ordenes.php?id=${id}&accion=editar`, {
        method: 'PUT',
        body: JSON.stringify({
            cliente_id: Number(datos.cliente_id),
            vehiculo_id: Number(datos.vehiculo_id),
            servicio_id: Number(datos.servicio_id),
            mecanico_id: Number(datos.mecanico_id),
            estado: datos.estado,
            fecha: datos.fecha,
            total: datos.total
        })
    });
}

// Completar una orden y registrar el pago.
async function completarOrden(id, datos) {
    return solicitarOrden(`api/ordenes.php?id=${id}&accion=completar`, {
        method: 'PUT',
        body: JSON.stringify({
            monto: datos.monto,
            metodo: datos.metodo,
            referencia: datos.referencia || ''
        })
    });
}

// Cancelar una orden.
async function cancelarOrden(id) {
    return solicitarOrden(`api/ordenes.php?id=${id}&accion=cancelar`, {
        method: 'PUT'
    });
}

/* Columnas: [encabezado, render(fila) -> texto o nodo, clase] */
const COLS = {
    
ord: [
    ['Folio', r => r.folio, 'id'],
    ['Cliente', r => r.cliente],
    ['Vehículo', r => r.vehiculo],
    ['Servicio', r => r.servicio],
    ['Mecánico', r => r.mecanico],
    ['Estado', r => badge(r.estado)],
    ['Fecha', r => r.fecha],
    ['Total', r => money(r.total), 'r'],
    ['Acciones', r => {
        const acciones = [];

        // Editar
        if (!['Completada', 'Cancelada'].includes(r.estado)) {
            acciones.push(
                el('button', {
                    class: 'btn btn-sec',
                    type: 'button',
                    onclick: () => document.dispatchEvent(
                        new CustomEvent('orden:editar', { detail: r })
                    )
                }, 'Editar')
            );
        }

        // Completar
        if (['En proceso', 'Retrasada'].includes(r.estado)) {
            acciones.push(
                el('button', {
                    class: 'btn btn-sec',
                    type: 'button',
                    onclick: () => document.dispatchEvent(
                        new CustomEvent('orden:completar', { detail: r })
                    )
                }, 'Completar')
            );
        }

        // Cancelar
        if (!['Completada', 'Cancelada'].includes(r.estado)) {
            acciones.push(
                el('button', {
                    class: 'btn btn-sec',
                    type: 'button',
                    onclick: () => document.dispatchEvent(
                        new CustomEvent('orden:cancelar', { detail: r })
                    )
                }, 'Cancelar')
            );
        }

        return el('div', {
            class: 'acciones-orden'
        }, ...acciones);
    }]
],


    veh: [
    ['Placa', r => r.placa, 'id'],
    ['Vehículo', r => r.vehiculo],
    ['Año', r => r.anio],
    ['Cliente', r => r.cliente],
    ['Estado', r => badge(r.estado)],
    [
        'Editar',
        r => el('button', {
            class: 'btn btn-sec',
            type: 'button',
            onclick: () => {
                document.dispatchEvent(
                    new CustomEvent('vehiculo:editar', {
                        detail: r
                    })
                );
            }
        }, 'Editar')
    ], 
    [
        'Eliminar',
        r => el('button', {
            class: 'btn btn-sec',
            type: 'button',
            onclick: () => {
                document.dispatchEvent(
                    new CustomEvent('vehiculo:eliminar', {
                        detail: r
                    })
                );
            }
        }, 'Eliminar')
    ]
]
};

/* Shell: sidebar + topbar */
const ICON = {
    inicio: [['path', { d: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10' }]],

    ordenes: [
        ['rect', { x: 5, y: 4, width: 14, height: 17, rx: 2 }],
        ['path', { d: 'M9 4h6v3H9zM9 12h6M9 16h4' }]
    ],

    vehiculos: [['path', { d: 'M4 16v-4l2-5h12l2 5v4zM4 16v2M20 16v2M4 12h16' }]],

    mecanicos: [['path', { d: 'M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9' }]],

    inventario: [['path', { d: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8' }]],

    usuarios: [
        ['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }],
        ['circle', { cx: 9, cy: 7, r: 4 }],
        ['path', { d: 'M20 8v6M23 11h-6' }]
    ]
};

const NAV = [
    ['inicio', 'Inicio'],
    ['ordenes', 'Órdenes'],
    ['vehiculos', 'Vehículos'],
    ['mecanicos', 'Mecánicos'],
    ['inventario', 'Inventario'],
    ['usuarios', 'Usuarios']
];

const HREF_INICIO = inPages ? '../index.html' : 'index.html';

async function inicializarInterfaz() {

    const usuarioActual = await obtenerSesion();

    if (!usuarioActual) return;

    // Usuarios solamente está disponible para administradores.
    const opcionesMenu = NAV.filter(([k]) => {
        if (k === 'usuarios') {
            return usuarioActual.rol === 'Administrador';
        }

        return true;
    });

    // Construir la sidebar.
    $('#sidebar').replaceChildren(
        el('a', {
            class: 'logo',
            href: HREF_INICIO,
            'aria-label': 'Inicio'
        },
            el('b', { text: 'TM' }),
            el('span', { class: 'lbl', text: 'Taller Mecánico' })
        ),

        el('nav', {
            class: 'nav',
            'aria-label': 'Principal'
        },
            opcionesMenu.map(([k, t]) => {

                const href = k === 'inicio'
                    ? HREF_INICIO
                    : (inPages ? '' : 'pages/') + k + '.html';

                return el('a', {
                    href: href,
                    title: t,
                    class: page === k ? 'active' : null,
                    'aria-current': page === k ? 'page' : null
                },
                    icono(ICON[k] || []),
                    el('span', { class: 'lbl', text: t })
                );
            })
        )
    );

    // Construir el topbar.
    $('#topbar').replaceChildren(
        el('div', { class: 'search' },
            el('input', {
                id: 'q',
                type: 'search',
                placeholder: 'Buscar orden, vehículo, mecánico, pieza, etc...',
                'aria-label': 'Búsqueda global'
            })
        ),

        el('div', { class: 'user' },

            el('button', {
                class: 'theme-btn',
                id: 'theme',
                type: 'button'
            }),

            el('div', { class: 'lbl' },
                usuarioActual.nombre,
                el('small', { text: usuarioActual.rol })
            ),

            el('span', {
                class: 'av',
                text: usuarioActual.nombre
                    .split(' ')
                    .map(p => p[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()
            }),

            el('button', {
                class: 'btn btn-sec',
                type: 'button',
                onclick: cerrarSesion
            }, 'Cerrar sesión')
        )
    );

    // AHORA sí existe el botón del tema.
    aplicarTema(root.dataset.theme || 'dark');

    $('#theme').onclick = () => elegirTema(
        root.dataset.theme === 'dark' ? 'light' : 'dark'
    );
}


const root = document.documentElement;

/* Tema: se guarda solo cuando el usuario lo elige; si no ha elegido, sigue al sistema */
const TEMA_KEY = 'tema';
const prefiereClaro = matchMedia('(prefers-color-scheme: light)');

function aplicarTema(t) {
    root.dataset.theme = t;

    const b = $('#theme');

    // Si el botón todavía no existe, no intentamos modificarlo.
    if (!b) return;

    const l = t === 'dark'
        ? 'Cambiar a modo claro'
        : 'Cambiar a modo oscuro';

    b.textContent = t === 'dark' ? '☀' : '☾';
    b.title = l;
    b.setAttribute('aria-label', l);
}

function elegirTema(t) {
    aplicarTema(t);

    try {
        localStorage.setItem(TEMA_KEY, t);
    } catch (e) {}
}

const hayTemaGuardado = () => {
    try {
        return ['light', 'dark'].includes(localStorage.getItem(TEMA_KEY));
    } catch (e) {
        return false;
    }
};

// Si el usuario no ha elegido, se sigue el cambio del sistema operativo
prefiereClaro.addEventListener('change', e => {
    if (!hayTemaGuardado()) aplicarTema(e.matches ? 'light' : 'dark');
});

// Si lo cambia en otra pestaña, esta se actualiza
addEventListener('storage', e => {
    if (e.key === TEMA_KEY && ['light', 'dark'].includes(e.newValue)) aplicarTema(e.newValue);
});

let tt;

function toast(msg) {
    const t = $('#toast');

    t.textContent = msg;
    t.classList.add('show');

    clearTimeout(tt);

    tt = setTimeout(() => t.classList.remove('show'), 2600);
}

// Cargar los catálogos al entrar a la página de órdenes.
if (page === 'ordenes') {
    cargarCatalogosOrden();
}

document.querySelectorAll('[data-soon]').forEach(a => {
    a.addEventListener('click', e => {
        e.preventDefault();
        toast('Esta sección no está incluida en esta versión.');
    });
});

/* SweetAlert2 con los colores del tema actual */
function swalTema() {
    const css = getComputedStyle(root);
    const v = n => css.getPropertyValue(n).trim();

    return {
        background: v('--card'),
        color: v('--text'),
        confirmButtonColor: v('--cyan'),
        cancelButtonColor: v('--line')
    };
}

/* Tabla con estados: carga, error (con reintento) y vacío.
   Vista previa: ?estado=error | ?estado=vacio */
function table(host, cols, rows) {
    if (!rows.length) {
        host.replaceChildren(el('div', {
            class: 'state',
            text: 'No hay registros para mostrar. Cambia el filtro o la búsqueda.'
        }));
        return;
    }

    host.replaceChildren(el('table', {},
        el('thead', {},
            el('tr', {}, cols.map(c => el('th', { class: c[2] === 'r' ? 'r' : null, text: c[0] })))
        ),
        el('tbody', {},
            rows.map(r => el('tr', {}, cols.map(c => el('td', { class: c[2] || null }, c[1](r)))))
        )
    ));
}

/* fuente: función async que devuelve las filas. Devuelve { recargar }. */
function list(host, cols, fuente, key, chipsEl) {
    const mode = new URLSearchParams(location.search).get('estado');

    let q = '';
    let f = 'Todos';
    let rows = [];
    let listo = false;

    const draw = () => table(
        host,
        cols,
        rows.filter(r =>
            (f === 'Todos' || r[key] === f) &&
            Object.values(r).join(' ').toLowerCase().includes(q)
        )
    );

    async function cargar() {
        listo = false;

        host.replaceChildren(
            el('div', { class: 'skl', role: 'status', 'aria-live': 'polite' },
                el('span', { style: 'color:var(--muted)', text: 'Cargando datos…' }),
                Array.from({ length: 4 }, () => el('div', { class: 'sk' }))
            )
        );

        try {
            if (mode === 'error') throw new Error('Error simulado (?estado=error).');

            rows = mode === 'vacio' ? [] : await fuente();

        } catch (err) {
            const msg = err instanceof TypeError
                ? 'No hay conexión con el servidor.'
                : err instanceof SyntaxError
                    ? 'El archivo de datos no tiene un formato válido.'
                    : err.message;

            host.replaceChildren(
                el('div', { class: 'state err' },
                    el('strong', { text: 'No se pudieron cargar los datos.' }),
                    el('span', { text: msg }),
                    el('button', { class: 'btn', type: 'button', text: 'Reintentar', onclick: cargar })
                )
            );

            if (window.Swal) {
                Swal.fire({
                    ...swalTema(),
                    toast: true,
                    position: 'top-end',
                    icon: 'error',
                    title: 'No se pudieron cargar los datos',
                    showConfirmButton: false,
                    timer: 3500
                });
            }

            return;
        }

        if (chipsEl) {
            chipsEl.replaceChildren(
                ...['Todos', ...new Set(rows.map(r => r[key]))].map(s =>
                    el('button', { class: 'chip' + (s === f ? ' on' : ''), type: 'button', text: s })
                )
            );

            chipsEl.onclick = e => {
                if (!e.target.classList.contains('chip')) return;

                f = e.target.textContent;

                chipsEl.querySelectorAll('.chip').forEach(c => {
                    c.classList.toggle('on', c === e.target);
                });

                draw();
            };
        }

        listo = true;
        draw();
    }

    // Esperar a que se construya el topbar y exista el buscador.
async function iniciarLista() {

    await interfazLista;

    const buscador = $('#q');

    if (buscador) {
        buscador.addEventListener('input', e => {
            q = e.target.value.toLowerCase().trim();

            if (listo) draw();
        });
    }

    cargar();
}

iniciarLista();

return { recargar: cargar };
}

async function cerrarSesion() {
    try {
        const respuesta = await fetch("/api/logout.php", {
            method: "POST"
        });

        if (!respuesta.ok) {
            throw new Error("No se pudo cerrar la sesión.");
        }

        window.location.href = "/pages/login.html";

    } catch (error) {
        console.error("Error al cerrar sesión:", error);
        alert("No se pudo cerrar la sesión. Intenta nuevamente.");
    }
}

// Inicializar la interfaz después de declarar todas las funciones.
const interfazLista = inicializarInterfaz();

