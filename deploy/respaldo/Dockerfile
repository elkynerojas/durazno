# Servicio de respaldo de docker-compose.coolify.yml: los scripts van dentro de la imagen.
FROM postgis/postgis:18-3.6
COPY *.sh /respaldo/
ENTRYPOINT ["sh", "/respaldo/programar.sh"]
