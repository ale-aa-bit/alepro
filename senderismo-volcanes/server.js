require('dotenv').config();
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const multer = require('multer');
const path = require('path');

// 🔑 CREDENCIALES: en local se leen de .env; en Vercel las pones en
// Project Settings → Environment Variables (MONGO_URI y DB_NAME).
const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'senderismo_volcanes';
const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'))); // solo se usa en local; Vercel sirve /public solo

// ---- Subida de fotos: Vercel no guarda archivos, así que la imagen se guarda en MongoDB ----
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 }, // Vercel acepta máx. ~4.5 MB por petición
  fileFilter: (req, f, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(f.mimetype))
});

const toursIniciales = [
  { nombre: 'Mirador de La Joya (Iztaccíhuatl)', dificultad: 'Moderada', duracion: '5 h', precio: 650, desc: 'Caminata de aclimatación con vista a la Mujer Dormida.' },
  { nombre: 'Bosque de Paso de Cortés', dificultad: 'Fácil', duracion: '3 h', precio: 450, desc: 'Sendero entre pinos, entre el Popocatépetl y el Iztaccíhuatl.' },
  { nombre: 'Las Rodillas (alta montaña)', dificultad: 'Difícil', duracion: '8 h', precio: 1100, desc: 'Ruta exigente para personas con buena condición física.' },
  { nombre: 'Nevado de Toluca: Lagunas', dificultad: 'Moderada', duracion: '4 h', precio: 700, desc: 'Descenso al cráter y recorrido por las lagunas del Sol y la Luna.' }
];

// ---- Conexión reutilizable (necesario en serverless) ----
let cache;
async function getDb() {
  if (cache) return cache;
  const client = await MongoClient.connect(MONGO_URI);
  const db = client.db(DB_NAME);
  if (!(await db.collection('tours').countDocuments())) await db.collection('tours').insertMany(toursIniciales);
  return (cache = db);
}
app.use('/api', async (req, res, next) => {
  try { req.db = await getDb(); next(); }
  catch (e) { console.error(e.message); res.status(500).json({ error: 'No se pudo conectar a MongoDB Atlas. Revisa MONGO_URI y Network Access.' }); }
});

// ---- API ----
app.get('/api/tours', async (req, res) => res.json(await req.db.collection('tours').find().toArray()));

app.post('/api/registro', async (req, res) => {
  const { nombre, email, telefono, tour, fecha, personas, notas } = req.body;
  if (!nombre || !/^\S+@\S+\.\S+$/.test(email || '') || !tour || !fecha)
    return res.status(400).json({ error: 'Completa nombre, correo válido, ruta y fecha.' });
  await req.db.collection('registros').insertOne({ nombre, email, telefono, tour, fecha, personas: Number(personas) || 1, notas, creado: new Date() });
  res.json({ ok: true, mensaje: `¡Listo, ${nombre}! Te contactaremos a ${email} para confirmar.` });
});

app.get('/api/fotos', async (req, res) => {
  const fotos = await req.db.collection('fotos').find({}, { projection: { data: 0 } }).sort({ creado: -1 }).limit(24).toArray();
  res.json(fotos.map(f => ({ ...f, url: `/api/fotos/${f._id}/img` })));
});

app.get('/api/fotos/:id/img', async (req, res) => {
  try {
    const f = await req.db.collection('fotos').findOne({ _id: new ObjectId(req.params.id) });
    if (!f) return res.status(404).end();
    res.set('Content-Type', f.mime).set('Cache-Control', 'public, max-age=86400').send(f.data.buffer);
  } catch { res.status(400).end(); }
});

app.post('/api/fotos', (req, res) => {
  upload.single('foto')(req, res, async err => {
    if (err || !req.file) return res.status(400).json({ error: 'Sube una imagen JPG, PNG o WEBP de máximo 4 MB.' });
    await req.db.collection('fotos').insertOne({
      data: req.file.buffer, mime: req.file.mimetype,
      autor: req.body.autor || 'Anónimo', descripcion: req.body.descripcion || '', creado: new Date()
    });
    res.json({ ok: true });
  });
});

// ---- Chatbot ----
app.post('/api/chat', async (req, res) => {
  const t = (req.body.mensaje || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const has = (...w) => w.some(x => t.includes(x));
  const tours = await req.db.collection('tours').find().toArray();
  let r = 'No estoy seguro de entender. Puedo ayudarte con rutas, precios, reservas, qué llevar, horarios y ubicación.';
  if (has('hola', 'buenas', 'buen dia', 'buenos')) r = '¡Hola! Soy el asistente de Volcanes a Pie. ¿Quieres conocer rutas, precios o reservar?';
  else if (has('precio', 'costo', 'cuanto', 'tarifa')) r = 'Precios por persona:\n' + tours.map(x => `• ${x.nombre}: $${x.precio} MXN`).join('\n');
  else if (has('ruta', 'tour', 'caminata', 'sendero', 'recorrido')) r = 'Nuestras rutas:\n' + tours.map(x => `• ${x.nombre} (${x.dificultad}, ${x.duracion})`).join('\n');
  else if (has('reserv', 'registr', 'apart', 'inscri')) r = 'Para reservar llena el formulario de la sección "Reserva tu lugar" y te confirmamos por correo.';
  else if (has('llevar', 'ropa', 'equipo', 'mochila')) r = 'Lleva capas de ropa, chamarra impermeable, gorra, bloqueador, 2 L de agua, snacks y calzado de montaña.';
  else if (has('popo', 'popocatepetl', 'volcan activo', 'cumbre')) r = 'El Popocatépetl es un volcán activo y el acceso a su cráter está restringido. Caminamos en zonas permitidas con vista al volcán.';
  else if (has('hora', 'horario', 'salida', 'cuando')) r = 'Salimos temprano (aprox. 7:00 am) desde Amecameca. Confirmamos horario exacto al reservar.';
  else if (has('donde', 'ubicacion', 'lugar', 'punto de encuentro')) r = 'Nos encontramos en Amecameca, Estado de México, y de ahí subimos juntos a Paso de Cortés.';
  else if (has('nino', 'edad', 'familia')) r = 'Las rutas fáciles son aptas para familias. Las difíciles requieren buena condición física.';
  else if (has('gracias', 'adios', 'bye')) r = '¡Con gusto! Nos vemos en la montaña.';
  req.db.collection('chats').insertOne({ mensaje: req.body.mensaje, respuesta: r, creado: new Date() }).catch(() => {});
  res.json({ respuesta: r });
});

// Vercel importa la app; en local (node server.js) escucha en un puerto
module.exports = app;
if (require.main === module) app.listen(PORT, () => console.log(`✅ Sitio listo en http://localhost:${PORT}`));
