# 🌿 Rincón Tranquilo — Instrucciones de despliegue

## Paso 1 — Crear cuenta en Pusher

1. Ve a https://pusher.com y crea una cuenta gratis
2. Crea una nueva app: Dashboard → "Create App"
   - Name: rincon-tranquilo
   - Cluster: elige el más cercano (ej: us2 para América)
   - Front-end: Vanilla JS
   - Back-end: Node.js
3. Entra a la app → pestaña "App Keys"
4. Anota estos 4 valores:
   - app_id
   - key
   - secret
   - cluster

---

## Paso 2 — Configurar credenciales en el código

### En `public/script.js` (líneas 9-10):
```js
const PUSHER_KEY     = 'pega_tu_key_aquí';
const PUSHER_CLUSTER = 'pega_tu_cluster_aquí';  // ej: 'us2'
```

---

## Paso 3 — Subir a Vercel

### Opción A: desde GitHub (recomendada)
1. Sube esta carpeta a un repositorio de GitHub
2. Ve a https://vercel.com → "New Project" → importa el repo
3. En "Environment Variables" agrega:
   - PUSHER_APP_ID = tu valor
   - PUSHER_KEY    = tu valor
   - PUSHER_SECRET = tu valor
   - PUSHER_CLUSTER= tu valor
4. Click en Deploy

### Opción B: desde terminal
```bash
npm install -g vercel
vercel login
vercel --prod
```
Vercel te pedirá las variables de entorno durante el proceso.

---

## Paso 4 — Usar el multijugador

1. El psicólogo o un niño abre la URL y elige "Multijugador"
2. Escribe su nombre → "Crear Sala"
3. Comparte el código de 6 letras con los demás dispositivos
4. Los otros niños abren la misma URL, eligen "Multijugador" → "Unirse" → ingresan el código
5. Cuando haya 2-4 jugadores, el host elige el juego (Memoria o Sopa de Letras)
6. ¡A jugar! Los turnos se alternan automáticamente

---

## Notas
- Plan gratuito de Pusher: 200.000 mensajes/día, 100 conexiones simultáneas
- Perfectamente suficiente para sesiones terapéuticas
- Los juegos individuales (Rompecabezas, Colorear, Respiración, Dibujo) siguen disponibles sin multijugador
