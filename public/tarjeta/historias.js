/* Historias por ramo en «¿Qué necesitas proteger?» (como la cinta de krea.ai):
 *  - Arriba, una pestaña por ramo; se marca la de la historia del centro y su barrita avanza con cada escena.
 *  - La historia activa va AL CENTRO y las vecinas se asoman a los lados, curvadas como vistas desde ADENTRO de un cilindro:
 *    cada foto va partida en franjas verticales y cada franja se acomoda sobre el cilindro (por eso los bordes se ven curvos).
 *  - Debajo, un solo panel con las 3 escenas (miniaturas), el texto y el botón que abre el mosaico de ese ramo (su formulario).
 *  - Se mueve arrastrando con el mouse, deslizando con el dedo, con las flechas ‹ ›, las pestañas o tocando una tarjeta de lado.
 *  - Avanza solo mientras la sección está a la vista; si la persona toca, se detiene y retoma tras un rato. Con «reducir movimiento»
 *    del sistema no avanza sola ni se curva.
 * Datos: CONFIG.historias (index.html). Imágenes: /tarjeta/historias/<img>.webp y <img>-chica.webp (proyectos/historias-seguros/preparar.cjs).
 * Solo salen las historias con sus 3 imágenes; ?historias=todo muestra también las pendientes (para revisar). */
(function () {
  "use strict";
  var T = window.__tarjeta, box = document.getElementById("historias");
  if (!T || !box || !T.C.historias) return;
  var C = T.C, H = C.historias, reducido = T.reducido;
  var ESCENA_MS = 5200, RETOMA_MS = 15000;
  // Curva de la cinta (todo × ancho del escenario): RADIO = radio del cilindro (más chico = más marcada); ENTRADA = tramo en que la curva
  // entra poco a poco (más largo = más suave); PROFUNDIDAD = distancia del ojo; SOMBRA = cuánto se oscurecen los lados.
  var RADIO = 0.15, ENTRADA = 0.07, PROFUNDIDAD = 1.15, SOMBRA = 0.32;

  var todo = /[?&]historias=todo/.test(location.search);
  var lista = (H.lista || []).filter(function (h) {
    return h && h.escenas && h.escenas.length && (todo || h.escenas.every(function (e) { return e.img; }));
  });
  if (lista.length < 2) return;   // con una sola historia no hay carrusel: la sección sigue oculta

  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var ramoTxt = function (id) { var r = (C.intereses || []).filter(function (i) { return i.id === id; })[0]; return r ? r.texto : id; };
  var src = function (img, chica) { return "/tarjeta/historias/" + encodeURIComponent(img) + (chica ? "-chica" : "") + ".webp"; };

  var tabsEl = document.getElementById("hsTabs"), track = document.getElementById("hsTrack"), panel = document.getElementById("hsPanel");
  var stage = track.parentNode;
  var K = stage.clientWidth >= 700 ? 26 : 18;   // franjas por foto (más franjas = arco más liso)

  tabsEl.innerHTML = lista.map(function (h, i) {
    return '<button type="button" class="hs-tab" role="tab" id="hs-tab-' + i + '" aria-controls="hsPanel" aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? 0 : -1) + '">'
      + esc(ramoTxt(h.ramo)) + '<span class="hs-bar" aria-hidden="true"></span></button>';
  }).join("");
  var capas = function (h) { return h.escenas.map(function (e, j) { return '<div class="hs-l hs-l' + j + (e.img ? "" : " falta") + '"></div>'; }).join(""); };
  track.innerHTML = lista.map(function (h, i) {
    var franjas = "";
    for (var k = 0; k < K; k++) franjas += '<div class="hs-sl' + (k === 0 ? " pri" : "") + (k === K - 1 ? " ult" : "") + '">' + capas(h) + "</div>";
    return '<div class="hs-card" data-i="' + i + '" data-s="0" role="img" aria-label="' + esc(ramoTxt(h.ramo) + ": " + h.titulo) + '">' + franjas + "</div>";
  }).join("");
  box.hidden = false;

  var tabs = [].slice.call(tabsEl.children), cards = [].slice.call(track.children);
  var escena = lista.map(function () { return 0; }), cur = 0, cargadas = {};
  var paso = function () { return cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : track.clientWidth; };

  // ---- Fotos: cada capa de cada franja muestra su pedazo de la foto (como «cover») ----
  var medidas = { w: 0, h: 0, sw: 0, bw: 0, bh: 0, ox: 0, oy: 0 };
  function medir() {
    var w = cards[0].offsetWidth, h = cards[0].offsetHeight, sw = w / K;
    var bw = w, bh = w * 3 / 4;                       // las fotos son 4:3
    if (bh < h) { bh = h; bw = h * 4 / 3; }
    medidas = { w: w, h: h, sw: sw, bw: bw, bh: bh, ox: (w - bw) / 2, oy: (h - bh) / 2 };
    cards.forEach(function (c) {
      [].forEach.call(c.querySelectorAll(".hs-sl"), function (sl, k) {
        sl.style.left = (k * sw).toFixed(2) + "px";
        sl.style.width = (sw + (k < K - 1 ? 3 : 0)).toFixed(2) + "px";   // 3 px de traslape para que no se vean rayas entre franjas
        [].forEach.call(sl.children, function (l) {
          l.style.backgroundSize = bw.toFixed(1) + "px " + bh.toFixed(1) + "px";
          l.style.backgroundPosition = (medidas.ox - k * sw).toFixed(2) + "px " + medidas.oy.toFixed(1) + "px";
        });
      });
    });
  }
  function cargar(i) {
    if (i < 0 || i >= cards.length || cargadas[i]) return;
    cargadas[i] = true;
    lista[i].escenas.forEach(function (e, j) {
      if (!e.img) return;
      var url = 'url("' + src(e.img) + '")';
      [].forEach.call(cards[i].querySelectorAll(".hs-l" + j), function (l) { l.style.backgroundImage = url; });
    });
  }

  // ---- Curva: cinta vista desde adentro de un cilindro, un solo punto de fuga en el centro del escenario ----
  // El ancho de la tarjeta del centro queda PLANO. A partir de su orilla la cinta se va doblando hacia el ojo: la curvatura entra
  // POCO A POCO (de 0 a 1/R a lo largo de ENTRADA × ancho, sin quiebre) y luego sigue como cilindro de radio R.
  // e = cuánto se pasa el centro de una franja de la zona plana (medido sobre la cinta); la tabla da su posición (x, z) y su giro θ.
  // Las franjas que ya dieron la vuelta (θ > 1.45 rad) quedan fuera de la vista y se ocultan.
  var tabla = null;
  function armarTabla(W) {
    var R = W * RADIO, L = Math.max(1, W * ENTRADA), n = Math.ceil(W * 1.2), xs = new Float32Array(n + 1), zs = new Float32Array(n + 1), ts = new Float32Array(n + 1);
    var gira = function (s) { return s < L ? s * s / (2 * R * L) : L / (2 * R) + (s - L) / R; };
    for (var s = 1; s <= n; s++) {                     // se recorre la cinta de 1 px en 1 px
      var tm = gira(s - 0.5);
      xs[s] = xs[s - 1] + Math.cos(tm); zs[s] = zs[s - 1] + Math.sin(tm); ts[s] = gira(s);
    }
    tabla = { W: W, n: n, x: xs, z: zs, t: ts };
  }
  function enCinta(e) {                                 // posición en la cinta con interpolación entre píxeles
    var a = Math.min(tabla.n - 1, Math.floor(e)), f = Math.min(1, e - a);
    return { x: tabla.x[a] + (tabla.x[a + 1] - tabla.x[a]) * f, z: tabla.z[a] + (tabla.z[a + 1] - tabla.z[a]) * f, t: tabla.t[a] + (tabla.t[a + 1] - tabla.t[a]) * f };
  }
  function curvar() {
    if (reducido) return;
    var W = track.clientWidth, P = W * PROFUNDIDAD, base = track.scrollLeft, mitad = W / 2, sw = medidas.sw;
    if (!tabla || tabla.W !== W) armarTabla(W);
    var plano = medidas.w / 2;
    cards.forEach(function (c) {
      var izq = c.offsetLeft - base;
      if (izq > W * 1.2 || izq + medidas.w < -W * 0.2) { c.style.visibility = "hidden"; return; }
      c.style.visibility = "";
      [].forEach.call(c.children, function (sl, k) {
        if (!sl.classList.contains("hs-sl")) return;
        var d = izq + (k + 0.5) * sw - mitad, lado = d < 0 ? -1 : 1, e = Math.abs(d) - plano;   // distancia al centro y a la zona plana
        if (e <= 0) { sl.style.transform = ""; sl.style.visibility = ""; sl.style.setProperty("--o1", "0"); sl.style.setProperty("--o2", "0"); return; }
        var q = enCinta(e);
        if (q.t > 1.45 || e >= tabla.n - 1) { sl.style.visibility = "hidden"; return; }
        sl.style.visibility = "";
        var tx = lado * (q.x - e), tz = q.z;                 // por dentro del cilindro: se acerca al ojo
        // perspectiva con el punto de fuga en el centro del escenario (no en el centro de cada franja)
        sl.style.transform = "translateX(" + (-d).toFixed(1) + "px) perspective(" + P.toFixed(0) + "px) translateX(" + d.toFixed(1) + "px) translate3d("
          + tx.toFixed(1) + "px,0," + tz.toFixed(1) + "px) rotateY(" + (-lado * q.t).toFixed(4) + "rad)";
        // sombra en degradado continuo: cada orilla de la franja lleva el tono que le toca en la cinta (sin escalones entre franjas)
        var oz = function (ee) { return ee <= 0 ? 0 : Math.min(0.55, enCinta(ee).t * SOMBRA); };
        sl.style.setProperty("--o1", oz(e - lado * sw / 2).toFixed(3)); sl.style.setProperty("--o2", oz(e + lado * sw / 2).toFixed(3));
      });
    });
  }

  // ---- Panel de la historia activa ----
  function pintarPanel(animar) {
    var h = lista[cur], j = escena[cur], n = h.escenas.length;
    var html = '<div class="hs-cuerpo"><div class="hs-thumbs">' + h.escenas.map(function (e, k) {
      return '<button type="button" class="hs-th" data-j="' + k + '" aria-pressed="' + (k === j) + '" aria-label="Escena ' + (k + 1) + ": " + esc(e.t) + '">'
        + (e.img ? '<img src="' + src(e.img, true) + '" alt="" width="240" height="180" decoding="async">' : "<span></span>") + "</button>";
    }).join("") + '<span class="hs-n" aria-hidden="true">' + (j + 1) + " / " + n + "</span></div>"
      + '<p class="hs-quien">' + esc(h.titulo) + '</p><p class="hs-t" aria-live="polite">' + esc(h.escenas[j].t) + '</p><p class="hs-d">' + esc(h.escenas[j].d) + "</p>"
      + '<a class="btn btn-primary hs-cta" href="#proteger" data-ramo="' + esc(h.ramo) + '" data-ev="cotizar" data-d="historias">' + esc(h.boton) + "</a></div>";
    panel.setAttribute("aria-labelledby", "hs-tab-" + cur);
    if (!animar || reducido) { panel.innerHTML = html; return; }
    var viejo = panel.firstChild;
    if (viejo) viejo.classList.add("cambia");
    setTimeout(function () { panel.innerHTML = html; var nu = panel.firstChild; nu.classList.add("cambia"); requestAnimationFrame(function () { nu.classList.remove("cambia"); }); }, 180);
  }
  function ponerEscena(i, j) {
    escena[i] = j;
    cards[i].dataset.s = String(j);
    if (i === cur) {
      var h = lista[i];
      [].forEach.call(panel.querySelectorAll(".hs-th"), function (b, k) { b.setAttribute("aria-pressed", String(k === j)); });
      var t = panel.querySelector(".hs-t"), d = panel.querySelector(".hs-d"), n = panel.querySelector(".hs-n");
      if (t) { t.textContent = h.escenas[j].t; d.textContent = h.escenas[j].d; n.textContent = (j + 1) + " / " + h.escenas.length; }
    }
    pintarBarras();
  }
  function pintarBarras() {
    tabs.forEach(function (t, i) { t.querySelector(".hs-bar").style.width = i === cur ? ((escena[i] + 1) / lista[i].escenas.length * 100) + "%" : "0"; });
  }
  // Marca la historia del centro: pestaña (visible en su fila, sin mover la página), tarjeta activa, panel y fotos vecinas
  function marcar(i) {
    var cambio = i !== cur;
    cur = i;
    tabs.forEach(function (t, k) { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    cards.forEach(function (c, k) { c.classList.toggle("activa", k === i); });
    var t = tabs[i], izq = t.offsetLeft - tabsEl.offsetLeft, der = izq + t.offsetWidth;
    if (izq < tabsEl.scrollLeft || der > tabsEl.scrollLeft + tabsEl.clientWidth) tabsEl.scrollTo({ left: Math.max(0, izq - 20), behavior: reducido ? "auto" : "smooth" });
    cargar(i); cargar(i + 1); cargar(i - 1);
    if (cambio) pintarPanel(true);
    pintarBarras();
  }
  function irA(i) { i = (i + cards.length) % cards.length; track.scrollTo({ left: paso() * i, behavior: reducido ? "auto" : "smooth" }); marcar(i); }

  medir(); cards[0].classList.add("activa"); pintarPanel(false); pintarBarras(); curvar();
  // Las fotos se piden cuando la sección se acerca a la pantalla
  new IntersectionObserver(function (ens, ob) { if (ens[0].isIntersecting) { cargar(cur); cargar(cur + 1); cargar(cur - 1); ob.disconnect(); } }, { rootMargin: "400px 0px" }).observe(track);
  if (window.ResizeObserver) new ResizeObserver(function () { medir(); curvar(); }).observe(stage);
  else window.addEventListener("resize", function () { medir(); curvar(); });

  var rafScroll = 0;
  track.addEventListener("scroll", function () {
    if (rafScroll) return;
    rafScroll = requestAnimationFrame(function () {
      rafScroll = 0;
      curvar();
      var i = Math.max(0, Math.min(cards.length - 1, Math.round(track.scrollLeft / paso())));
      if (i !== cur) marcar(i);
    });
  }, { passive: true });

  tabsEl.addEventListener("click", function (e) { var t = e.target.closest(".hs-tab"); if (t) irA(tabs.indexOf(t)); });
  tabsEl.addEventListener("keydown", function (e) {
    var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    var i = (cur + d + tabs.length) % tabs.length;
    irA(i); tabs[i].focus({ preventScroll: true });
  });
  document.getElementById("hsPrev").addEventListener("click", function () { irA(cur - 1); });
  document.getElementById("hsNext").addEventListener("click", function () { irA(cur + 1); });
  track.addEventListener("click", function (e) { var c = e.target.closest(".hs-card"); if (c && +c.dataset.i !== cur) irA(+c.dataset.i); });
  panel.addEventListener("click", function (e) {
    var th = e.target.closest(".hs-th");
    if (th) { ponerEscena(cur, +th.dataset.j); return; }
    var cta = e.target.closest(".hs-cta");
    if (!cta) return;
    // Abre el mosaico de ese ramo (su formulario); si ya estaba abierto, solo baja a él (tocarlo otra vez lo cerraría)
    var chip = document.querySelector('#chips .chip[data-v="' + cta.dataset.ramo + '"]');
    if (!chip) return;   // sin mosaico, el enlace lleva a #proteger
    e.preventDefault();
    if (chip.getAttribute("aria-pressed") === "true") document.getElementById("ramoPanel").scrollIntoView({ behavior: reducido ? "auto" : "smooth", block: "center" });
    else chip.click();
  });

  // ---- Arrastrar con el mouse (en celular ya se desliza con el dedo) ----
  // Mientras se arrastra se apaga el «imán»; al soltar va a la siguiente/anterior si el jalón pasó de 60 px, si no a la más cercana.
  // Si hubo arrastre, el clic de ese soltar no cuenta.
  var drag = null, anularClic = false, relojIman = 0;
  function iman(on) { track.style.scrollSnapType = on ? "" : "none"; }
  track.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag = { x: e.clientX, left: track.scrollLeft, idx: cur, id: e.pointerId, movido: false };
  });
  track.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x;
    if (!drag.movido) {
      if (Math.abs(dx) < 6) return;
      drag.movido = true; clearTimeout(relojIman); iman(false);
      track.classList.add("arrastrando");
      try { track.setPointerCapture(drag.id); } catch (er) { /* sin captura igual funciona */ }
    }
    track.scrollLeft = drag.left - dx;
  });
  function soltar(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var d = drag; drag = null;
    if (!d.movido) return;
    track.classList.remove("arrastrando");
    anularClic = true; setTimeout(function () { anularClic = false; }, 0);
    var dx = (e ? e.clientX : d.x) - d.x;
    var i = Math.abs(dx) > 60 ? d.idx + (dx < 0 ? 1 : -1) : Math.round(track.scrollLeft / paso());
    i = Math.max(0, Math.min(cards.length - 1, i));
    track.scrollTo({ left: paso() * i, behavior: reducido ? "auto" : "smooth" }); marcar(i);
    relojIman = setTimeout(function () { iman(true); }, reducido ? 0 : 650);   // se vuelve a encender cuando terminó de acomodarse
  }
  track.addEventListener("pointerup", soltar);
  track.addEventListener("pointercancel", soltar);
  track.addEventListener("lostpointercapture", function () { if (drag && drag.movido) soltar(null); });
  track.addEventListener("click", function (e) { if (anularClic) { e.preventDefault(); e.stopPropagation(); } }, true);
  track.addEventListener("dragstart", function (e) { e.preventDefault(); });

  // ---- Avance automático ----
  if (reducido) return;
  var visible = false, quieto = 0, reloj = 0;
  function avanzar() {
    reloj = 0;
    if (!visible || document.hidden || Date.now() < quieto) return programar();
    var n = lista[cur].escenas.length;
    if (escena[cur] < n - 1) ponerEscena(cur, escena[cur] + 1);
    else { var sig = (cur + 1) % cards.length; ponerEscena(sig, 0); irA(sig); }
    programar();
  }
  function programar() { if (!reloj) reloj = setTimeout(avanzar, ESCENA_MS); }
  function pausar() { quieto = Date.now() + RETOMA_MS; clearTimeout(reloj); reloj = 0; programar(); }
  ["pointerdown", "wheel", "keydown", "focusin"].forEach(function (ev) { box.addEventListener(ev, pausar, { passive: true }); });
  track.addEventListener("touchstart", pausar, { passive: true });
  new IntersectionObserver(function (ens) { visible = ens[0].isIntersecting; if (visible) programar(); }, { threshold: 0.45 }).observe(track);
})();
