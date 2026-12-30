# guarda

Primero a la tarjeta SD, después a la red. Quedarse sin señal no es perder datos.

grafico: registro

---

| | |
|---|---|
| registros verificados | cada uno lleva número de secuencia y CRC32 |
| datos corruptos | se detectan antes de publicarlos |
| envíos pendientes | quedan en la SD y salen en el próximo ciclo |
| falla de la SD | conserva una copia en RAM para seguir enviando |
