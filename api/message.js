// api/message.js — Vercel Serverless Function
// Puente entre el cliente y Pusher para eventos que requieren autenticación
// (Pusher Channels client-events requieren suscripción a canales "presence-")

const Pusher = require('pusher');

const pusher = new Pusher({
  appId:   process.env.PUSHER_APP_ID,
  key:     process.env.PUSHER_KEY,
  secret:  process.env.PUSHER_SECRET,
  cluster: process.env.PUSHER_CLUSTER,
  useTLS:  true,
});

export default async function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' }); return;
  }

  const { channel, event, data } = req.body;
  if (!channel || !event || !data) {
    res.status(400).json({ error: 'Missing channel, event or data' }); return;
  }

  try {
    await pusher.trigger(channel, event, data);
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
