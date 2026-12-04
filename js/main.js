
import { validarOrden, fechaHoy } from "./validators.js";

import {
    limpiarError,
    limpiarErrores,
    marcarInvalidos,
    mostrarErroresNativos
} from "./ui.js";

// Globales de app.js:
// guardarOrden, actualizarOrden, completarOrden, cancelarOrden,
// swalTema y window.Swal.

const modal = document.querySelector("#modal-orden");
const form = document.querySelector("#form-nueva-orden");
const botonNuevo = document.querySelector("#nuevo");
const botonCerrar = document.querySelector("#cerrar");

let conservar = false;
let ordenEditando = null;


// ---------- COMPROBAR SWEETALERT ----------

function obtenerSwal() {
    if (!window.Swal) {
        throw new Error(
            "SweetAlert2 no está cargado. Revisa su script en el HTML."
        );
    }

    return window.Swal;
}


// ---------- FORMULARIO ----------

function reiniciarFormulario() {
    form.reset();
    limpiarErrores(form);
    ordenEditando = null;

    document.dispatchEvent(new Event("orden:form-reset"));
}

form.elements.fecha.max = fechaHoy();
form.elements.fecha.defaultValue = fechaHoy();

reiniciarFormulario();


function hayCambios() {
    return [...form.elements].some(campo => {
        if (!campo.name) return false;

        if (campo.tagName === "SELECT") {
            const porDefecto = [...campo.options].findIndex(
                o => o.defaultSelected
            );

            return campo.selectedIndex !== Math.max(porDefecto, 0);
        }

        return campo.value !== campo.defaultValue;
    });
}


function establecerCampo(nombre, valor) {
    const campo = form.elements.namedItem(nombre);

    if (campo) {
        campo.value = valor ?? "";
    }
}


function asegurarOpcion(nombre, valor, texto) {
    const campo = form.elements.namedItem(nombre);

    if (!campo || campo.tagName !== "SELECT" || valor == null) {
        return;
    }

    const existe = [...campo.options].some(
        opcion => opcion.value === String(valor)
    );

    if (!existe) {
        campo.add(new Option(texto || valor, valor));
    }
}


// ---------- MODAL Y CIERRE ----------

async function avisarFuera(opciones) {
    conservar = true;
    modal.close();

    const resultado = await obtenerSwal().fire({
        ...swalTema(),
        ...opciones
    });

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
        title: "¿Descartar los cambios?",
        text: "Se perderán los datos capturados.",
        showCancelButton: true,
        confirmButtonText: "Sí, descartar",
        cancelButtonText: "Seguir editando",
        reverseButtons: true
    });

    if (isConfirmed) {
        reiniciarFormulario();
    } else {
        modal.showModal();
    }
}


botonNuevo.addEventListener("click", () => {
    reiniciarFormulario();
    modal.showModal();
});


botonCerrar.addEventListener("click", pedirCierre);


modal.addEventListener("cancel", e => {
    if (hayCambios()) {
        e.preventDefault();
        pedirCierre();
    }
});


modal.addEventListener("close", () => {
    if (!conservar) {
        reiniciarFormulario();
    }
});


let inicioClic = null;

modal.addEventListener("mousedown", e => {
    inicioClic = e.target;
});

modal.addEventListener("click", e => {
    if (e.target === modal && inicioClic === modal) {
        pedirCierre();
    }
});


form.addEventListener("input", e => {
    if (e.target.name) {
        limpiarError(form, e.target.name);
    }
});


// ---------- EDITAR ORDEN ----------

async function abrirEdicion(orden) {
    reiniciarFormulario();

    ordenEditando = orden;

    establecerCampo("cliente_id", orden.cliente_id);

    const cliente = form.elements.namedItem("cliente_id");

    if (cliente) {
        cliente.dispatchEvent(new Event("change"));
    }

    asegurarOpcion(
        "vehiculo_id",
        orden.vehiculo_id,
        orden.vehiculo
    );

    asegurarOpcion(
        "mecanico_id",
        orden.mecanico_id,
        orden.mecanico
    );

    establecerCampo("vehiculo_id", orden.vehiculo_id);
    establecerCampo("servicio_id", orden.servicio_id);
    establecerCampo("mecanico_id", orden.mecanico_id);
    establecerCampo("estado", orden.estado);
    establecerCampo("fecha", orden.fecha);
    establecerCampo("total", orden.total);

    [...form.elements].forEach(campo => {
        if (!campo.name) return;

        if (campo.tagName === "SELECT") {
            [...campo.options].forEach(opcion => {
                opcion.defaultSelected = opcion.selected;
            });
        } else {
            campo.defaultValue = campo.value;
        }
    });

    limpiarErrores(form);
    modal.showModal();
}


document.addEventListener("orden:editar", e => {
    console.log(
        "DATOS COMPLETOS DE LA ORDEN:",
        JSON.stringify(e.detail, null, 2)
    );

    abrirEdicion(e.detail);
});


// ---------- COMPLETAR ORDEN Y REGISTRAR PAGO ----------

async function confirmarCompletar(orden) {
    const saldo = Number(
        orden.saldo ?? (
            Number(orden.total) - Number(orden.pagado || 0)
        )
    );

    let datosPago = {
        monto: 0,
        metodo: "Efectivo",
        referencia: ""
    };

    if (saldo > 0) {
        const resultado = await obtenerSwal().fire({
            ...swalTema(),
            title: "Completar orden",
            html: `
                <p>Orden: <strong>${orden.folio}</strong></p>
                <p>Saldo pendiente: <strong>$${saldo.toFixed(2)}</strong></p>

                <label for="pago-monto">Monto a pagar</label>
                <input
                    id="pago-monto"
                    class="swal2-input"
                    type="number"
                    min="0.01"
                    max="${saldo}"
                    step="0.01"
                    value="${saldo.toFixed(2)}"
                >

                <label for="pago-metodo">Método de pago</label>
                <select id="pago-metodo" class="swal2-select">
                    <option value="Efectivo">Efectivo</option>
                    <option value="Tarjeta">Tarjeta</option>
                    <option value="Transferencia">Transferencia</option>
                </select>

                <label for="pago-referencia">Referencia (opcional)</label>
                <input
                    id="pago-referencia"
                    class="swal2-input"
                    type="text"
                    placeholder="Referencia del pago"
                >
            `,
            showCancelButton: true,
            confirmButtonText: "Registrar pago y completar",
            cancelButtonText: "Cancelar",
            focusConfirm: false,

            preConfirm: () => {
                const monto = Number(
                    document.querySelector("#pago-monto").value
                );

                const metodo = document.querySelector("#pago-metodo").value;

                const referencia = document.querySelector(
                    "#pago-referencia"
                ).value;

                if (!Number.isFinite(monto) || monto <= 0) {
                    obtenerSwal().showValidationMessage(
                        "Ingresa un monto válido."
                    );
                    return false;
                }

                if (monto > saldo) {
                    obtenerSwal().showValidationMessage(
                        "El pago no puede superar el saldo pendiente."
                    );
                    return false;
                }

                return { monto, metodo, referencia };
            }
        });

        if (!resultado.isConfirmed) return;

        datosPago = resultado.value;

    } else {
        const resultado = await obtenerSwal().fire({
            ...swalTema(),
            icon: "question",
            title: "¿Completar orden?",
            text: "Esta orden ya no tiene saldo pendiente.",
            showCancelButton: true,
            confirmButtonText: "Sí, completar",
            cancelButtonText: "Volver"
        });

        if (!resultado.isConfirmed) return;
    }

    try {
        await window.completarOrden(orden.id, datosPago);

        await obtenerSwal().fire({
            ...swalTema(),
            icon: "success",
            title: "Orden completada",
            text: "Se actualizó el estado de la orden y se registró el pago.",
            timer: 2200,
            showConfirmButton: false
        });

        document.dispatchEvent(new CustomEvent("ordenes:cambio"));

    } catch (err) {
        await obtenerSwal().fire({
            ...swalTema(),
            icon: "error",
            title: "No se pudo completar la orden",
            text: err.message
        });
    }
}


document.addEventListener("orden:completar", e => {
    console.log("Orden recibida para completar:", e.detail);
    confirmarCompletar(e.detail).catch(console.error);
});


// ---------- CANCELAR ORDEN ----------

async function confirmarCancelar(orden) {
    const resultado = await obtenerSwal().fire({
        ...swalTema(),
        icon: "warning",
        title: "¿Cancelar esta orden?",
        html: `
            <p>Orden: <strong>${orden.folio}</strong></p>
            <p>Cliente: <strong>${orden.cliente}</strong></p>
            ${
                Number(orden.pagado || 0) > 0
                    ? `<p>Esta orden tiene pagos registrados por
                       <strong>$${Number(orden.pagado).toFixed(2)}</strong>.
                       Cancelarla no reembolsa automáticamente ese dinero.</p>`
                    : ""
            }
        `,
        showCancelButton: true,
        confirmButtonText: "Sí, cancelar orden",
        cancelButtonText: "Volver",
        reverseButtons: true
    });

    if (!resultado.isConfirmed) return;

    try {
        await window.cancelarOrden(orden.id);

        await obtenerSwal().fire({
            ...swalTema(),
            icon: "success",
            title: "Orden cancelada",
            timer: 2000,
            showConfirmButton: false
        });

        document.dispatchEvent(new CustomEvent("ordenes:cambio"));

    } catch (err) {
        await obtenerSwal().fire({
            ...swalTema(),
            icon: "error",
            title: "No se pudo cancelar la orden",
            text: err.message
        });
    }
}


document.addEventListener("orden:cancelar", e => {
    console.log("Orden recibida para cancelar:", e.detail);
    confirmarCancelar(e.detail).catch(console.error);
});


// ---------- GUARDAR ORDEN NUEVA O EDITADA ----------

form.addEventListener("submit", async e => {
    e.preventDefault();

    limpiarErrores(form);

    const datos = Object.fromEntries(new FormData(form));

    const errores = validarOrden(datos);

    marcarInvalidos(form, errores);

    if (!form.checkValidity()) {
        mostrarErroresNativos(form);
        return;
    }

    try {
        let orden;

        if (ordenEditando) {
            orden = await window.actualizarOrden(
                ordenEditando.id,
                datos
            );
        } else {
            orden = await guardarOrden(datos);
        }

        const estabaEditando = Boolean(ordenEditando);

        reiniciarFormulario();
        modal.close();

        document.dispatchEvent(new CustomEvent("ordenes:cambio"));

        await obtenerSwal().fire({
            ...swalTema(),
            icon: "success",
            title: estabaEditando
                ? "Orden actualizada"
                : "Orden registrada",
            text: estabaEditando
                ? "Los cambios se guardaron correctamente."
                : `Folio ${orden.folio} · ${orden.cliente}`,
            timer: 2400,
            showConfirmButton: false
        });

    } catch (err) {
        await avisarFuera({
            icon: "error",
            title: ordenEditando
                ? "No se pudo actualizar la orden"
                : "No se pudo guardar la orden",
            text: err.message
        });

        modal.showModal();
    }
});
