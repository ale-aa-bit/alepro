# Volcanes a Pie

## Local
1. Pon tus credenciales en `.env` (busca 🔑)
2. `npm install` y `npm start` → http://localhost:3000

## Desplegar en Vercel
1. Sube el proyecto a GitHub (el `.env` NO se sube, ya está en .gitignore).
2. En vercel.com → Add New → Project → importa el repositorio → Deploy.
3. 🔑 En Project Settings → Environment Variables agrega:
   - MONGO_URI = tu cadena de Atlas
   - DB_NAME = senderismo_volcanes
4. En Atlas → Network Access → Add IP → 0.0.0.0/0 (Vercel no tiene IP fija).
5. Haz Redeploy para que tome las variables.
