# Mi CRM de Clientes

CRM personal para asesor inmobiliario: clientes, captaciones, seguimientos, visitas y reporte semanal de KPI.
Las propiedades se registran solo por su código de la inmobiliaria (`DOM-000001`); fotos, fichas y PDF quedan en el sistema de la empresa.

## Qué incluye

Pensado primero para el celular, siempre en modo oscuro: botones grandes, navegación abajo con 5 pestañas y un botón **+** siempre a mano.

- **Hoy:** saludo, contadores (atrasados, para hoy, visitas de la semana) y solo las listas que tienen algo. Si está todo al día, lo dice. El número rojo en la pestaña "Hoy" son los pendientes.
- **Clientes:** buscador (nombre, celular, código DOM, zona, etiqueta) y filtros rápidos en chips: Activos, Pendientes, Calientes, cada etapa y Todos. Origen y orden en "Más filtros".
- **Ficha del cliente:** WhatsApp y Llamar arriba; nombre, celular, origen e interés (🔥/🌤/❄) con un toque; etapa en botones; próximo seguimiento con atajos (Hoy, Mañana, 3 días, 1 semana); qué busca y notas. Los datos secundarios (celular 2, dormitorios, forma de pago, etiquetas) quedan en "Más datos". Propiedades por código, botón **Agendar visita** e historial. El botón **Guardar** está abajo, al alcance del pulgar.
- **Captación:** los inmuebles que estás captando y con qué propietario (nombre y celular con WhatsApp/Llamar), cómo la conseguiste, operación, tipo, zona, dirección, precio, código DOM cuando ya está publicada, exclusiva, etapa (Prospecto → Contactado → Visita → Documentos → Captada → Cerrada / Perdida), fecha de captación, próximo seguimiento, documentos recibidos (folio real, testimonio, plano, impuestos, CI, catastro), notas e historial. Los seguimientos de captaciones también aparecen en **Hoy**.
- **Visitas:** agenda por cliente y código; el botón + crea una visita. Las que quedaron sin marcar muestran "¿Se realizó?".
- **Reportes → Semanal** (lunes a domingo, para el reporte del domingo): los 4 KPI del líder (**captaciones, clientes nuevos, visitas y cierres**) comparados con la semana anterior, las últimas 8 semanas, tortas de clientes nuevos por origen, visitas por estado y captaciones por tipo, y la lista de captaciones y cierres. Con las flechas ves semanas anteriores.
  - **Compartir imagen del reporte:** genera una imagen con los KPI y las tortas para mandarla por WhatsApp.
  - **Enviar resumen por WhatsApp:** el mismo reporte en texto.
  - **Excel: KPI de las últimas 12 semanas** y **Excel: detalle de esta semana** (una fila por captación, cliente, visita o cierre, con su origen/estado/tipo) para armar tus propias tortas.
- **Reportes → General:** por mes o año: captaciones, clientes nuevos, visitas, cierres, comisión, tasa de cierre, embudos y motivos de pérdida.

### Cómo se cuentan los KPI

- **Captaciones:** las que pasaron a "Captada" (o "Cerrada") con fecha de captación en esa semana.
- **Clientes nuevos:** los creados en esa semana.
- **Visitas:** las de esa semana que no fueron canceladas (se indica cuántas se realizaron).
- **Cierres:** clientes en etapa "Cerrado" con fecha de cierre en esa semana.
- **Ajustes** (icono arriba a la derecha): tu nombre (sale en el reporte), saludo de WhatsApp, tipo de cambio, comisión, inicio de sesión para sincronizar, respaldos y exportación de clientes y captaciones a Excel (CSV).
- El botón **atrás** del celular cierra la ficha abierta y avisa si hay cambios sin guardar.

### Códigos de propiedad

Puedes escribir `DOM-000123`, `dom-123` o solo `123`: siempre se guarda como `DOM-000123` (6 dígitos).

### Automatismos

- Al tocar **WhatsApp** o **Llamar**, se registra en el historial; si el cliente era "Nuevo", pasa a "Contactado" y se programa el siguiente seguimiento (puedes desactivarlo en Ajustes).
- Al agendar una visita, el código se añade a la ficha del cliente y su etapa pasa a "Visita".
- Al marcar un cliente como **Cerrado** puedes anotar el código, el monto y el porcentaje; la comisión se calcula sola (en Bs, usando el tipo de cambio de Ajustes) y alimenta las estadísticas.
- Avisa si ya existe un cliente con el mismo celular.

## Instalar en el celular

1. Publica la carpeta en GitHub Pages: en el repositorio, ve a Settings → Pages, elige la rama y la carpeta `/(root)`.
2. En el celular, abre la dirección `https://…github.io/…` con **Chrome**.
3. En el menú ⋮, toca **Instalar aplicación** (o "Agregar a pantalla principal").

Queda con su icono, se abre a pantalla completa y funciona sin internet. Las actualizaciones llegan solas: aparece un aviso de "versión nueva".

> **¿Y una APK?** Una APK construida desde este mismo código es segura, pero no protege más tus datos y habría que reinstalarla en cada actualización. Lo que evita perder datos es la sincronización con Firebase (abajo).

## Sincronizar tus dos celulares (Firebase, gratis)

1. En console.firebase.google.com, crea un proyecto y luego una **app web** (icono `</>`).
2. Activa **Firestore Database**. En la pestaña Reglas, pega el contenido de `firestore.rules` y publica.
3. En **Authentication → Sign-in method**, activa **Google**. En Configuración → Dominios autorizados, agrega `tu-usuario.github.io`.
4. Copia los valores de `firebaseConfig` al inicio de `firebase.js` (reemplaza los `PEGAR`) y vuelve a publicar.
5. En la app, entra a **Ajustes** y toca **Iniciar sesión con Google** con la misma cuenta en los dos celulares. El punto verde junto al título indica que está sincronizado.

Ahorro de datos: al abrir la app se consulta un solo documento pequeño y se bajan solo los clientes que cambiaron. Al guardar se sube solo el cliente modificado. El SDK de Firebase se descarga una vez y solo si está configurado. Sin configurar Firebase, la app funciona igual, pero los datos quedan solo en ese dispositivo: descarga respaldos JSON de vez en cuando desde Ajustes.

## Al publicar cambios

Cambia el número de `CACHE` en `service-worker.js` (por ejemplo `crm-clientes-v12`) para que los celulares reciban el aviso de versión nueva.
