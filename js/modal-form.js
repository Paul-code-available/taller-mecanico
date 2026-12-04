import { limpiarError, limpiarErrores } from './ui.js';

// Globales de app.js

export function crearFormularioModal({ modal, form, botonCerrar, tituloDescartar, alReiniciar = () => {} }) {
    let inicial = {};
    let conservar = false;   // true mientras un aviso se muestra fuera del modal

    const foto = () => JSON.stringify(Object.fromEntries(new FormData(form)));

    const hayCambios = () => foto() !== inicial;

    // Guarda los valores actuales como "sin cambios" (se llama tras rellenar para editar)
    const marcarInicial = () => { inicial = foto(); };

    function reiniciar() {
        form.reset();
        limpiarErrores(form);
        alReiniciar();
        marcarInicial();
    }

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
            icon: 'warning',
            title: tituloDescartar,
            text: 'Se perderán los datos capturados.',
            showCancelButton: true,
            confirmButtonText: 'Sí, descartar',
            cancelButtonText: 'Seguir editando',
            reverseButtons: true
        });

        if (isConfirmed) reiniciar();
        else modal.showModal();
    }

    botonCerrar.addEventListener('click', pedirCierre);

    // tecla Esc si hay datos escritos, pide confirmación
    modal.addEventListener('cancel', e => {
        if (hayCambios()) {
            e.preventDefault();
            pedirCierre();
        }
    });

    modal.addEventListener('close', () => {
        if (!conservar) reiniciar();
    });

    // clic en el fondo (sin cerrar si se arrastro desde un campo)
    let inicioClic = null;
    modal.addEventListener('mousedown', e => { inicioClic = e.target; });
    modal.addEventListener('click', e => {
        if (e.target === modal && inicioClic === modal) pedirCierre();
    });

    // al corregir un campo se limpia su error
    form.addEventListener('input', e => {
        if (e.target.name) limpiarError(form, e.target.name);
    });

    reiniciar();

    return {
        abrir: () => modal.showModal(),
        cerrar: () => modal.close(),
        marcarInicial,
        avisarFuera
    };
}
