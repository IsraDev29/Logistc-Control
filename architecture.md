# Logistics Control — Arquitectura y diseño inicial

## Arquitectura

- **Frontend:** React + TypeScript + Wouter + Tailwind CSS, con componentes Radix ya provistos por el starter.
- **Backend:** Node.js + Express + tRPC, conservando el flujo de autenticación Manus OAuth del template.
- **Persistencia:** MySQL administrado por Manus mediante Drizzle ORM. La primera iteración visual usa datos ficticios en el frontend; la persistencia de catálogos, parámetros y auditoría se incorporará en la siguiente iteración con migraciones aditivas.
- **Zona horaria:** America/Managua.
- **Rutas actuales:** `/`, `/asistencia`, `/hino-flete`, `/efectividad`, `/catalogos`, `/parametros`, `/auditoria`.

## Diseño: Control Tower

### Movimiento
Centro de control operativo empresarial: una interfaz sobria, precisa y humana para equipos que trabajan con datos durante jornadas largas.

### Principios
1. **Jerarquía visible:** el usuario entiende qué requiere atención antes de entrar al detalle.
2. **Densidad respirable:** tablas y métricas compactas, con suficiente espacio para reducir fatiga visual.
3. **Acción contextual:** cada pantalla propone el siguiente paso sin esconder los controles principales.
4. **Confianza operacional:** estados, auditoría y parámetros se presentan como parte del producto, no como detalles técnicos.

### Filosofía de color
El azul tinta `#102A43` comunica control y confianza; el ámbar `#F2B134` se reserva para atención, hitos y acciones importantes; el azul petróleo `#2C7A9B` guía la navegación y los datos activos. Las superficies gris muy claro reducen el contraste agresivo en capturas y consultas prolongadas.

### Paradigma de layout
Shell de centro de control con navegación lateral persistente y contenido modular. El dashboard no intenta ser un mosaico genérico: combina un bloque de orientación diaria, tarjetas de señal, visualizaciones de ritmo y trazabilidad reciente.

### Elementos distintivos
- Marca `LC` abstracta construida con una ruta y un punto de destino.
- Píldoras de estado para diferenciar validado, revisión, en curso y ausencia.
- Banners de contexto con formas circulares sutiles para dar orientación sin decoración innecesaria.

### Interacción y animación
Las acciones principales usan transiciones cortas de 150–200 ms y desplazamiento vertical mínimo. Los estados cambian por color + texto, nunca solo por color. En móvil la navegación se convierte en drawer; las tablas conservan scroll horizontal y los filtros permanecen cerca del contexto que afectan.

### Tipografía
IBM Plex Sans como familia principal, con fallback `system-ui`. Titulares en pesos 700–800, etiquetas de sección en mayúsculas con tracking amplio y cuerpos en 13–14 px para operación. Los valores KPI usan 30–36 px y no compiten con el título de la vista.

### Esencia de marca
**Logistics Control es el centro de control para convertir registros logísticos dispersos en decisiones operativas confiables.** Personalidad: preciso, sereno, resolutivo.

### Voz
Directa, operativa y clara. Ejemplos:
- “La operación de hoy, bajo control.”
- “Valida la captura antes de convertirla en reporte.”

### Wordmark
“Logistics” en peso extra bold con “Control” como descriptor condensado en mayúsculas; el isotipo es una ruta angular con punto de destino dentro de una tarjeta ámbar.

### Color de marca
Ámbar señal `#F2B134`, usado de forma controlada para que conserve significado y reconocimiento.
