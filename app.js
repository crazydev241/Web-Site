import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import argon2 from 'argon2';
import crypto from 'node:crypto';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { read, update } from './store.js';

const hmac = v => crypto.createHmac('sha256', process.env.HMAC_KEY).update(v).digest('hex');
const sessions = new Map();
const opts = db => ({ whatsapp: '', name: 'CRAZY CHECK', color: '#ff6fa5', active: true, ...db.settings });
const limit = (max) => rateLimit({ windowMs: 15 * 60e3, limit: max, message: { error: 'Trop d’essais, réessaie plus tard.' } });

function purge(db) {
  const min = Date.now() - Number(process.env.RETENTION_DAYS || 90) * 864e5;
  db.entries = db.entries.filter(e => e.at >= min);
  const used = new Set(db.entries.map(e => e.phone));
  for (const k of Object.keys(db.profiles)) if (!used.has(k)) delete db.profiles[k];
}
function stats(db) {
  purge(db);
  const groups = Object.entries(db.profiles).map(([key, id]) => {
    const list = db.entries.filter(e => e.phone === key);
    return { id, occurrences: list.length, names: new Set(list.map(e => e.name)).size,
      first: Math.min(...list.map(e => e.at)), last: Math.max(...list.map(e => e.at)) };
  }).sort((a, b) => b.occurrences - a.occurrences);
  const days = [...Array(7)].map((_, i) => {
    const d = new Date(Date.now() - (6 - i) * 864e5).toISOString().slice(0, 10);
    return { d, n: db.entries.filter(e => new Date(e.at).toISOString().startsWith(d)).length };
  });
  return { total: db.entries.length, distinct: groups.length, repeated: groups.filter(g => g.occurrences > 1).length, today: days[6].n, days, groups };
}

export function createApp() {
  if ((process.env.HMAC_KEY || '').length < 32) throw new Error('HMAC_KEY manquante (32 caractères minimum)');
  const app = express();
  if (process.env.TRUST_PROXY) app.set('trust proxy', 1);
  app.use(helmet(), express.json({ limit: '2kb' }), express.static('public'));
  // CSRF : écritures en JSON uniquement, depuis la même origine
  app.use('/api', (req, res, next) => {
    const origin = req.get('origin');
    if (req.method !== 'GET' && (!req.is('application/json') || (origin && new URL(origin).host !== req.get('host'))))
      return res.status(403).json({ error: 'Requête refusée.' });
    next();
  });
  app.get('/api/public', async (req, res) => {
    const db = await read(), s = stats(db);
    res.json({ total: s.total, distinct: s.distinct, repeated: s.repeated, ...opts(db) });
  });
  app.post('/api/submit', limit(5), async (req, res) => {
    const { name, phone, consent, website, country } = req.body;
    if (!opts(await read()).active) return res.status(403).json({ error: 'Les participations sont fermées.' });
    const clean = typeof name === 'string' ? name.normalize('NFKC').trim().toLowerCase() : '';
    const num = typeof phone === 'string' ? parsePhoneNumberFromString(phone.replace(/^\s*00/, '+'), /^[A-Z]{2}$/.test(country) ? country : 'GA') : null;
    if (website || consent !== true || !clean || clean.length > 40 || !num?.isValid())
      return res.status(400).json({ error: 'Vérifie le pseudo, le numéro (avec +indicatif) et la case.' });
    const key = hmac('tel:' + num.number), nameKey = hmac('nom:' + clean), src = hmac('ip:' + req.ip);
    await update(db => {
      purge(db);
      // double clic ou renvoi : même source, même numéro en 24 h = une seule occurrence
      if (db.entries.some(e => e.phone === key && e.src === src && Date.now() - e.at < 864e5)) return;
      db.profiles[key] ??= 'CC-' + String(++db.seq).padStart(4, '0');
      db.entries.push({ phone: key, name: nameKey, src, at: Date.now() });
    });
    res.status(201).json({ ok: true });
  });
  app.post('/api/login', limit(10), async (req, res) => {
    const { user, password } = req.body, { admin } = await read();
    if (!admin || user !== admin.user || !(await argon2.verify(admin.hash, String(password))))
      return res.status(401).json({ error: 'Identifiants incorrects.' });
    const sid = crypto.randomBytes(32).toString('hex');
    sessions.set(sid, Date.now() + 36e5);
    res.cookie('sid', sid, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 36e5 }).json({ ok: true });
  });
  const auth = (req, res, next) => {
    const sid = /(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
    if (!(sessions.get(sid) > Date.now())) return res.status(401).json({ error: 'Connexion requise.' });
    next();
  };
  app.get('/api/admin/stats', auth, async (req, res) => {
    const db = await read();
    res.json({ ...stats(db), ...opts(db), log: db.log.slice(-20) });
  });
  app.delete('/api/admin/profile/:id', auth, express.json(), async (req, res) => {
    await update(db => {
      const key = Object.keys(db.profiles).find(k => db.profiles[k] === req.params.id);
      if (!key) return;
      db.entries = db.entries.filter(e => e.phone !== key);
      delete db.profiles[key];
      db.log.push({ at: Date.now(), action: 'suppression ' + req.params.id });
    });
    res.json({ ok: true });
  });
  app.put('/api/admin/settings', auth, async (req, res) => {
    const { whatsapp = '', name, color, active } = req.body;
    if (whatsapp && !/^https:\/\/(www\.)?whatsapp\.com\/channel\/[\w-]+$/.test(whatsapp)) return res.status(400).json({ error: 'Lien de chaîne invalide.' });
    if (typeof name !== 'string' || !name.trim() || name.length > 30 || !/^#[0-9a-f]{6}$/i.test(color) || typeof active !== 'boolean')
      return res.status(400).json({ error: 'Réglages invalides.' });
    await update(db => { db.settings = { whatsapp, name: name.trim(), color, active }; db.log.push({ at: Date.now(), action: 'réglages modifiés' }); });
    res.json({ ok: true });
  });
  app.use((req, res) => res.status(404).sendFile('404.html', { root: 'public' }));
  app.use((err, req, res, next) => { console.error(err.message); res.status(err.status || 500).json({ error: 'Erreur serveur.' }); });
  return app;
}
