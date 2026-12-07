<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Iniciar sesión | Taller Mecánico</title>

    <style>
        * {
            box-sizing: border-box;
        }

        body {
            margin: 0;
            min-height: 100vh;
            display: flex;
            justify-content: center;
            align-items: center;
            background: #111827;
            font-family: Arial, sans-serif;
            color: #fff;
        }

        .login {
            width: 90%;
            max-width: 400px;
            padding: 35px;
            background: #1f2937;
            border-radius: 12px;
        }

        h1 {
            margin-top: 0;
            text-align: center;
        }

        p {
            color: #9ca3af;
            text-align: center;
        }

        label {
            display: block;
            margin: 18px 0 7px;
        }

        input {
            width: 100%;
            padding: 12px;
            border: 1px solid #4b5563;
            border-radius: 6px;
            background: #111827;
            color: white;
        }

        button {
            width: 100%;
            margin-top: 24px;
            padding: 12px;
            border: none;
            border-radius: 6px;
            background: #2563eb;
            color: white;
            font-weight: bold;
            cursor: pointer;
        }

        button:hover {
            background: #1d4ed8;
        }

        #mensaje {
            margin-top: 15px;
            color: #fca5a5;
            font-size: 14px;
        }
    </style>
</head>

<body>

    <main class="login">
        <h1>Taller Mecánico</h1>
        <p>Ingresa tus credenciales para continuar.</p>

        <form id="formLogin">

            <label for="email">Correo electrónico</label>
            <input
                type="email"
                id="email"
                required
                autocomplete="username"
            >

            <label for="password">Contraseña</label>
            <input
                type="password"
                id="password"
                required
                autocomplete="current-password"
            >

            <button type="submit">Iniciar sesión</button>

            <div id="mensaje" role="alert"></div>

        </form>
    </main>

    <script src="js/login.js"></script>

</body>
</html>