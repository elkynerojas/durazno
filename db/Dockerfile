# PostGIS con los scripts de inicio dentro de la imagen (docker-compose.coolify.yml): en un
# servidor compartido no se montan carpetas del servidor.
FROM postgis/postgis:18-3.6
COPY init/ /docker-entrypoint-initdb.d/
