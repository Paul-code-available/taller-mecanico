const formulario = document.querySelector("#formUsuario");
const mensaje = document.querySelector("#mensaje");

formulario.addEventListener("submit", async (e) => {
    e.preventDefault();

    const nombre = document.querySelector("#nombre").value.trim();
    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;
    const rol = document.querySelector("#rol").value;

    mensaje.textContent = "";

    try {
        const respuesta = await fetch("/api/usuarios.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                nombre,
                email,
                password,
                rol
            })
        });

        const texto = await respuesta.text();

        console.log("Estado HTTP:", respuesta.status);
        console.log("Respuesta de PHP:", texto);

        let datos;

        try {
            datos = JSON.parse(texto);
        } catch (error) {
            mensaje.textContent = "El servidor no devolvió una respuesta JSON válida.";
            console.error("Respuesta inválida de PHP:", texto);
            return;
        }

        if (!respuesta.ok) {
            mensaje.textContent = datos.error || "No se pudo crear el usuario.";
            return;
        }

        mensaje.style.color = "#16A34A";
        mensaje.textContent = datos.mensaje;

        formulario.reset();

    } catch (error) {
        console.error(error);
        mensaje.textContent = "Error al conectar con el servidor.";
    }
});