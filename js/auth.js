(async function verificarSesion() {

    try {
        const respuesta = await fetch("/api/sesion.php");

        if (!respuesta.ok) {
            throw new Error("No se pudo verificar la sesión.");
        }

        const datos = await respuesta.json();

        if (!datos.autenticado) {
            window.location.href = "/pages/login.html";
        }

    } catch (error) {
        console.error("Error al comprobar la sesión:", error);
        window.location.href = "/pages/login.html";
    }

})();