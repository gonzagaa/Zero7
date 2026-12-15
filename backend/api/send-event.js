// backend/api/send-event.js — API de conversões do Meta (PageView do site)
//
// Publicado na Vercel como backend-api-zero7 (FACEBOOK_PIXEL_ID = 553…).
// Dez/2026:
// - e-mail é OPCIONAL. A versão de jul/2025 fazia email.trim() sem checar
//   e quebrava (500) quando o site não mandava e-mail; a de out/2025 trocava
//   a falta de e-mail por "fallback@anonimo.com", que juntava todo visitante
//   num "usuário" só no Meta. Agora: sem e-mail, sem o campo em.
// - CORS volta a ser a ORIGEM (https://zero7.com.br). O navegador nunca manda
//   caminho no Origin: "https://zero7.com.br/home" bloquearia o site inteiro.
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const crypto = require('crypto');

const app = express();

const ORIGENS = ['https://zero7.com.br', 'https://www.zero7.com.br'];
app.use(cors({
  origin: ORIGENS,
  methods: ['POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
  credentials: false
}));

app.use(express.json({ limit: '1mb' }));

// health check
app.get('/api/send-event', (_req, res) => res.status(200).send('OK'));

// remove null/undefined/'' (e objetos/listas que ficarem vazios)
function compact(obj) {
  const out = {};
  Object.keys(obj || {}).forEach((k) => {
    const v = obj[k];
    if (v === undefined || v === null || v === '') return;
    if (typeof v === 'object' && !Array.isArray(v)) {
      const nested = compact(v);
      if (Object.keys(nested).length) out[k] = nested;
    } else if (Array.isArray(v)) {
      const arr = v.filter((x) => x !== null && x !== undefined && x !== '');
      if (arr.length) out[k] = arr;
    } else {
      out[k] = v;
    }
  });
  return out;
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

app.post('/api/send-event', async (req, res) => {
  try {
    const { event_name, event_id, fbc, fbp, email } = req.body || {};

    const safeEventName = typeof event_name === 'string' && event_name ? event_name : 'PageView';
    const safeEventId = typeof event_id === 'string' && event_id ? event_id : ('_' + Math.random().toString(36).slice(2, 11));

    // e-mail só quando vier um de verdade
    const emailLimpo = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const hashedEmail = emailLimpo.includes('@') ? sha256(emailLimpo) : null;

    // IP e User-Agent do visitante (a Vercel põe o IP em x-forwarded-for)
    const clientIp =
      (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket?.remoteAddress ||
      null;
    const userAgent = req.headers['user-agent'] || null;

    // página que disparou o evento
    const referer = req.headers['referer'] || 'https://zero7.com.br/home/';

    const payload = compact({
      event_name: safeEventName,
      event_time: Math.floor(Date.now() / 1000),
      event_id: safeEventId,
      event_source_url: referer,
      action_source: 'website',
      user_data: {
        em: hashedEmail ? [hashedEmail] : null,
        fbc: fbc || null,
        fbp: fbp || null,
        client_ip_address: clientIp,
        client_user_agent: userAgent
      }
    });

    const url = `https://graph.facebook.com/v19.0/${process.env.FACEBOOK_PIXEL_ID}/events`;
    const fbResp = await axios.post(
      url,
      { data: [payload], access_token: process.env.FACEBOOK_ACCESS_TOKEN },
      { timeout: 10000 }
    );

    res.status(200).json({ success: true, fb: fbResp.data });
  } catch (err) {
    const data = err?.response?.data;
    console.error('Erro ao enviar evento:', data || err.message);
    res.status(500).json({ success: false, error: data || err.message });
  }
});

module.exports = app;
