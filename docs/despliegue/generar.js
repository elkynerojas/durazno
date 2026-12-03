// Documento del despliegue de SIDURAF en el Coolify del ISER (diciembre de 2026), en Word.
//
//   NODE_PATH=<carpeta con node_modules/docx> node docs/despliegue/generar.js \
//       docs/despliegue/Despliegue_Coolify_SIDURAF.docx
//
// DESPLIEGUE_TITULOS=<json> guarda los títulos; DESPLIEGUE_TOC=<json> escribe el índice con esas
// páginas en lugar del campo de Word (dos pasadas, como docs/manual/generar-pdf.sh).
const path = require('path')

const { crear } = require('../docx-comun')

const IMG = process.env.DESPLIEGUE_IMG || path.join(__dirname, '..', 'manual', 'img')
const base = crear({ imagenes: IMG })
const { h1, h2, nota, codigo, espacio, portada, indice, documento, guardar } = base

// Los identificadores con guion bajo van como código para que runs() no los tome por cursiva.
const literal = (texto) =>
  String(texto)
    .split(/(`[^`]+`)/)
    .map((t) => (t.startsWith('`') ? t : t.replace(/[A-Za-z0-9.]*_[A-Za-z0-9_.]*/g, (x) => `\`${x}\``)))
    .join('')
const p = (texto, opciones) => base.p(literal(texto), opciones)
const vinetas = (items) => base.vinetas(items.map(literal))
const pasos = (items) => base.pasos(items.map(literal))
const tabla = (encabezados, filas, anchos, opciones) =>
  base.tabla(encabezados, filas.map((f) => f.map(literal)), anchos, opciones)

const URL = 'https://siduraf.redsoftdevelopers.com'

const contenido = [
  ...portada({
    logo: 'logo.png',
    titulo: 'SIDURAF',
    subtitulo: 'Despliegue en la plataforma Coolify del ISER',
    lineas: [
      'Sistema de Información del Durazno para el Registro y Análisis Fitosanitario',
      'Registro técnico del despliegue y guía de operación',
    ],
    pie: ['Semillero ORION · ISER', 'Diciembre de 2026'],
  }),
  ...indice(process.env.DESPLIEGUE_TOC),

  // 1 ──────────────────────────────────────────────────────────────────────────────────────
  h1('1. Resumen'),
  p(
    `El 2 de diciembre de 2026 SIDURAF se trasladó de Google Cloud a la plataforma **Coolify** ` +
      `que el ISER ofrece a sus grupos de investigación (https://temis.iser.edu.co). Desde ese día ` +
      `el aplicativo funciona en **${URL}**, con certificado HTTPS de Let's Encrypt. La dirección ` +
      `anterior, https://persica.redsoftdevelopers.com, sigue redirigiendo al dominio nuevo para que ` +
      `los códigos QR ya impresos en las trampas no dejen de funcionar.`,
  ),
  p(
    'Este documento registra cómo se hizo el despliegue: qué se cambió en el repositorio, cómo se ' +
      'configuró la aplicación en Coolify, cómo se movió el dominio, qué se verificó, qué problemas ' +
      'aparecieron y cómo se opera el sistema desde ahora.',
  ),
  ...tabla(
    ['Dato', 'Valor'],
    [
      ['Aplicativo', 'SIDURAF (backend FastAPI + PostGIS, frontend React)'],
      ['Dirección pública', URL],
      ['Dirección anterior', 'https://persica.redsoftdevelopers.com (redirige con 301)'],
      ['Plataforma', 'Coolify v4.7.10 en https://temis.iser.edu.co'],
      ['Equipo / proyecto / entorno', 'PROYECTO DURAZNO / Durazno / production'],
      ['Aplicación en Coolify', '`durazno:main` (build pack Docker Compose)'],
      ['Servidor', '`temis-durazno` (compartido, administrado por el ISER), IP 162.35.104.204'],
      ['Código fuente', 'Repositorio GitHub `elkynerojas/durazno`, rama `main`'],
      ['Archivo de despliegue', '`docker-compose.coolify.yml`'],
      ['DNS', 'Hostinger (zona redsoftdevelopers.com)'],
    ],
    [2900, 6460],
    { leyendaTabla: 'Datos generales del despliegue' },
  ),
  nota(
    'por decisión del equipo **no se migraron los datos** que había en Google Cloud. La base de ' +
      'Coolify arrancó vacía y se le cargaron los datos de demostración (sección 7). El proyecto de ' +
      'Google Cloud se eliminó el mismo día (sección 10).',
    'Importante',
  ),

  // 2 ──────────────────────────────────────────────────────────────────────────────────────
  h1('2. Arquitectura del despliegue'),
  p(
    'Coolify construye las imágenes a partir del repositorio y levanta los contenedores definidos ' +
      'en `docker-compose.coolify.yml`. Delante de todo está **Traefik**, el proxy de Coolify, que ' +
      'es único y compartido por todas las aplicaciones del servidor: recibe el tráfico en los ' +
      'puertos 80 y 443, obtiene los certificados de Let\'s Encrypt y envía cada dominio al servicio ' +
      'que corresponde. SIDURAF no publica puertos propios en el servidor.',
  ),
  ...codigo(
    [
      'Navegador / app móvil',
      '   │  https://siduraf.redsoftdevelopers.com  (DNS Hostinger → 162.35.104.204)',
      '   ▼',
      'Traefik (Coolify, compartido)  ── TLS de Let\'s Encrypt',
      '   │  http, puerto 80 de la red interna',
      '   ▼',
      'nginx  ── frontend compilado (SPA), cabeceras de seguridad, límite de intentos',
      '   │  /api/  →  http://api:8000',
      '   ▼',
      'api (FastAPI, usuario 10001)  ──  volumen «evidencias» (fotos de hallazgos)',
      '   │',
      '   ▼',
      'db (PostgreSQL 18 + PostGIS 3.6)  ──  volumen «pgdata»',
      '   ▲',
      'respaldo (pg_dump diario 02:00)  ──  volumen «respaldos» (14 días)',
    ].join('\n'),
  ),
  ...tabla(
    ['Servicio', 'Se construye desde', 'Función', 'Datos persistentes'],
    [
      ['`db`', '`db/Dockerfile` (postgis/postgis:18-3.6 + scripts de inicio)', 'Base de datos con PostGIS y zona horaria America/Bogota', 'Volumen `pgdata`'],
      ['`api`', '`backend/Dockerfile` (solo dependencias de ejecución)', 'API REST /api/v1; aplica las migraciones de Alembic al arrancar', 'Volumen `evidencias`'],
      ['`nginx`', '`nginx/Dockerfile.coolify` (compila el frontend)', 'Sirve la SPA, reenvía /api a la API, cabeceras de seguridad y límite de intentos de inicio de sesión', '—'],
      ['`respaldo`', '`deploy/respaldo/Dockerfile`', 'Copia diaria de la base con pg_dump; conserva 14 días', 'Volumen `respaldos`'],
    ],
    [1150, 2700, 3510, 2000],
    { leyendaTabla: 'Servicios del stack en Coolify', tamanoLetra: 18 },
  ),
  h2('2.1 Diferencias con el despliegue anterior en Google Cloud'),
  ...tabla(
    ['Aspecto', 'Google Cloud (hasta nov. 2026)', 'Coolify del ISER'],
    [
      ['Servidor', 'VM propia e2-small, administrada por el equipo', 'Servidor compartido, administrado por el ISER'],
      ['Certificados', 'certbot dentro del stack', 'Traefik de Coolify'],
      ['Puertos', 'nginx publicaba 80 y 443', 'Ninguno: Traefik enruta por dominio'],
      ['Archivo', '`docker-compose.prod.yml`', '`docker-compose.coolify.yml`'],
      ['Variables', 'Archivo `.env` en el servidor', 'Panel de Coolify (Environment Variables)'],
      ['Claves', 'Generadas a mano con openssl', 'Generadas por Coolify (variables `SERVICE_PASSWORD_64_*`)'],
      ['Actualizar', 'Script `deploy/gcp/instalar-servidor.sh` por SSH', 'Push a `main` y Redeploy en el panel'],
      ['Acceso a la terminal', 'SSH a la VM', 'Terminal web de Coolify por contenedor'],
    ],
    [1900, 3730, 3730],
    { leyendaTabla: 'Comparación entre los dos despliegues', tamanoLetra: 18 },
  ),

  // 3 ──────────────────────────────────────────────────────────────────────────────────────
  h1('3. Preparación del repositorio'),
  h2('3.1 Reglas del servidor compartido'),
  p(
    'El manual de usuario de Coolify que entregó el ISER fija reglas para el servidor compartido. ' +
      'El stack de producción que usábamos en Google Cloud no las cumplía, así que se preparó una ' +
      'variante nueva sin tocar la anterior:',
  ),
  ...vinetas([
    'No publicar puertos del servidor hacia 80, 443 ni 2200: se publica solo por dominio.',
    'No montar directorios del servidor dentro de los contenedores (ni `/var/run/docker.sock`).',
    'No pulsar Start, Restart ni Stop Proxy, ni editar el servidor: el proxy y el servidor son de todos.',
    'Guardar los secretos como variables de entorno, nunca en el código ni en el Dockerfile.',
    'Guardar en volúmenes todo lo que deba sobrevivir a un nuevo despliegue.',
  ]),
  h2('3.2 Archivos nuevos y modificados'),
  ...tabla(
    ['Archivo', 'Cambio'],
    [
      ['`docker-compose.coolify.yml`', 'Nuevo. Stack para Coolify: sin certbot, sin `ports:`, sin red con IP fija ni carpetas del servidor; volúmenes con nombre; variables obligatorias con `${VAR:?}`; claves generadas por Coolify; healthchecks de `api` y `nginx`; `expose: 80` en nginx.'],
      ['`nginx/Dockerfile.coolify`', 'Nuevo. Compila el frontend y lo sirve con nginx solo por HTTP (Traefik termina TLS).'],
      ['`nginx/coolify/default.conf.template`', 'Nuevo. Toma la IP real del cliente de X-Forwarded-For, conserva el esquema https que informa Traefik, redirige el dominio anterior con 301 y mantiene el límite de 10 intentos por minuto en /api/v1/auth/token.'],
      ['`nginx/prod/proxy-api.conf`, `nginx/prod/default.conf.template`', 'X-Forwarded-Proto pasa a una variable (`$proto_cliente`) que define cada plantilla, para compartir el fragmento entre GCP y Coolify.'],
      ['`db/Dockerfile`', 'Nuevo. Mete en la imagen los scripts de `db/init` (extensión PostGIS y zona horaria de la base).'],
      ['`deploy/respaldo/Dockerfile`', 'Nuevo. Mete en la imagen los scripts de respaldo y restauración.'],
      ['`backend/Dockerfile`', 'Crea `/evidencias` con dueño 10001, para que el volumen nuevo herede ese dueño y la API pueda guardar fotos.'],
      ['`.env.coolify.example`', 'Nuevo. Referencia de las variables que se cargan en Coolify, sin valores secretos.'],
      ['`frontend/package-lock.json`', 'react-router 8.4.0 → 8.5.3 (avisos de seguridad GHSA-2rq8-3rm6-2w8f y GHSA-qhgm-jj2j-75wj), necesario para dejar en verde el análisis de seguridad del CI.'],
      ['`CLAUDE.md`', 'Producción documentada en Coolify; Google Cloud marcado como eliminado.'],
    ],
    [3100, 6260],
    { leyendaTabla: 'Cambios en el repositorio', tamanoLetra: 18 },
  ),
  h2('3.3 Decisiones técnicas'),
  ...vinetas([
    '**IP real del cliente.** Detrás de un proxy compartido todas las peticiones llegan con la IP de Traefik. nginx usa `set_real_ip_from` para las redes privadas de Docker y `real_ip_header X-Forwarded-For`; así el límite de intentos de nginx y el de la API cuentan por cliente y no bloquean a todos los usuarios a la vez.',
    '**Esquema https.** nginx recibe HTTP desde Traefik, pero le pasa a la API el esquema público (`X-Forwarded-Proto: https`), que es el que usa para las URL y la cookie segura.',
    '**Claves generadas por Coolify.** La contraseña de la base y la clave de firma de los JWT usan las variables mágicas `SERVICE_PASSWORD_64_POSTGRES` y `SERVICE_PASSWORD_64_JWT`: Coolify las genera (64 caracteres sin símbolos, seguros dentro de la URL de conexión) y las guarda. Nadie las copia ni las pega.',
    '**Archivos dentro de las imágenes.** Los scripts de inicio de la base y los de respaldo se copian en sus imágenes, porque en el servidor compartido no se montan carpetas.',
    '**Volúmenes con nombre** para la base (`pgdata`), las fotos (`evidencias`) y las copias (`respaldos`).',
  ]),
  h2('3.4 Ensayo local e integración continua'),
  p(
    'Antes de subirlo, el stack se levantó en un equipo de desarrollo con un proyecto de Compose ' +
      'aparte, un archivo de variables temporal y nginx publicado solo en 127.0.0.1:8088:',
  ),
  ...codigo(
    'docker compose -p siduraf-coolify-ensayo --env-file <variables> \\\n' +
      '  -f docker-compose.coolify.yml -f <override con puertos> up -d --build',
  ),
  p(
    'Se comprobaron la SPA, /api/v1/health, la redirección del dominio anterior, las cabeceras de ' +
      'seguridad, el 429 del límite de intentos, la IP real en nginx y en la API, la escritura en ' +
      '/evidencias con el usuario 10001, la copia de respaldo y la zona horaria de la base. Cada ' +
      'cambio pasó por una rama, el CI de GitHub (backend, frontend, E2E y seguridad) en verde y un ' +
      'merge fast-forward a `main`.',
  ),

  // 4 ──────────────────────────────────────────────────────────────────────────────────────
  h1('4. Configuración en Coolify'),
  p(
    'El administrador de la plataforma asignó el servidor `temis-durazno` al equipo, y la aplicación ' +
      '`durazno:main` ya estaba creada en el proyecto Durazno (entorno production) desde el ' +
      'repositorio público de GitHub. Sobre esa aplicación se hizo lo siguiente.',
  ),
  h2('4.1 Archivo de Compose'),
  ...pasos([
    'Aplicación → **General** → Build & deploy: en **Docker compose location** se cambió `/docker-compose.yml` (el de desarrollo) por `/docker-compose.coolify.yml`.',
    '**Save changes** y luego **Reload Compose** para que Coolify leyera el archivo nuevo y detectara servicios y variables.',
  ]),
  h2('4.2 Variables de entorno'),
  p(
    'En **Environment Variables → Developer View** se cargaron las variables de producción. Se ' +
      'quitaron las que había detectado del compose de desarrollo (E2E, pgAdmin, Vite), que no se usan.',
  ),
  ...tabla(
    ['Variable', 'Valor', 'Para qué sirve'],
    [
      ['`DOMINIO`', 'siduraf.redsoftdevelopers.com', 'Dominio principal (nginx)'],
      ['`DOMINIO_ANTERIOR`', 'persica.redsoftdevelopers.com', 'Dominio que nginx redirige al principal'],
      ['`QR_URL_BASE`', URL, 'Base de la URL de cada código QR'],
      ['`CORS_ORIGINS`', URL, 'Único origen del navegador autorizado a llamar la API'],
      ['`POSTGRES_USER` / `POSTGRES_DB`', 'icota / durazno_icota', 'Usuario y nombre de la base'],
      ['`TOKEN_MINUTOS`, `RENOVACION_DIAS`, `SESION_MAX_DIAS`', '15, 7, 30', 'Duración de la sesión'],
      ['`INTENTOS_MAXIMOS`, `INTENTOS_VENTANA_MINUTOS`', '5, 15', 'Límite de intentos fallidos por correo'],
      ['`DIAS_RETENCION`', '14', 'Días que se guardan las copias de la base'],
      ['`SERVICE_PASSWORD_64_POSTGRES`', 'Generada por Coolify', 'Contraseña de PostgreSQL (db, api y respaldo)'],
      ['`SERVICE_PASSWORD_64_JWT`', 'Generada por Coolify', 'Clave de firma de los tokens (SECRET_KEY)'],
    ],
    [3300, 2860, 3200],
    { leyendaTabla: 'Variables de entorno en Coolify', tamanoLetra: 18 },
  ),
  nota(
    'no regenere ni borre las variables `SERVICE_PASSWORD_64_*`. Si cambia la de la base, la API ' +
      'deja de conectarse a los datos existentes. Si cambia la de los JWT, se cierran todas las ' +
      'sesiones. Cualquier miembro del equipo de Coolify puede ver estos valores.',
    'Importante',
  ),
  h2('4.3 Dominios'),
  ...pasos([
    'Aplicación → **Domains** → **Add Domain**: servicio `nginx`, protocolo https, dominio `siduraf.redsoftdevelopers.com`, puerto **80**.',
    'Lo mismo para `persica.redsoftdevelopers.com` (también al servicio `nginx`, puerto 80): la redirección al dominio principal la hace nginx.',
    'Coolify agregó por su cuenta las variantes `www.siduraf…` y `www.persica…`, que no existen en el DNS, y se borraron (Domain actions → Delete, sin marcar «borrar el registro DNS»). Si quedan, Let\'s Encrypt puede fallar al emitir el certificado.',
    'Se dejó también el dominio de prueba `http://…162.35.104.204.sslip.io` que generó Coolify (Generate Domain) y que se usó antes del cambio de DNS.',
  ]),
  h2('4.4 Despliegue'),
  ...pasos([
    'Botón **Deploy**. Coolify clona el repositorio, construye las cuatro imágenes y arranca los contenedores; la API aplica las 24 migraciones de Alembic sobre la base vacía.',
    'Cada cambio posterior de variables o dominios quedó como «Changes pending» y se aplicó con **Redeploy**. Los volúmenes se conservan entre despliegues.',
  ]),

  // 5 ──────────────────────────────────────────────────────────────────────────────────────
  h1('5. Dominio, DNS y certificados'),
  p(
    'La zona `redsoftdevelopers.com` está en el DNS de Hostinger. Se cambiaron los dos registros A ' +
      'para que apunten al servidor de Coolify:',
  ),
  ...tabla(
    ['Tipo', 'Nombre', 'Antes (Google Cloud)', 'Ahora (Coolify)', 'TTL'],
    [
      ['A', 'siduraf', '34.138.170.192', '162.35.104.204', '3600'],
      ['A', 'persica', '34.138.170.192', '162.35.104.204', '3600'],
    ],
    [900, 1500, 2500, 2500, 1960],
    { leyendaTabla: 'Registros DNS' },
  ),
  p(
    'Con el DNS ya apuntando al servidor, Traefik obtuvo los certificados de Let\'s Encrypt para ' +
      'los dos dominios por el desafío HTTP-01. Traefik los renueva solo. La zona no tiene registros ' +
      'CAA que lo impidan.',
  ),
  nota(
    'en un próximo cambio de servidor conviene bajar el TTL a 300 segundos al menos una hora antes, ' +
      'para que el cambio llegue a todos los usuarios en minutos y no en una hora.',
  ),

  // 6 ──────────────────────────────────────────────────────────────────────────────────────
  h1('6. Verificación'),
  p('Las comprobaciones se hicieron contra el servidor real, primero en el dominio de prueba y luego en el definitivo.'),
  ...tabla(
    ['Comprobación', 'Cómo', 'Resultado'],
    [
      ['API y base de datos', 'GET /api/v1/health', '200: api ok, base de datos ok, PostGIS 3.6.4'],
      ['Frontend (SPA)', 'GET / y /mapa', '200'],
      ['Esquema OpenAPI', 'GET /api/v1/openapi.json', '200'],
      ['Certificados', 'openssl s_client a cada dominio', 'Let\'s Encrypt para siduraf. y persica., vence en marzo de 2027'],
      ['QR impresos', 'GET https://persica…/t/ABC', '301 a https://siduraf…/t/ABC'],
      ['HTTP a HTTPS', 'GET http://siduraf…/', 'Redirección a https'],
      ['Cabeceras de seguridad', 'Cabeceras de la respuesta', 'CSP, HSTS, X-Frame-Options, X-Content-Type-Options'],
      ['Límite de intentos', '8 inicios de sesión fallidos seguidos', '401 los primeros 5; 429 después'],
      ['IP real del cliente', 'Registros de la API en Coolify (Runtime Logs)', 'Aparece la IP pública del cliente, no la del proxy'],
      ['Origen autorizado', 'POST /auth/token con Origin del dominio real y de otro', '401 (credenciales) con el real; 403 con otro'],
      ['Migraciones', 'Registros de la API al arrancar', '24 migraciones aplicadas hasta la de HU-42'],
      ['Respaldo', 'Registros del servicio respaldo', 'Primera copia creada al arrancar'],
    ],
    [2300, 3300, 3760],
    { leyendaTabla: 'Pruebas del despliegue', tamanoLetra: 18 },
  ),

  // 7 ──────────────────────────────────────────────────────────────────────────────────────
  h1('7. Datos de demostración'),
  p(
    'Como no se migraron datos, la base se llenó con el predio de demostración del proyecto. Se ' +
      'ejecutó desde Coolify → **Terminal** → contenedor **api**, en dos pasos:',
  ),
  p(
    '**Paso 1.** Crear la cuenta de administrador. El script pide la contraseña en la terminal y la ' +
      'escribe la persona responsable; no queda en ningún registro:',
  ),
  ...codigo('python -m app.scripts.crear_usuario --correo <correo> --nombre "Administrador SIDURAF" --rol administrador'),
  p('**Paso 2.** Sembrar el predio de demostración con esa cuenta:'),
  ...codigo('ADMIN_CORREO=<correo> python -m app.scripts.sembrar_demostracion'),
  p(
    'Resultado: «Finca La Esperanza (demostración)» con 3 lotes, 6 trampas, 2 rutas, plan de ' +
      'actividades y 26 lecturas, más dos cuentas ficticias (una agrónoma y un técnico) con la misma ' +
      'contraseña del administrador. Todo se crea por la API, con sus validaciones.',
  ),

  // 8 ──────────────────────────────────────────────────────────────────────────────────────
  h1('8. Problemas encontrados y soluciones'),
  ...tabla(
    ['Problema', 'Causa', 'Solución'],
    [
      ['El equipo no veía ningún servidor en Coolify', 'El servidor aún no estaba asignado al equipo', 'El administrador de la plataforma asignó `temis-durazno`. Una llave privada no crea máquinas: en Coolify sirve como deploy key de un repositorio privado.'],
      ['La aplicación existente apuntaba al compose de desarrollo', 'Se creó con `/docker-compose.yml` por defecto', 'Se cambió a `/docker-compose.coolify.yml` y se recargó el compose.'],
      ['El CI quedó en rojo en el análisis de seguridad', 'Aviso nuevo de seguridad en react-router 8.0–8.5', 'Actualización a 8.5.3 con npm audit fix; CI en verde.'],
      ['Coolify advirtió que el puerto 80 no estaba declarado', 'nginx no tenía `expose`', 'Se agregó `expose: 80` al servicio nginx.'],
      ['Las claves secretas tenían que escribirse a mano en el panel', 'Variables obligatorias sin valor', 'Se reemplazaron por variables mágicas de Coolify, que las genera y guarda.'],
      ['No se podía iniciar sesión en el dominio de prueba', 'La API rechaza con 403 los POST cuyo Origin no esté en `CORS_ORIGINS`', 'Se agregó el dominio de prueba mientras se usó y se quitó al pasar al dominio real.'],
      ['Coolify agregó dominios www que no existen', 'Comportamiento por defecto al agregar un dominio', 'Se borraron las variantes www antes de redesplegar.'],
      ['Los registros A se cambiaron antes de lo previsto (TTL de 1 hora)', 'Orden del corte', 'Se asignaron de inmediato los dominios en Coolify; los certificados se emitieron en minutos.'],
    ],
    [2700, 2900, 3760],
    { leyendaTabla: 'Problemas y soluciones', tamanoLetra: 18 },
  ),

  // 9 ──────────────────────────────────────────────────────────────────────────────────────
  h1('9. Operación y mantenimiento'),
  h2('9.1 Publicar una versión nueva'),
  ...pasos([
    'Integrar el cambio en la rama `main` de GitHub con el CI en verde.',
    'En Coolify, abrir la aplicación `durazno:main` y pulsar **Redeploy**. El repositorio no tiene webhook, así que Coolify no despliega solo.',
    'Revisar **Deployment Logs** (debe terminar en Success) y **Runtime Logs** del servicio api (migraciones y arranque).',
    'Comprobar https://siduraf.redsoftdevelopers.com/api/v1/health.',
  ]),
  h2('9.2 Comandos puntuales'),
  p('Coolify → Terminal → elegir el contenedor. Lo que se cambie en la terminal no sobrevive a un nuevo despliegue.'),
  ...tabla(
    ['Tarea', 'Contenedor', 'Comando'],
    [
      ['Crear un usuario', 'api', '`python -m app.scripts.crear_usuario --correo … --nombre … --rol …`'],
      ['Nombrar administrador', 'api', '`python -m app.scripts.crear_administrador <correo>`'],
      ['Copia manual de la base', 'respaldo', '`sh /respaldo/respaldar.sh`'],
      ['Ver copias', 'respaldo', '`ls -lh /respaldos`'],
      ['Restaurar una copia (detener antes la api)', 'respaldo', '`sh /respaldo/restaurar.sh /respaldos/<archivo>.dump`'],
      ['Consultar la base', 'db', '`psql -U icota -d durazno_icota`'],
    ],
    [3000, 1300, 5060],
    { leyendaTabla: 'Comandos de operación', tamanoLetra: 18 },
  ),
  h2('9.3 Respaldos'),
  p(
    'El servicio respaldo hace una copia de la base con pg_dump todos los días a las 02:00 (hora de ' +
      'Bogotá) y al arrancar, y borra las de más de 14 días. Las copias quedan en el volumen ' +
      '`respaldos`, en el mismo servidor. Las fotos de los hallazgos están en el volumen `evidencias`.',
  ),
  h2('9.4 Qué no hacer'),
  ...vinetas([
    'No pulsar Start, Restart o Stop Proxy ni cambiar el proxy del servidor: deja sin servicio a todas las aplicaciones del ISER.',
    'No editar ni borrar el servidor `temis-durazno`.',
    'No regenerar las variables `SERVICE_PASSWORD_64_*`.',
    'No borrar los volúmenes de la aplicación: ahí están la base, las fotos y las copias.',
    'No publicar puertos del servidor en el compose.',
  ]),

  // 10 ─────────────────────────────────────────────────────────────────────────────────────
  h1('10. Retiro de Google Cloud'),
  p(
    'Al quedar SIDURAF funcionando en Coolify, el equipo decidió no migrar los datos de Google Cloud ' +
      'y eliminar el proyecto `persica-iser` completo con `gcloud projects delete`. Con él se fueron la ' +
      'VM `persica` (que ya estaba detenida), su disco de 20 GB, los 7 snapshots diarios y su política, ' +
      'la IP fija 34.138.170.192 y las reglas de firewall.',
  ),
  nota(
    'Google conserva un proyecto eliminado unos 30 días (hasta cerca del 1 de enero de 2027). En ese ' +
      'plazo se puede recuperar con `gcloud projects undelete persica-iser`; después se borra para ' +
      'siempre, junto con los datos que tenía.',
    'Importante',
  ),
  p(
    'Los archivos `docker-compose.prod.yml`, `nginx/prod/` y `deploy/gcp/` siguen en el repositorio ' +
      'como referencia para montar el sistema en otro servidor propio.',
  ),

  // 11 ─────────────────────────────────────────────────────────────────────────────────────
  h1('11. Recomendaciones'),
  ...vinetas([
    '**Copia fuera del servidor.** Las copias diarias quedan en el mismo servidor. Conviene bajar una copia periódicamente (por ejemplo, cada semana) a un lugar externo.',
    '**Verificación en dos pasos.** Coolify avisa que hay miembros del equipo sin 2FA; conviene activarla en todas las cuentas que administran la aplicación.',
    '**Dominio de prueba.** El dominio sslip.io ya no se usa para iniciar sesión; se puede borrar de la lista de dominios.',
    '**Despliegue automático (opcional).** Conectar el repositorio con una GitHub App en Coolify permitiría desplegar al hacer push a `main`.',
    '**TTL del DNS.** Bajarlo a 300 segundos antes de cualquier cambio futuro de servidor.',
  ]),
  espacio(),
]

const salida = process.argv[2] || path.join(__dirname, 'Despliegue_Coolify_SIDURAF.docx')
guardar(
  documento({
    titulo: 'SIDURAF – Despliegue en Coolify',
    descripcion: 'Registro del despliegue de SIDURAF en la plataforma Coolify del ISER',
    encabezado: 'SIDURAF · Despliegue en Coolify del ISER',
    contenido,
  }),
  salida,
  process.env.DESPLIEGUE_TITULOS,
)
