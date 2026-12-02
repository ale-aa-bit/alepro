// Mismo dominio en local y en Vercel, déjalo vacío.
const API = '';
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function cargarTours() {
  const tours = await (await fetch(API + '/api/tours')).json();
  $('#tours').innerHTML = tours.map(t => `
    <article class="card"><h3>${esc(t.nombre)}</h3>
    <div class="meta">${esc(t.dificultad)} · ${esc(t.duracion)}</div>
    <p>${esc(t.desc)}</p><div class="precio">$${t.precio} MXN</div>
    <a class="btn" href="#reserva" data-tour="${esc(t.nombre)}">Reservar</a></article>`).join('');
  $('#selTour').innerHTML = tours.map(t => `<option>${esc(t.nombre)}</option>`).join('');
  document.querySelectorAll('[data-tour]').forEach(a => a.onclick = () => $('#selTour').value = a.dataset.tour);
}

async function cargarFotos() {
  const fotos = await (await fetch(API + '/api/fotos')).json();
  $('#fotos').innerHTML = fotos.length ? fotos.map(f =>
    `<figure><img src="${API + esc(f.url)}" alt="${esc(f.descripcion)}"><figcaption>${esc(f.descripcion)} <small>— ${esc(f.autor)}</small></figcaption></figure>`
  ).join('') : '<p>Aún no hay fotos. ¡Sube la primera!</p>';
}

function aviso(el, texto, ok) { el.textContent = texto; el.className = 'msg full ' + (ok ? 'ok' : 'err'); }

$('#fecha').min = new Date().toISOString().split('T')[0];

$('#formRegistro').onsubmit = async e => {
  e.preventDefault();
  const r = await fetch(API + '/api/registro', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
  const d = await r.json();
  aviso($('#msgRegistro'), d.mensaje || d.error, r.ok);
  if (r.ok) e.target.reset();
};

$('#formFoto').onsubmit = async e => {
  e.preventDefault();
  const f = e.target.foto.files[0];
  if (f && f.size > 4 * 1024 * 1024) return aviso($('#msgFoto'), 'La foto pesa más de 4 MB.', false);
  const r = await fetch(API + '/api/fotos', { method: 'POST', body: new FormData(e.target) });
  const d = await r.json();
  aviso($('#msgFoto'), r.ok ? '¡Foto subida!' : d.error, r.ok);
  if (r.ok) { e.target.reset(); cargarFotos(); }
};

// ---- Chatbot ----
const log = $('#chatLog');
const burbuja = (txt, quien) => { const b = document.createElement('div'); b.className = 'b ' + quien; b.textContent = txt; log.append(b); log.scrollTop = log.scrollHeight; };
$('#chatBtn').onclick = () => { $('#chat').hidden = !$('#chat').hidden; if (!log.children.length) burbuja('¡Hola! Pregúntame por rutas, precios, reservas o qué llevar.', 'bot'); };
$('#chatCerrar').onclick = () => $('#chat').hidden = true;
$('#chatForm').onsubmit = async e => {
  e.preventDefault();
  const m = $('#chatInput').value.trim(); if (!m) return;
  burbuja(m, 'yo'); $('#chatInput').value = '';
  try {
    const d = await (await fetch(API + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mensaje: m }) })).json();
    burbuja(d.respuesta, 'bot');
  } catch { burbuja('No pude conectarme. Intenta de nuevo.', 'bot'); }
};

cargarTours(); cargarFotos();
