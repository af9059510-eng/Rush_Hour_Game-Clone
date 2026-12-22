const canvas = document.getElementById('canvas-juego');
const ctx = canvas.getContext('2d');
const CELL_SIZE = canvas.width / 6; // 55px por celda si el canvas mide 330px

let autosActuales = [];
let movimientosActuales = 0;
let metaActual = 0;
let animandoVictoria = false;

// Cargar estrellas guardadas: ejemplo { "1": 3, "2": 2 }
let estrellasGuardadas = JSON.parse(localStorage.getItem('rushHour_estrellas')) || {};

// Modifica tu función iniciarNivel anterior para que cargue los datos del nivel:
function iniciarNivel(numero) {
  nivelActual = numero;
  movimientosActuales = 0;

  const nivelObj = NIVELES[numero - 1] || NIVELES[0];
  metaActual = nivelObj.meta || 10;
  autosActuales = JSON.parse(JSON.stringify(nivelObj.autos));

  document.getElementById('titulo-nivel').textContent = `Nivel ${nivelActual}`;
  document.getElementById('texto-movimientos').textContent = movimientosActuales;
  document.getElementById('texto-meta').textContent = metaActual;

  cambiarPantalla('pantalla-juego');
  dibujarTablero();
  cerrarModalVictoria();
}

// 1. Dibujar tablero mejorado con detalles visuales
function dibujarTablero() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Fondo tipo asfalto y cuadrícula 6x6
  ctx.strokeStyle = '#2f3640';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * CELL_SIZE, 0);
    ctx.lineTo(i * CELL_SIZE, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i * CELL_SIZE);
    ctx.lineTo(canvas.width, i * CELL_SIZE);
    ctx.stroke();
  }

  // Indicador de SALIDA (Fila 2, borde derecho)
  ctx.fillStyle = '#2ed573';
  ctx.fillRect(canvas.width - 6, 2 * CELL_SIZE + 6, 6, CELL_SIZE - 12);

  // Dibujar cada vehículo con detalles
  autosActuales.forEach(auto => {
    dibujarVehiculo(auto);
  });
}

// 2. Función dedicada a dibujar un auto o camión detallado
function dibujarVehiculo(auto) {
  const margen = 5;
  const px = auto.x * CELL_SIZE + margen;
  const py = auto.y * CELL_SIZE + margen;
  const ancho = (auto.dir === 'H' ? auto.len : 1) * CELL_SIZE - margen * 2;
  const alto = (auto.dir === 'V' ? auto.len : 1) * CELL_SIZE - margen * 2;

  // Paleta de colores (Base y Borde oscuro)
  let colorBase = '#1e90ff';
  let colorBorde = '#0c549c';

  if (auto.esRojo) {
    colorBase = '#ff4757';
    colorBorde = '#b31b28';
  } else if (auto.len === 3) {
    colorBase = '#ffa502';
    colorBorde = '#b37400';
  }

  ctx.save();

  // Sombra proyectada debajo del vehículo
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 4;

  // Cuerpo base
  ctx.fillStyle = colorBase;
  ctx.beginPath();
  ctx.roundRect(px, py, ancho, alto, 10);
  ctx.fill();

  // Quitar sombra de la parte interna
  ctx.shadowColor = 'transparent';

  // Borde
  ctx.strokeStyle = colorBorde;
  ctx.lineWidth = 2.5;
  ctx.stroke();


  
  // Dibujo especial si es un bloque fijo (barrera)
  if (auto.fijo) {
    ctx.save();
    ctx.fillStyle = '#57606f';
    ctx.strokeStyle = '#2f3542';
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.roundRect(px, py, ancho, alto, 6);
    ctx.fill();
    ctx.stroke();

    // Dibujar una "X" para indicar que no se mueve
    ctx.strokeStyle = '#a4b0be';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 10);
    ctx.lineTo(px + ancho - 10, py + alto - 10);
    ctx.moveTo(px + ancho - 10, py + 10);
    ctx.lineTo(px + 10, py + alto - 10);
    ctx.stroke();

    ctx.restore();
    return; 
  }
  ctx.restore();
}

// Variables para controlar el arrastre
let autoSeleccionado = null;
let inicioToque = { x: 0, y: 0 };
let posInicialAuto = { x: 0, y: 0 };
let limitesArrastre = { min: 0, max: 0 };

//control de juego
function inicializarControles() {
  canvas.addEventListener('pointerdown', manejarInicioToque);
  window.addEventListener('pointermove', manejarMovimientoToque);
  window.addEventListener('pointerup', manejarFinToque);
}

// 1. Obtener coordenadas exactas dentro del canvas
function obtenerPosicionPuntero(evento) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: evento.clientX - rect.left,
    y: evento.clientY - rect.top
  };
}

// 2. Detectar qué auto tocó el jugador y calcular hasta dónde puede moverse
// 3. Bloquear toques si está ocurriendo la animación de victoria
function manejarInicioToque(evento) {
  if (animandoVictoria) return; // Evita mover autos mientras gana
  
  const pos = obtenerPosicionPuntero(evento);
  const col = Math.floor(pos.x / CELL_SIZE);
  const fila = Math.floor(pos.y / CELL_SIZE);

  autoSeleccionado = autosActuales.find(auto => {
    if (auto.fijo) return false; // Ignorar bloques fijos al tocar
    
    if (auto.dir === 'H') {
      return fila === auto.y && col >= auto.x && col < auto.x + auto.len;
    } else {
      return col === auto.x && fila >= auto.y && fila < auto.y + auto.len;
    }
  });

  if (!autoSeleccionado) return;

  inicioToque = pos;
  posInicialAuto = { x: autoSeleccionado.x, y: autoSeleccionado.y };
  limitesArrastre = calcularLimites(autoSeleccionado);
}

// 3. Calcular las celdas libres antes y después del auto para evitar colisiones
function calcularLimites(auto) {
  let min = auto.dir === 'H' ? auto.x : auto.y;
  let max = min;

  // Revisar hacia atrás (izquierda o arriba)
  while (min > 0 && !estaOcupada(auto.dir === 'H' ? min - 1 : auto.x, auto.dir === 'H' ? auto.y : min - 1, auto)) {
    min--;
  }

  // Revisar hacia adelante (derecha o abajo)
  while (max + auto.len < 6 && !estaOcupada(auto.dir === 'H' ? max + auto.len : auto.x, auto.dir === 'H' ? auto.y : max + auto.len, auto)) {
    max++;
  }

  return { min, max };
}

// Comprobar si una celda (col, fila) está ocupada por otro auto
function estaOcupada(col, fila, autoIgnorar) {
  return autosActuales.some(otro => {
    if (otro === autoIgnorar) return false;
    if (otro.dir === 'H') {
      return fila === otro.y && col >= otro.x && col < otro.x + otro.len;
    } else {
      return col === otro.x && fila >= otro.y && fila < otro.y + otro.len;
    }
  });
}

// 4. Mover el auto suavemente siguiendo el dedo/mouse
function manejarMovimientoToque(evento) {
  if (!autoSeleccionado) return;

  const pos = obtenerPosicionPuntero(evento);

  if (autoSeleccionado.dir === 'H') {
    const deltaCeldas = (pos.x - inicioToque.x) / CELL_SIZE;
    let nuevaX = posInicialAuto.x + deltaCeldas;
    // Restringir el movimiento dentro de los límites libres
    autoSeleccionado.x = Math.max(limitesArrastre.min, Math.min(limitesArrastre.max, nuevaX));
  } else {
    const deltaCeldas = (pos.y - inicioToque.y) / CELL_SIZE;
    let nuevaY = posInicialAuto.y + deltaCeldas;
    autoSeleccionado.y = Math.max(limitesArrastre.min, Math.min(limitesArrastre.max, nuevaY));
  }

  dibujarTablero();
}

// 5. Encajar el auto en la cuadrícula al soltar y verificar victoria
// 4. Actualizar manejarFinToque para disparar la animación de salida
function manejarFinToque() {
  if (!autoSeleccionado || animandoVictoria) return;

  const nuevaX = Math.round(autoSeleccionado.x);
  const nuevaY = Math.round(autoSeleccionado.y);

  if (nuevaX !== posInicialAuto.x || nuevaY !== posInicialAuto.y) {
    movimientosActuales++;
    document.getElementById('texto-movimientos').textContent = movimientosActuales;
  }

  autoSeleccionado.x = nuevaX;
  autoSeleccionado.y = nuevaY;

  const autoQueSeMovio = autoSeleccionado;
  autoSeleccionado = null;
  dibujarTablero();

  // Si el auto rojo llegó a la salida (x = 4), inicia animación
  if (autoQueSeMovio.esRojo && autoQueSeMovio.x === 4) {
    animarSalidaVictoria(autoQueSeMovio);
    //procesarVictoria();
  }
}

// 3. Calcular estrellas, guardar récord y desbloquear siguiente nivel
function procesarVictoria() {
  console.log("Vecitoria");
  
  let estrellasGanadas = 1;
  if (movimientosActuales <= metaActual) {
    estrellasGanadas = 3;
  } else if (movimientosActuales <= metaActual + 3) {
    estrellasGanadas = 2;
  }

  // Guardar récord de estrellas si mejoró
  const recordAnterior = estrellasGuardadas[nivelActual] || 0;
  if (estrellasGanadas > recordAnterior) {
    estrellasGuardadas[nivelActual] = estrellasGanadas;
    localStorage.setItem('rushHour_estrellas', JSON.stringify(estrellasGuardadas));
  }

  // Desbloquear siguiente nivel
  if (nivelActual === nivelMaximoDesbloqueado && nivelMaximoDesbloqueado < TOTAL_NIVELES) {
    nivelMaximoDesbloqueado++;
    localStorage.setItem('rushHour_progreso', nivelMaximoDesbloqueado);
  }

  mostrarModalVictoria(estrellasGanadas);
}
// 4. Actualizar renderizarNiveles para dibujar las estrellas en cada botón desbloqueado
function renderizarNiveles() {
  const grid = document.getElementById('grid-niveles');
  grid.innerHTML = '';

  const inicio = paginaActual * NIVELES_POR_PAGINA + 1;
  const fin = Math.min(inicio + NIVELES_POR_PAGINA - 1, TOTAL_NIVELES);

  for (let i = inicio; i <= fin; i++) {
    const btn = document.createElement('button');
    btn.classList.add('btn-nivel');

    if (i <= nivelMaximoDesbloqueado) {
      btn.classList.add('desbloqueado');
      const estrellas = estrellasGuardadas[i] || 0;
      const textoEstrellas = '⭐'.repeat(estrellas) + '☆'.repeat(3 - estrellas);
      
      btn.innerHTML = `<span>${i}</span><span class="estrellas-mini">${textoEstrellas}</span>`;
      btn.onclick = () => iniciarNivel(i);
    } else {
      btn.classList.add('bloqueado');
      btn.textContent = '🔒';
    }
    grid.appendChild(btn);
  }

  const totalPaginas = Math.ceil(TOTAL_NIVELES / NIVELES_POR_PAGINA);
  document.getElementById('texto-pagina').textContent = `${paginaActual + 1} / ${totalPaginas}`;
  document.getElementById('btn-prev').disabled = paginaActual === 0;
  document.getElementById('btn-next').disabled = paginaActual === totalPaginas - 1;
}

// 5. Animación fluida a 60 FPS del auto saliendo del tablero
function animarSalidaVictoria(autoRojo) {
  animandoVictoria = true;
  let velocidad = 0.08; // Velocidad inicial en celdas por fotograma

  function fotograma() {
    autoRojo.x += velocidad;
    velocidad *= 1.12; // Efecto de aceleración al escapar
    dibujarTablero();

    // Seguir animando hasta que salga completamente del borde derecho (x > 6.2)
    if (autoRojo.x < 6.2) {
      requestAnimationFrame(fotograma);
    } else {
      animandoVictoria = false;
      procesarVictoria();
    }
  }
  requestAnimationFrame(fotograma);
}


function mostrarModalVictoria(estrellas) {
  const contenedorEstrellas = document.getElementById('modal-estrellas');
  contenedorEstrellas.innerHTML = '';

  // Generar las 3 estrellas con retraso escalonado para la animación
  for (let i = 1; i <= 3; i++) {
    const span = document.createElement('span');
    span.classList.add('estrella-animada');
    span.style.animationDelay = `${i * 0.15}s`;
    span.textContent = i <= estrellas ? '⭐' : '☆';
    contenedorEstrellas.appendChild(span);
  }

  document.getElementById('modal-resumen').textContent = 
    `Movimientos: ${movimientosActuales} (Meta: ${metaActual})`;

  // Ajustar botón "Siguiente" si llegó al nivel 100
  const btnSiguiente = document.getElementById('btn-siguiente-nivel');
  if (nivelActual >= TOTAL_NIVELES) {
    btnSiguiente.textContent = 'Niveles ➔';
  } else {
    btnSiguiente.textContent = 'Siguiente ➔';
  }

  document.getElementById('modal-victoria').classList.add('activo');
}

function cerrarModalVictoria() {
  document.getElementById('modal-victoria').classList.remove('activo');
}

function repetirDesdeModal() {
  cerrarModalVictoria();
  iniciarNivel(nivelActual);
}

function siguienteDesdeModal() {
  cerrarModalVictoria();
  if (nivelActual < TOTAL_NIVELES) {
    iniciarNivel(nivelActual + 1);
  } else {
    abrirSelector();
  }
}

// Activar los controles al cargar el script
inicializarControles();
