-- Módulos Mecánicos e Inventario · Taller Mecánico
-- Importar en phpMyAdmin (pestaña Importar) o con:  mysql -u root -P 3307 -h 127.0.0.1 < database/mecanicos_inventario.sql
-- Se puede ejecutar varias veces: no borra nada y no duplica los datos de ejemplo.

SET NAMES utf8mb4;   -- sin esto, importar desde la terminal corrompe los acentos

CREATE DATABASE IF NOT EXISTS taller_mecanico
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE taller_mecanico;

/* ---------- Mecánicos ---------- */
CREATE TABLE IF NOT EXISTS mecanicos (
    id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nombre              VARCHAR(60)  NOT NULL,
    especialidad        VARCHAR(60)  NOT NULL,
    telefono            CHAR(10)     NOT NULL,
    email               VARCHAR(100) NOT NULL,
    estado              ENUM('Disponible','Ocupado','Fuera de servicio') NOT NULL DEFAULT 'Disponible',
    -- Contadores de órdenes: las órdenes aún viven en JSON/localStorage, no en la BD.
    -- Cuando las órdenes pasen a MySQL, estos tres campos se calculan con COUNT() y se eliminan.
    ordenes_activas     INT UNSIGNED NOT NULL DEFAULT 0,
    ordenes_completadas INT UNSIGNED NOT NULL DEFAULT 0,
    ordenes_semana      INT UNSIGNED NOT NULL DEFAULT 0,
    activo              TINYINT(1)   NOT NULL DEFAULT 1,   -- baja lógica
    creado              DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_mecanicos_email (email)
) ENGINE=InnoDB;

/* ---------- Refacciones (inventario) ---------- */
CREATE TABLE IF NOT EXISTS refacciones (
    id            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    codigo        VARCHAR(20)   NOT NULL,
    nombre        VARCHAR(80)   NOT NULL,
    categoria     ENUM('Lubricantes','Filtros','Frenos','Encendido','Motor','Suspensión','Eléctrico','Diagnóstico') NOT NULL,
    proveedor     VARCHAR(60)   NOT NULL,
    unidad        VARCHAR(15)   NOT NULL DEFAULT 'pza',
    stock         INT UNSIGNED  NOT NULL DEFAULT 0,
    stock_minimo  INT UNSIGNED  NOT NULL DEFAULT 0,
    precio_compra DECIMAL(10,2) NOT NULL,
    precio_venta  DECIMAL(10,2) NOT NULL,
    activo        TINYINT(1)    NOT NULL DEFAULT 1,        -- baja lógica
    creado        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_refacciones_codigo (codigo)
) ENGINE=InnoDB;

/* ---------- Movimientos de inventario (historial: solo se agregan filas) ---------- */
CREATE TABLE IF NOT EXISTS movimientos_inventario (
    id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
    refaccion_id     INT UNSIGNED NOT NULL,
    tipo             ENUM('Entrada','Salida','Ajuste') NOT NULL,
    cantidad         INT UNSIGNED NOT NULL,
    stock_anterior   INT UNSIGNED NOT NULL,
    stock_resultante INT UNSIGNED NOT NULL,
    motivo           VARCHAR(120) NOT NULL,
    creado           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_mov_refaccion (refaccion_id),
    CONSTRAINT fk_mov_refaccion FOREIGN KEY (refaccion_id) REFERENCES refacciones (id)
) ENGINE=InnoDB;

/* ---------- Datos de ejemplo (INSERT IGNORE: las claves UNIQUE evitan duplicados) ---------- */
INSERT IGNORE INTO mecanicos
    (nombre, especialidad, telefono, email, estado, ordenes_activas, ordenes_completadas, ordenes_semana) VALUES
    ('Carlos Hernández', 'Motor y transmisión',    '6135551001', 'carlos@taller.mx', 'Ocupado',           3, 148, 2),
    ('Luis Ramírez',     'Frenos y suspensión',    '6135551002', 'luis@taller.mx',   'Ocupado',           2, 213, 1),
    ('Miguel Torres',    'Diagnóstico electrónico','6135551003', 'miguel@taller.mx', 'Disponible',        1,  97, 1),
    ('Jorge Gutiérrez',  'Eléctrico y AC',         '6135551004', 'jorge@taller.mx',  'Disponible',        0, 185, 1),
    ('Andrés Morales',   'General',                '6135551005', 'andres@taller.mx', 'Fuera de servicio', 0,  64, 0);

INSERT IGNORE INTO refacciones
    (codigo, nombre, categoria, proveedor, unidad, stock, stock_minimo, precio_compra, precio_venta) VALUES
    ('LUB-001', 'Aceite Castrol 5W-30',        'Lubricantes', 'Castrol MX',   'litro',  3, 10,  200.00,  280.00),
    ('FIL-001', 'Filtro de aceite Bosch',      'Filtros',     'Bosch Mex',    'pza',   24, 15,   90.00,  145.00),
    ('FIL-002', 'Filtro de aire K&N',          'Filtros',     'K&N Filters',  'pza',    8,  5,  600.00,  890.00),
    ('FRE-001', 'Pastillas de freno Brembo',   'Frenos',      'Brembo MX',    'juego',  0,  4,  900.00, 1250.00),
    ('FRE-002', 'Discos de freno ventilados',  'Frenos',      'Brembo MX',    'juego',  6,  3, 1450.00, 2100.00),
    ('ENC-001', 'Bujías NGK Iridium',          'Encendido',   'NGK México',   'pza',   40, 20,  120.00,  185.00),
    ('ENC-002', 'Bobina de encendido',         'Encendido',   'Bosch Mex',    'pza',    4,  5,  650.00,  980.00),
    ('MOT-001', 'Kit de banda de distribución','Motor',       'Gates MX',     'kit',   12,  6,  780.00, 1150.00),
    ('SUS-001', 'Amortiguador delantero',      'Suspensión',  'Monroe MX',    'pza',   10,  4, 1100.00, 1650.00),
    ('ELE-001', 'Batería 12V 60Ah',            'Eléctrico',   'LTH',          'pza',    7,  3, 1850.00, 2450.00),
    ('ELE-002', 'Alternador reconstruido',     'Eléctrico',   'Valeo MX',     'pza',    2,  2, 2900.00, 3900.00),
    ('DIA-001', 'Sensor de oxígeno',           'Diagnóstico', 'Denso MX',     'pza',    9,  4,  780.00, 1190.00);

-- Historial de ejemplo (solo si la tabla está vacía)
INSERT INTO movimientos_inventario (refaccion_id, tipo, cantidad, stock_anterior, stock_resultante, motivo, creado)
SELECT r.id, m.tipo, m.cantidad, m.anterior, m.resultante, m.motivo, NOW() - INTERVAL m.dias DAY
FROM (
    SELECT 'FIL-001' AS codigo, 'Entrada' AS tipo, 12 AS cantidad, 12 AS anterior, 24 AS resultante, 'Compra a proveedor' AS motivo, 5 AS dias
    UNION ALL SELECT 'ENC-001', 'Ajuste',  40, 38, 40, 'Conteo físico', 4
    UNION ALL SELECT 'LUB-001', 'Salida',   7, 10,  3, 'Orden OS-1042', 2
    UNION ALL SELECT 'FRE-001', 'Salida',   4,  4,  0, 'Orden OS-1040', 1
    ) AS m
JOIN refacciones r ON r.codigo = m.codigo
WHERE NOT EXISTS (SELECT 1 FROM movimientos_inventario);
