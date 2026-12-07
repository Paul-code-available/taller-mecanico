const formulario = document.querySelector("#formLogin");
const mensaje = document.querySelector("#mensaje");

formulario.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;

    mensaje.textContent = "";

    try {
        const respuesta = await fetch("/api/login.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ email, password })
        });

        const datos = await respuesta.json();

        console.log("Respuesta del servidor:", respuesta.status, datos);

        if (!respuesta.ok) {
            mensaje.textContent = datos.error || "No se pudo iniciar sesión.";
            return;
        }

        window.location.href = "/index.html";

    } catch (error) {
        console.error("Error en el inicio de sesión:", error);
        mensaje.textContent = "No se pudo conectar con el servidor.";
    }
});
