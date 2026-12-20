# Logistics Control — Requisitos y alcance actual

## Objetivo

Construir un sistema interno para una empresa de distribución en Nicaragua que complemente la operación actual en Excel sin reemplazar los sistemas existentes de inventario o monitoreo.

## Roles del sistema

El sistema tendrá tres roles. El **administrador** verá toda la información, administrará usuarios, catálogos, parámetros, reportes, auditoría y configuración de IA. El **auditor** digitará y revisará las asistencias, podrá corregir entradas y salidas con motivo, importará archivos y consultará horas trabajadas, horas extra, viáticos y estados. El **usuario común** será un auxiliar de bodega o reparto y verá únicamente su perfil operativo, su asistencia marcada por el auditor, horas de entrada y salida, horas trabajadas, horas extra, viáticos, estado y estadísticas personales.

## Asistencia

La tabla operativa del auditor mostrará: persona, cargo/centro, entrada, salida, horas trabajadas, horas extra, viáticos y estado. Las horas trabajadas se calcularán automáticamente como salida menos entrada. Si falta la salida, la jornada se mostrará como en curso y no se calcularán horas finales ni cena. Las correcciones deberán conservar valor anterior, valor nuevo, usuario, fecha/hora y motivo.

Los cálculos y parámetros definitivos se implementarán en backend. La interfaz no permitirá editar manualmente valores derivados. Los vacíos, ceros, jornadas incompletas, salidas sospechosas y divisiones por cero deberán mostrar avisos claros.

## PWA y modo offline

La aplicación será instalable como PWA en computadora y celular. El auditor podrá consultar y capturar asistencias sin conexión; las capturas se guardarán localmente en una cola de sincronización y se enviarán al servidor cuando regrese la conexión. El sistema mostrará el estado pendiente, sincronizado o con conflicto. El usuario común podrá consultar la última información personal sincronizada sin conexión. Se limitará la información sensible almacenada en caché y no se expondrán datos de otros trabajadores.

## IA para administrador y auditor

La IA estará disponible solo para administrador y auditor. Usará una API key protegida en backend, nunca dentro del frontend ni expuesta en el almacenamiento offline. Podrá responder preguntas sobre asistencia, resumir períodos, detectar anomalías, identificar registros sospechosos y explicar tendencias. El chatbot y análisis nuevos requerirán conexión; las estadísticas operativas básicas seguirán disponibles offline.

## Módulos de negocio

1. **Asistencia:** entradas, salidas, horas trabajadas, horas extra, viáticos y reportes por trabajador, período, centro y turno.
2. **Hino-Flete:** viajes, destinos, combustible, flete proyectado/ejecutado, ahorro, estado y reportes.
3. **Efectividad de entrega:** rutas, ventas, devoluciones, entregas completas, OTIF, costos y rentabilidad.
4. **Administración:** usuarios, roles, catálogos, parámetros, auditoría, importación y exportación.
5. **Perfil del auxiliar:** información operativa propia, asistencia y dashboard personal.

## Estado implementado

Está implementado el shell responsive con barra Liquid Glass, dashboard operativo inicial, navegación por módulos, vista de asistencia con datos ficticios, captura de asistencia de demostración, catálogos, parámetros y auditoría. La captura actual es local de demostración y se reinicia al recargar; la siguiente etapa la conectará con base de datos, permisos y sincronización offline.

## Datos y Excel

Mientras se validan las reglas se usarán datos ficticios. Los Excel deben analizarse antes de crear importadores definitivos. Se recomienda retirar o anonimizar cédulas, teléfonos, cumpleaños, placas y tallas; el catálogo operativo inicial necesita código, nombre, cargo, turno y centro.

## Decisiones pendientes

Se deben confirmar los límites de desayuno/cena a las 06:00 y 18:00, salidas después de medianoche, jornada nocturna, tarifas de horas extra, salario base de ruta, rendimiento de combustible, provisiones de Hino-Flete, fórmula de costo de caja enviada y tratamiento de filas con datos faltantes o fechas futuras.
