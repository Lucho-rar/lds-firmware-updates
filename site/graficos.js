// Gráficos interactivos de la web. Cada uno reproduce una regla real del
// firmware; los datos que muestran son de ejemplo.
"use strict";

const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

function crear(etiqueta, clase, texto) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
}

function boton(texto, alTocar) {
  const b = crear("button", "", texto);
  b.type = "button";
  b.onclick = alTocar;
  return b;
}

function botonera(...botones) {
  const d = crear("div", "botones");
  d.append(...botones);
  return d;
}

function crearEstado() {
  const p = crear("p", "estado");
  p.setAttribute("role", "status");
  return { p, decir(texto, mal = false) { p.textContent = texto; p.classList.toggle("mal", mal); } };
}

// Llama a `cuadro(ms desde el anterior)` solo mientras `e` está en pantalla.
function animar(e, cuadro) {
  let pedido = 0, antes = 0;
  const paso = (t) => {
    cuadro(Math.min(t - (antes || t), 50));
    antes = t;
    pedido = requestAnimationFrame(paso);
  };
  new IntersectionObserver(([v]) => {
    cancelAnimationFrame(pedido);
    antes = 0;
    if (v.isIntersecting) pedido = requestAnimationFrame(paso);
  }).observe(e);
}

/* ---- superficie del lago, con la boya ---- */
function agua(lienzo) {
  const c = lienzo.getContext("2d");
  const N = 180, alto = new Float32Array(N), vel = new Float32Array(N);
  let ancho = 0, altura = 0, reloj = 0, xAntes = null;

  const medir = () => {
    const r = lienzo.getBoundingClientRect(), d = devicePixelRatio || 1;
    ancho = r.width; altura = r.height;
    lienzo.width = ancho * d; lienzo.height = altura * d;
    c.setTransform(d, 0, 0, d, 0, 0);
    dibujar();
  };
  const nivel = (x) => {
    const p = Math.max(0, Math.min(N - 1.001, x / ancho * (N - 1))), i = Math.floor(p);
    const onda = alto[i] + (alto[i + 1] - alto[i]) * (p - i);
    return altura * .56 + onda + Math.sin(x / 95 + reloj / 900) * 5 + Math.sin(x / 41 - reloj / 700) * 2;
  };
  const trazar = () => {
    c.beginPath();
    for (let x = 0; x <= ancho; x += 4) c.lineTo(x, nivel(x));
    c.lineTo(ancho, nivel(ancho));
  };
  function dibujar() {
    c.clearRect(0, 0, ancho, altura);
    const bx = ancho * (ancho < 760 ? .7 : .74), by = nivel(bx);
    const giro = Math.atan2(nivel(bx + 22) - nivel(bx - 22), 44);

    trazar();
    c.lineTo(ancho, altura); c.lineTo(0, altura); c.closePath();
    c.fillStyle = "#0d2f45"; c.fill();
    trazar();
    c.strokeStyle = "#6ccbf7"; c.lineWidth = 3; c.stroke();

    // cadena de sensores
    c.strokeStyle = "#6ccbf780"; c.lineWidth = 2;
    c.beginPath(); c.moveTo(bx, by); c.lineTo(bx, altura); c.stroke();
    c.fillStyle = "#6ccbf7";
    for (let y = by + 30; y < altura; y += 22) { c.beginPath(); c.arc(bx, y, 4, 0, 7); c.fill(); }

    c.save();
    c.translate(bx, by); c.rotate(giro);
    c.fillStyle = "#eef6fb";
    c.beginPath(); c.roundRect(-34, -10, 68, 20, 8); c.fill();
    c.fillRect(-2, -62, 4, 52);
    c.fillStyle = "#2b7fae"; // panel solar
    c.beginPath(); c.moveTo(6, -18); c.lineTo(30, -18); c.lineTo(22, -42); c.lineTo(6, -42); c.fill();
    const prendida = !quieto && reloj % 2400 < 260; // baliza
    c.fillStyle = prendida ? "#ffb454" : "#7a5a2c";
    if (prendida) { c.shadowColor = "#ffb454"; c.shadowBlur = 24; }
    c.beginPath(); c.arc(0, -66, 6, 0, 7); c.fill();
    c.restore();
  }
  const empujar = (x, fuerza) => {
    const i = Math.round(x / ancho * (N - 1));
    for (let k = -5; k <= 5; k++) if (vel[i + k] !== undefined) vel[i + k] += fuerza * Math.cos(k / 5 * Math.PI / 2);
  };

  new ResizeObserver(medir).observe(lienzo);
  if (quieto) return;
  lienzo.onpointermove = (e) => {
    if (xAntes !== null) empujar(e.offsetX, Math.min(Math.abs(e.offsetX - xAntes), 30) * .07);
    xAntes = e.offsetX;
  };
  lienzo.onpointerleave = () => { xAntes = null; };
  lienzo.onpointerdown = (e) => empujar(e.offsetX, 9);
  animar(lienzo, (ms) => {
    reloj += ms;
    for (let i = 0; i < N; i++) {
      const izq = alto[i - 1] ?? alto[i], der = alto[i + 1] ?? alto[i];
      vel[i] = (vel[i] + (izq + der - 2 * alto[i]) * .2 - alto[i] * .006) * .98;
    }
    for (let i = 0; i < N; i++) alto[i] += vel[i];
    dibujar();
  });
}

/* ---- mide: los 17 termistores de la cadena ---- */
function perfil(caja) {
  const TOTAL = 17;
  const temperatura = {
    verano: (i) => 11 + 13 / (1 + Math.exp((i - 7) * .9)),
    invierno: (i) => 10.4 - i * .03,
  };
  const X = (t) => 90 + (t - 8) * 29, Y = (i) => 24 + i * 16;
  let epoca = "verano", elegido = 6;
  const estado = crearEstado();
  const dibujo = crear("div");
  const control = crear("input");
  Object.assign(control, { type: "range", min: 1, max: TOTAL, value: elegido + 1 });
  control.setAttribute("aria-label", "Sensor de la cadena, de la superficie al fondo");

  const pintar = () => {
    const t = temperatura[epoca];
    const curva = Array.from({ length: TOTAL }, (_, i) => `${X(t(i)).toFixed(1)},${Y(i)}`).join(" ");
    const puntos = Array.from({ length: TOTAL }, (_, i) =>
      `<circle cx="40" cy="${Y(i)}" r="${i === elegido ? 8 : 4.5}" fill="${i === elegido ? "#fff" : "#6ccbf7"}"/>`).join("");
    const x = X(t(elegido)), y = Y(elegido);
    dibujo.innerHTML = `<svg viewBox="0 0 640 304" aria-hidden="true">
      <path d="M10 8q15-9 30 0t30 0" fill="none" stroke="#6ccbf7" stroke-width="3"/>
      <path d="M40 12V288" stroke="#6ccbf780" stroke-width="2"/>${puntos}
      <polyline points="${curva}" fill="none" stroke="#6ccbf7" stroke-width="3" stroke-linejoin="round"/>
      <path d="M52 ${y}H${x}" stroke="#fff" stroke-dasharray="3 5"/>
      <circle cx="${x}" cy="${y}" r="6" fill="#fff"/>
      <text x="${x + 14}" y="${y + 26}" fill="#fff" font-size="19">${t(elegido).toFixed(1)} °C</text></svg>`;
    estado.decir(`sensor ${elegido + 1} de ${TOTAL}: ${t(elegido).toFixed(1)} °C. ` + (epoca === "verano"
      ? "Agua cálida arriba y fría abajo: el lago está estratificado."
      : "Casi la misma temperatura en toda la columna: el lago está mezclado."));
    for (const b of botones) b.setAttribute("aria-pressed", b.textContent === epoca);
    control.value = elegido + 1;
  };
  const elegir = (e) => {
    const r = dibujo.getBoundingClientRect();
    const i = Math.round(((e.clientY - r.top) / r.height * 304 - 24) / 16);
    elegido = Math.max(0, Math.min(TOTAL - 1, i));
    pintar();
  };
  dibujo.onpointermove = elegir;
  dibujo.onpointerdown = elegir;
  control.oninput = () => { elegido = control.value - 1; pintar(); };
  const botones = ["verano", "invierno"].map((n) => boton(n, () => { epoca = n; pintar(); }));
  caja.append(crear("p", "pista", "recorre la cadena de termistores. datos de ejemplo."), dibujo, control, estado.p, botonera(...botones));
  pintar();
}

/* ---- guarda: el registro de la SD, con el mismo header y CRC32 del firmware ---- */
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function registro(caja) {
  const HEADER = 24, POS_CRC = 20;
  const datos = new TextEncoder().encode("pH 7.84  18.4 C");
  const original = new Uint8Array(HEADER + datos.length), v = new DataView(original.buffer);
  v.setUint32(0, 0x5253444c, true); // "LDSR"
  v.setUint16(4, 1, true);
  v.setUint16(6, HEADER, true);
  v.setUint32(8, datos.length, true);
  v.setUint32(12, 1042, true); // número de secuencia
  original.set(datos, HEADER);
  const calcular = (r) => crc32([...r.subarray(0, POS_CRC), ...r.subarray(HEADER)]);
  v.setUint32(POS_CRC, calcular(original), true);

  const actual = original.slice();
  const hex = (n, largo) => n.toString(16).padStart(largo, "0");
  const estado = crearEstado();
  const grilla = crear("div", "bytes");
  const celdas = Array.from(actual, (_, i) => {
    const b = boton("", () => { actual[i] ^= 1; pintar(); });
    b.className = i >= HEADER ? "dato" : i >= POS_CRC ? "crc" : "";
    return b;
  });
  const reparar = boton("restaurar", () => { actual.set(original); pintar(); });
  const pintar = () => {
    celdas.forEach((b, i) => {
      b.textContent = hex(actual[i], 2);
      b.classList.toggle("roto", actual[i] !== original[i]);
      b.setAttribute("aria-label", `byte ${i}: ${hex(actual[i], 2)}, cambiar un bit`);
    });
    const guardado = new DataView(actual.buffer).getUint32(POS_CRC, true), cuenta = calcular(actual);
    const bien = guardado === cuenta;
    reparar.disabled = actual.every((b, i) => b === original[i]);
    estado.decir(`CRC guardado ${hex(guardado, 8)}, calculado ${hex(cuenta, 8)}. ` +
      (bien ? "Coinciden: el registro se publica." : "No coinciden: registro corrupto, no se publica."), !bien);
  };
  grilla.append(...celdas);
  caja.append(crear("p", "pista", "toca un byte para dañarlo, como haría una SD con fallas."), grilla, estado.p, botonera(reparar));
  pintar();
}

/* ---- envía: pendientes en la SD y modo dual ---- */
function envio(caja) {
  const UMBRAL = 3; // FTP_FALLBACK_PENDING_THRESHOLD
  let senal = true, pendientes = 0, enviados = 0;
  const estado = crearEstado();
  const ruta = crear("div", "ruta"), sd = crear("div", "caja"), enlace = crear("div", "enlace"), servidor = crear("div", "caja");
  ruta.append(sd, enlace, servidor);
  const pintar = () => {
    const fichas = crear("div", "fichas");
    for (let i = 0; i < pendientes; i++) fichas.append(crear("i"));
    sd.replaceChildren(crear("b", "", "tarjeta SD"), `${pendientes} ${pendientes === 1 ? "pendiente" : "pendientes"}`, fichas);
    servidor.replaceChildren(crear("b", "", "servidor"), `${enviados} ${enviados === 1 ? "recibido" : "recibidos"}`);
    enlace.classList.toggle("cortado", !senal);
    corte.textContent = senal ? "cortar la señal" : "devolver la señal";
    medir.disabled = !senal && pendientes >= 24;
  };
  const medir = boton("hacer una medición", () => {
    pendientes++;
    if (!senal) {
      estado.decir("Sin señal: el registro queda guardado en la SD.", true);
    } else {
      const n = pendientes, cuantos = n === 1 ? "1 registro enviado" : `${n} registros enviados`;
      enviados += n;
      pendientes = 0;
      estado.decir(n > UMBRAL ? `${cuantos} juntos por FTP, porque había más de ${UMBRAL} pendientes.` : `${cuantos} por MQTT.`);
    }
    pintar();
  });
  const corte = boton("", () => {
    senal = !senal;
    estado.decir(senal ? "Volvió la señal: lo pendiente sale en el próximo ciclo." : "Señal cortada. El equipo sigue midiendo.", !senal);
    pintar();
  });
  caja.append(crear("p", "pista", "modo dual: corta la señal, mide varias veces y devuélvela."), ruta, estado.p, botonera(medir, corte));
  estado.decir("Con señal, cada medición sale en su ciclo.");
  pintar();
}

/* ---- se recupera: supervisión de tareas ---- */
function watchdog(caja) {
  const VENTANA = 60, RAPIDO = 12; // segundos de plazo; cuánto se acelera el tiempo
  const estado = crearEstado();
  const filas = crear("div");
  let colgada = null, reiniciando = false;
  const tareas = [["medición", 9], ["guardado", 14], ["envío", 19]].map(([nombre, ritmo]) => {
    const fila = crear("div", "tarea"), barra = crear("div", "barra"), relleno = crear("i"), valor = crear("span");
    barra.append(relleno);
    fila.append(crear("span", "", nombre), barra, valor);
    filas.append(fila);
    const t = { nombre, ritmo, seg: 0, barra, relleno, valor };
    t.boton = boton(`colgar ${nombre}`, () => {
      colgada = t;
      t.barra.classList.add("mal");
      for (const o of tareas) o.boton.disabled = true;
      estado.decir(`La tarea de ${nombre} dejó de responder. Corre el plazo de ${VENTANA} s.`, true);
    });
    return t;
  });
  const normal = "Todas las tareas avisan a tiempo: el watchdog no actúa.";
  const reiniciar = async () => {
    reiniciando = true;
    const nombre = colgada.nombre;
    estado.decir("Plazo vencido: el watchdog reinicia el equipo.", true);
    await esperar(1800);
    for (const t of tareas) { t.seg = 0; t.barra.classList.remove("mal"); t.boton.disabled = false; }
    colgada = null;
    reiniciando = false;
    estado.decir(`Equipo en marcha. Causa informada: watchdog, tarea de ${nombre}.`);
  };
  caja.append(crear("p", "pista", `cuelga una tarea. tiempo acelerado ${RAPIDO} veces.`), filas, estado.p, botonera(...tareas.map((t) => t.boton)));
  estado.decir(normal);
  animar(caja, (ms) => {
    if (reiniciando) return;
    for (const t of tareas) {
      t.seg += ms / 1000 * RAPIDO;
      if (t !== colgada && t.seg > t.ritmo) t.seg = 0;
      t.seg = Math.min(t.seg, VENTANA);
      t.relleno.style.transform = `scaleX(${t.seg / VENTANA})`;
      t.valor.textContent = `${Math.floor(t.seg)} s`;
    }
    if (colgada && colgada.seg >= VENTANA) reiniciar();
  });
}

/* ---- se actualiza: slots A/B del bootloader ---- */
function slots(caja) {
  const INTENTOS = 3; // FW_MAX_BOOT_ATTEMPTS
  const estado = crearEstado();
  const grilla = crear("div", "par");
  const cajas = [crear("div"), crear("div")];
  grilla.append(...cajas);
  let activo = 0, version = 1;
  const pintar = (candidato) => cajas.forEach((c, i) => {
    const nueva = candidato && i !== activo;
    c.className = "caja" + (i === activo ? " activo" : nueva ? " candidato" : "");
    const detalle = i === activo ? `versión ${version}, estable` : nueva ? `versión ${version + 1}, a prueba` : respaldo;
    c.replaceChildren(crear("b", "", `slot ${"AB"[i]}`), detalle);
  });
  let respaldo = "vacío";
  const cargar = async (anda) => {
    for (const b of botones) b.disabled = true;
    pintar(true);
    estado.decir(`La versión ${version + 1} se escribe en el slot ${"AB"[1 - activo]}. La estable no se toca.`);
    await esperar(2200);
    if (anda) {
      estado.decir("Arranca la versión nueva. Si funciona unos 30 s, se confirma.");
      await esperar(2400);
      respaldo = `versión ${version}, respaldo`;
      activo = 1 - activo;
      version++;
      estado.decir(`Versión ${version} confirmada. La anterior queda de respaldo.`);
    } else {
      for (let i = 1; i <= INTENTOS; i++) {
        estado.decir(`Intento ${i} de ${INTENTOS}: la versión nueva no arranca bien.`, true);
        await esperar(1300);
      }
      respaldo = "vacío";
      estado.decir(`Versión descartada. El equipo vuelve solo a la versión ${version}.`);
    }
    pintar(false);
    for (const b of botones) b.disabled = false;
  };
  const botones = [boton("cargar una versión buena", () => cargar(true)), boton("cargar una que falla", () => cargar(false))];
  caja.append(crear("p", "pista", "prueba una actualización y mira qué slot queda activo."), grilla, estado.p, botonera(...botones));
  estado.decir("El equipo corre desde el slot A.");
  pintar(false);
}

const graficos = { perfil, registro, envio, watchdog, slots };
agua(document.getElementById("agua"));
for (const caja of document.querySelectorAll("[data-grafico]")) {
  const nombre = caja.dataset.grafico;
  if (!graficos[nombre]) { console.warn(`gráfico desconocido: ${nombre}`); continue; }
  caja.classList.add(nombre);
  graficos[nombre](caja);
}
