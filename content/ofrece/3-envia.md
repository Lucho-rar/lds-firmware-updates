# envía

Por red celular, con el protocolo que use tu servidor.

grafico: envio

---

| | |
|---|---|
| MQTT | reintenta solo los tópicos que fallaron |
| FTP | sube los datos juntos, con un registro de cada sesión |
| modo dual | usa MQTT y pasa a FTP si se acumulan pendientes |
| hora | sincroniza el reloj por NTP |
