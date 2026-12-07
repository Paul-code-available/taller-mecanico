import { validarVehiculo } from "./validators.js";

import {
    limpiarError,
    limpiarErrores,
    marcarInvalidos,
    mostrarErroresNativos
} from "./ui.js";

// Globales de app.js (script clásico): cargarVehiculos, guardarVehiculo, swalTema, Swal

const modal = document.querySelector("#modal-vehiculo");

const form = document.querySelector("#form-nuevo-vehiculo");

const clientesCargados = cargarClientes();

const botonNuevo = document.querySelector("#nuevo");

const botonCerrar = document.querySelector("#cerrar");

const titulo = document.querySelector("#titulo-vehiculo");
const botonSubmit = form.querySelector('[type="submit"]');

// null significa que estamos registrando.
// Un ID significa que estamos editando.
let vehiculoEditandoId = null;

// Guarda los valores iniciales para detectar cambios.
let datosIniciales = {};

// Evita reiniciar el formulario mientras se muestra un aviso fuera del modal
let conservar = false;


function reiniciarFormulario() {
    form.reset();
    limpiarErrores(form);

    vehiculoEditandoId = null;

    titulo.textContent = "+ Registrar vehículo";
    botonSubmit.textContent = "+ Registrar vehículo";

    datosIniciales = Object.fromEntries(
        new FormData(form)
    );
}

// La fecha de hoy es el valor por defecto, así reset() y la detección de cambios funcionan
form.elements.anio.max = new Date().getFullYear() + 1;
reiniciarFormulario();


function hayCambios() {
    return [...form.elements].some(campo => {
        if (!campo.name) return false;

        return campo.value !== datosIniciales[campo.name];
    });
}


/*
 * Un <dialog> abierto con showModal() queda en la capa superior del navegador y tapa
 * a SweetAlert2. Por eso el modal se cierra (sin reiniciar), se muestra el aviso y,
 * si hace falta, se vuelve a abrir con los datos intactos.
 */
async function avisarFuera(opciones) {
    conservar = true;
    modal.close();

    const resultado = await Swal.fire({ ...swalTema(), ...opciones });

    conservar = false;
    return resultado;
}


async function pedirCierre() {

    if (!hayCambios()) {
        modal.close();
        return;
    }

    const { isConfirmed } = await avisarFuera({
        icon: "warning",
        title: "¿Descartar el vehículo?",
        text: "Se perderán los datos capturados.",
        showCancelButton: true,
        confirmButtonText: "Sí, descartar",
        cancelButtonText: "Seguir editando",
        reverseButtons: true
    });

    if (isConfirmed) reiniciarFormulario();
    else modal.showModal();
}


botonNuevo.addEventListener("click", async () => {
    await clientesCargados;
    modal.showModal();
});

document.addEventListener("vehiculo:editar", async e => {
    await clientesCargados;

    const vehiculo = e.detail;

    vehiculoEditandoId = vehiculo.id;

    // Cargar los datos del vehículo en el formulario.
    for (const campo of form.elements) {
        if (campo.name && vehiculo[campo.name] !== undefined) {
            campo.value = vehiculo[campo.name];
        }
    }

    titulo.textContent = "Editar vehículo";
    botonSubmit.textContent = "Guardar cambios";

    datosIniciales = Object.fromEntries(
        new FormData(form)
    );

    modal.showModal();
});

document.addEventListener("vehiculo:eliminar", async e => {
    const vehiculo = e.detail;

    const { isConfirmed } = await Swal.fire({
        ...swalTema(),
        icon: "warning",
        title: "¿Dar de baja este vehículo?",
        text: `${vehiculo.placa} · ${vehiculo.vehiculo}. El registro se conservará, pero dejará de estar activo.`,
        showCancelButton: true,
        confirmButtonText: "Sí, dar de baja",
        cancelButtonText: "Cancelar",
        reverseButtons: true
    });

    if (!isConfirmed) return;

    try {
        await eliminarVehiculo(vehiculo.id);

        document.dispatchEvent(
            new CustomEvent("vehiculos:cambio")
        );

        Swal.fire({
            ...swalTema(),
            icon: "success",
            title: "Vehículo dado de baja",
            text: `El vehículo ${vehiculo.placa} ya no está activo.`,
            timer: 2400,
            showConfirmButton: false
        });

    } catch (err) {
        Swal.fire({
            ...swalTema(),
            icon: "error",
            title: "No se pudo dar de baja",
            text: err.message
        });
    }
});

botonCerrar.addEventListener("click", pedirCierre);


// Tecla Esc: si hay datos escritos, pide confirmación
modal.addEventListener("cancel", e => {
    if (hayCambios()) {
        e.preventDefault();
        pedirCierre();
    }
});



modal.addEventListener("close", () => {
    if (!conservar) reiniciarFormulario();
});


// Clic en el fondo (sin cerrar si se arrastró desde un campo)
let inicioClic = null;

modal.addEventListener("mousedown", e => { inicioClic = e.target; });

modal.addEventListener("click", e => {
    if (e.target === modal && inicioClic === modal) pedirCierre();
});


// Al corregir un campo se limpia su error
form.addEventListener("input", e => {
    if (e.target.name) limpiarError(form, e.target.name);
});


form.addEventListener("submit", async (e) => {

    e.preventDefault();

    // 1. Limpiar errores y validaciones personalizadas anteriores
    limpiarErrores(form);

    // 2. Leer datos
    const datos = Object.fromEntries(new FormData(form));

    try {
        // 3. Validar (incluye la regla de placa repetida)
        const vehiculos = await cargarVehiculos();

        const placas = vehiculos
        .filter(v => v.id !== vehiculoEditandoId)
        .map(v => v.placa);
        const errores = validarVehiculo(datos, placas);

        // 4. Marcar campos inválidos
        marcarInvalidos(form, errores);

        // 5. Comprobar formulario
        if (!form.checkValidity()) {
            mostrarErroresNativos(form);
            return;
        }

        const vehiculo = vehiculoEditandoId !== null
        ? await actualizarVehiculo(vehiculoEditandoId, datos)
        : await guardarVehiculo(datos);

        const estabaEditando = vehiculoEditandoId !== null;
        reiniciarFormulario();
        modal.close();

        // La tabla escucha este evento y se vuelve a cargar
        document.dispatchEvent(new CustomEvent("vehiculos:cambio"));

        Swal.fire({
            ...swalTema(),
            icon: "success",
            title: estabaEditando ? "Vehículo actualizado" : "Vehículo registrado",
            text: `Placa ${vehiculo.placa} · ${vehiculo.vehiculo}`,
            timer: 2400,
            showConfirmButton: false
        });

    } catch (err) {

         // El servidor rechazó los datos (422): se muestran junto a cada campo y no se pierde nada
        if (err.estado === 422) {
            marcarInvalidos(form, err.errores);
            mostrarErroresNativos(form);
            return;
        }

        await avisarFuera({
            icon: "error",
            title: "No se pudo guardar el vehículo",
            text: err.message
        });
        
        modal.showModal();
    } 

});

async function cargarClientes() {
    const select = document.querySelector('#cliente_id');

    try {
        const respuesta = await fetch('../api/clientes.php');

        if (!respuesta.ok) {
            throw new Error('No se pudieron cargar los clientes.');
        }

        const clientes = await respuesta.json();

        select.innerHTML = '<option value="">Selecciona un cliente</option>';

        clientes.forEach(cliente => {
            const opcion = document.createElement('option');

            opcion.value = cliente.id;
            opcion.textContent = cliente.nombre;

            select.appendChild(opcion);
        });

    } catch (error) {
        console.error('Error al cargar clientes:', error);
        select.innerHTML = '<option value="">Error al cargar clientes</option>';
    }
}