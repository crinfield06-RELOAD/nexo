/* Nexo UPN · lógica compartida de votar.html (estudiante) y resultados.html (docente) */
(function () {
  "use strict";
  var ACT = window.NEXO_ACT, URL_API = window.NEXO_VOTO.url, IDS = Object.keys(ACT);
  var app = document.getElementById("app"), par = new URLSearchParams(location.search), P = par.get("p") || "";
  var MAX = 240, A = Object.prototype.hasOwnProperty.call(ACT, P) ? ACT[P] : null;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function lee(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function guarda(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }
  var idTemporal = "";
  function equipo() {
    var d = lee("nexo_voto_id") || idTemporal;
    if (!/^[a-f0-9]{32}$/.test(d)) {
      d = Array.from(crypto.getRandomValues(new Uint8Array(16)), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
      idTemporal = d; guarda("nexo_voto_id", d);
    }
    return d;
  }

  // ---- Conexión: Apps Script, o modo de prueba si aún no hay dirección
  function prueba(m) {
    var b = JSON.parse(lee("nexo_prueba") || '{"ronda":"1","nombre":"Prueba","f":[]}');
    if (m.accion === "votar") b.f.push({ ronda: b.ronda, p: m.p, d: m.d, r: m.r, e: "" });
    if (m.accion === "moderar") m.filas.forEach(function (i) { b.f[i].e = m.estado; });
    if (m.accion === "ronda") { b.ronda = String(Date.now()); b.nombre = m.nombre; }
    guarda("nexo_prueba", JSON.stringify(b));
    var u = {}; b.f.forEach(function (x, i) { if (x.ronda === b.ronda && x.p === m.p) u[x.d] = { id: i, r: x.r, e: x.e }; });
    return Promise.resolve({ ok: true, clase: b.nombre, respuestas: Object.keys(u).map(function (k) { return u[k]; }) });
  }
  function api(m) {
    if (!URL_API) return prueba(m);
    var corte = new AbortController(), t = setTimeout(function () { corte.abort(); }, 20000);
    return fetch(URL_API, { method: "POST", body: JSON.stringify(m), signal: corte.signal })
      .then(function (r) { return r.json(); })
      .finally(function () { clearTimeout(t); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || "error"); return j; });
  }
  function cabeza(t) { return '<header class="v-top"><img src="upn-logo.png" alt="Universidad Privada del Norte"><div><b>Nexo UPN</b><small>' + esc(t) + "</small></div></header>"; }
  function noHay() { app.innerHTML = cabeza("Votación en clase") + '<main class="v-main"><h1>No encontramos esta pregunta</h1><p>Vuelve a escanear el código QR de la lámina.</p></main>'; }
  function vecino(n) { var s = IDS[IDS.indexOf(P) + n]; return s && s.slice(0, -3) === P.slice(0, -3) ? s : null; }

  // ================= ESTUDIANTE
  function campo(c, i) {
    if (c.t === "texto") return '<fieldset><label class="v-q" for="c' + i + '">' + esc(c.q) + '</label><textarea id="c' + i + '" maxlength="' + MAX + '" placeholder="' + esc(c.ej ? "Ejemplo: " + c.ej : "") + '"></textarea><p class="v-cuenta" aria-hidden="true">0 / ' + MAX + "</p></fieldset>";
    var multi = c.t === "multi";
    return "<fieldset><legend>" + esc(c.q) + (multi ? ' <span class="muted">(puedes marcar varias)</span>' : "") + "</legend>" + c.o.map(function (o, k) {
      return '<label class="v-op"><input type="' + (multi ? "checkbox" : "radio") + '" name="c' + i + '" value="' + k + '"><span>' + esc(o) + "</span></label>";
    }).join("") + "</fieldset>";
  }
  function votar() {
    document.title = A.titulo + " · Nexo UPN";
    app.innerHTML = cabeza(A.tema) + '<main class="v-main">' +
      (URL_API ? "" : '<p class="v-aviso"><b>Modo de prueba.</b> Tu respuesta se queda en este equipo y no le llega a tu docente.</p>') +
      "<h1>" + esc(A.titulo) + "</h1>" + (A.nota ? '<p class="v-aviso">' + esc(A.nota) + "</p>" : "") +
      "<form novalidate>" + A.campos.map(campo).join("") +
      (A.enlace ? '<p><a href="' + esc(A.enlace[1]) + '" target="_blank" rel="noopener">' + esc(A.enlace[0]) + "</a></p>" : "") +
      '<p class="v-error" role="alert"></p><button class="v-btn oro ancho">Enviar mi respuesta</button><p class="muted">Es anónimo. No escribas nombres, teléfonos ni datos personales.</p></form></main>';
    var f = app.querySelector("form"), err = app.querySelector(".v-error"), bt = f.querySelector("button");
    f.addEventListener("input", function (e) {
      if (e.target.tagName === "TEXTAREA") e.target.nextElementSibling.textContent = e.target.value.length + " / " + MAX;
      if (e.target.type === "checkbox" && e.target.checked) { // «Ninguna» no convive con las demás
        var c = A.campos[+e.target.name.slice(1)], yo = +e.target.value;
        if (c.x != null) f.querySelectorAll('[name="' + e.target.name + '"]').forEach(function (z) { if ((yo === c.x) !== (+z.value === c.x)) z.checked = false; });
      }
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault(); err.textContent = "";
      var falta = -1, txt = [], r = A.campos.map(function (c, i) {
        if (c.t === "texto") {
          var v = f.querySelector("#c" + i).value.replace(/\s+/g, " ").trim();
          if (v.length < 2 && falta < 0) falta = i;
          txt.push(v); return v;
        }
        var m = Array.from(f.querySelectorAll('[name="c' + i + '"]:checked'), function (z) { return +z.value; });
        if (!m.length && falta < 0) falta = i;
        txt.push(m.map(function (k) { return c.o[k]; }).join(", ")); return c.t === "multi" ? m : m[0];
      });
      if (falta >= 0) {
        err.textContent = "Te falta responder: " + A.campos[falta].q;
        (f.querySelector("#c" + falta) || f.querySelector('[name="c' + falta + '"]')).focus(); return;
      }
      bt.disabled = true; bt.textContent = "Enviando…";
      api({ accion: "votar", p: P, d: equipo(), r: r, txt: txt.join(" | ") }).then(listo, function () {
        bt.disabled = false; bt.textContent = "Enviar mi respuesta";
        err.textContent = "No se pudo enviar. Revisa tu conexión y vuelve a intentarlo; tu respuesta sigue aquí.";
      });
    });
  }
  function listo() {
    var s = vecino(1);
    app.querySelector("main").innerHTML = '<div class="v-listo" role="status"><div class="ok" aria-hidden="true">✓</div><h1>' +
      (URL_API ? "¡Respuesta enviada!" : "Respuesta guardada en este equipo") + "</h1><p>Ahora mira la pantalla de la clase.</p>" +
      '<button class="v-btn sec ancho" id="otra">Cambiar mi respuesta</button>' +
      (s ? '<a class="v-btn ancho" href="votar.html?p=' + s + '">Ir a la siguiente pregunta</a><p class="muted">Tócalo cuando tu docente la muestre. Así no tienes que escanear otra vez.</p>' : "") + "</div>";
    document.getElementById("otra").onclick = votar; window.scrollTo(0, 0);
  }

  // ================= DOCENTE
  var clave = lee("nexo_voto_clave") || "", ver = false, datos = null, reloj = 0, vuelta = 0;
  var REV = par.get("revisar") === "1", TXT = !!A && A.campos.some(function (c) { return c.t === "texto"; });
  function pedirClave(msg) {
    clearTimeout(reloj);
    app.innerHTML = cabeza("Pantalla del docente") + '<main class="v-main"><h1>Escribe tu clave de docente</h1><p>Solo se pide una vez en este equipo.</p><form><label for="k" class="v-q">Clave</label><input class="v-campo" id="k" type="password" autocomplete="off"><p class="v-error" role="alert">' + esc(msg || "") + '</p><button class="v-btn oro ancho">Entrar</button></form></main>';
    app.querySelector("form").onsubmit = function (e) { e.preventDefault(); clave = document.getElementById("k").value.trim(); if (clave) { datos = null; traer(); } };
  }
  function traer() {
    clearTimeout(reloj); var yo = ++vuelta;
    api({ accion: "resultados", p: P, clave: clave }).then(function (j) {
      if (yo !== vuelta) return;
      if (URL_API) guarda("nexo_voto_clave", clave);
      var antes = JSON.stringify(datos); datos = j;
      if (antes !== JSON.stringify(j) || !document.querySelector(".r-main")) pintar();
      aviso("");
    }, function (e) {
      if (yo !== vuelta) return;
      if (e.message === "clave") return pedirClave("La clave no coincide. Revísala e inténtalo de nuevo.");
      if (!datos) { datos = { clase: "", respuestas: [] }; pintar(); }
      aviso("Sin conexión con las respuestas. Reintentando…");
    }).finally(function () { if (yo === vuelta && document.querySelector(".r-main")) reloj = setTimeout(traer, document.hidden ? 15000 : 4000); });
  }
  function aviso(t) { var e = document.getElementById("aviso"); if (e) e.textContent = t || ((URL_API ? "" : "Modo de prueba · ") + (datos.clase ? "Clase: " + datos.clase : "")); }
  function barras(c, i) {
    var n = datos.respuestas.length;
    return '<section>' + (c.q === "Elige una" ? "" : '<p class="r-q">' + esc(c.q) + "</p>") + c.o.map(function (o, k) {
      var v = datos.respuestas.filter(function (x) { return c.t === "multi" ? (x.r[i] || []).indexOf(k) >= 0 : x.r[i] === k; }).length, pc = n ? Math.round(100 * v / n) : 0;
      return '<div class="r-barra"><span>' + esc(o) + '</span><div class="r-pista"><i style="width:' + pc + '%"></i></div><b>' + pc + " % <small>(" + v + ")</small></b></div>";
    }).join("") + "</section>";
  }
  function nota(x, extra) {
    var una = A.campos.filter(function (c) { return c.t === "texto"; }).length < 2;
    return '<div class="r-nota">' + A.campos.map(function (c, i) { return c.t !== "texto" ? "" : "<p>" + (una ? "" : "<small>" + esc(c.q) + "</small>") + esc(x.r[i]) + "</p>"; }).join("") + (extra || "") + "</div>";
  }
  function accion(a, id, t, oro) { return '<button class="v-btn ' + (oro ? "oro" : "sec") + '" data-a="' + a + '" data-id="' + id + '">' + t + "</button>"; }
  function vistaRevisar(si, pend) {
    return "<h1>Revisar: " + esc(A.titulo) + "</h1>" +
      (pend.length ? accion("todas", 0, "Aprobar las pendientes (" + pend.length + ")", true) : "<p>No hay frases pendientes. Esta página se actualiza sola.</p>") +
      '<div class="r-muro" style="margin-top:18px">' + pend.map(function (x) { return nota(x, '<div class="r-acc">' + accion("si", x.id, "Mostrar", true) + accion("no", x.id, "Ocultar") + "</div>"); }).join("") + "</div>" +
      (si.length ? '<p class="r-q">Ya se muestran (' + si.length + ')</p><div class="r-muro">' + si.map(function (x) { return nota(x, '<div class="r-acc">' + accion("no", x.id, "Ocultar") + "</div>"); }).join("") + "</div>" : "");
  }
  function pintar() {
    var n = datos.respuestas.length, plural = n === 1 ? " respuesta" : " respuestas", h;
    var si = datos.respuestas.filter(function (x) { return x.e === "SI"; }), pend = datos.respuestas.filter(function (x) { return x.e === ""; });
    document.title = "Respuestas · " + A.titulo;
    if (REV) h = vistaRevisar(si, pend);
    else if (!ver) h = "<h1>" + esc(A.titulo) + '</h1><div class="r-espera"><div class="r-qr"><img src="qr/' + P + '.svg" alt="Código QR para responder"></div><div><div class="r-num">' + n + '</div><div class="r-sub">' + plural + "<br>Escanea y responde</div></div></div>";
    else h = "<h1>" + esc(A.titulo) + '</h1><p class="r-sub">' + n + plural + "</p>" + '<div class="r-cols n' + A.campos.filter(function (c) { return c.t !== "texto"; }).length + '">' + A.campos.map(function (c, i) { return c.t === "texto" ? "" : barras(c, i); }).join("") + "</div>" +
      (TXT ? '<div class="r-muro" style="margin-top:22px">' + si.map(function (x) { return nota(x); }).join("") + "</div>" + (pend.length ? '<p class="r-sub">' + pend.length + (pend.length === 1 ? " frase espera" : " frases esperan") + " la revisión del docente</p>" : "") : "");
    var a = vecino(-1), s = vecino(1), q = REV ? "&revisar=1" : "";
    app.innerHTML = cabeza(A.tema) + '<main class="r-main">' + h + '</main><div class="r-pie">' +
      (REV ? "" : accion("ver", 0, ver ? "Volver al QR" : "Mostrar respuestas", true)) +
      (TXT && !REV ? accion("cel", 0, "Revisar frases en mi celular") : "") +
      (a ? '<a class="v-btn sec" href="resultados.html?p=' + a + q + '">Anterior</a>' : "") + (s ? '<a class="v-btn sec" href="resultados.html?p=' + s + q + '">Siguiente</a>' : "") +
      (REV ? "" : accion("nueva", 0, "Empezar otra clase")) + '<span id="aviso" role="status"></span></div>' +
      '<dialog id="dcel"><h2>Revisa desde tu celular</h2><img src="qr/r-' + P + '.svg" alt="Código QR para la revisión del docente"><p>Te pedirá tu clave. Las frases solo salen en pantalla cuando tú las apruebas.</p>' + accion("cerrar", 0, "Cerrar") + "</dialog>" +
      '<dialog id="dnue"><h2>Empezar otra clase</h2><p>Los contadores vuelven a cero en todas las preguntas. Las respuestas anteriores se conservan en tu hoja.</p><label for="gr">Sección o grupo (opcional)</label><input class="v-campo" id="gr" maxlength="40" placeholder="Ejemplo: Lunes noche"><div class="r-acc">' + accion("nuevaok", 0, "Empezar", true) + accion("cerrar", 0, "Cancelar") + "</div></dialog>";
    aviso("");
  }
  function moderar(ids, e) {
    clearTimeout(reloj); vuelta++;
    datos.respuestas.forEach(function (x) { if (ids.indexOf(x.id) >= 0) x.e = e; }); pintar();
    api({ accion: "moderar", p: P, clave: clave, filas: ids, estado: e }).then(traer, function () { datos = null; traer(); });
  }
  function clic(ev) {
    var b = ev.target.closest("[data-a]"); if (!b) return;
    var a = b.dataset.a, id = +b.dataset.id;
    if (a === "ver") { ver = !ver; pintar(); }
    else if (a === "si") moderar([id], "SI");
    else if (a === "no") moderar([id], "NO");
    else if (a === "todas") moderar(datos.respuestas.filter(function (x) { return x.e === ""; }).map(function (x) { return x.id; }), "SI");
    else if (a === "cel" || a === "nueva") { clearTimeout(reloj); vuelta++; document.getElementById(a === "cel" ? "dcel" : "dnue").showModal(); }
    else if (a === "cerrar") b.closest("dialog").close();
    else if (a === "nuevaok") {
      b.disabled = true;
      api({ accion: "ronda", p: P, clave: clave, nombre: document.getElementById("gr").value.trim() }).then(function () {
        ver = false; datos = { respuestas: [] }; b.closest("dialog").close();
      }, function () { b.disabled = false; document.querySelector("#dnue p").textContent = "No se pudo empezar otra clase. Revisa tu conexión e inténtalo de nuevo."; });
    }
  }
  if (!A) noHay();
  else if (document.body.dataset.vista === "docente") {
    app.addEventListener("click", clic);
    app.addEventListener("close", function () { if (datos) traer(); }, true); // al cerrar un cuadro, vuelve a actualizar
    if (URL_API && !clave) pedirClave(); else traer();
  } else votar();
})();
