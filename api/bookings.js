// Painel (com senha): agenda, clientes, financeiro e importação.
import { checkAuth, sleep } from '../lib/auth.js';
import { lerEstado, gravarEstado } from '../lib/store.js';
import { normalizaEstado, estadoVazio } from '../lib/agenda.js';
import { aplicaAcao, recorte } from '../lib/painel.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
  const a = checkAuth(req);
  if (!a.ok) { await sleep(700); return res.status(a.status).json({ error: a.msg }); }

  try {
    const { bruto, antigas } = await lerEstado();
    const estado = bruto ? normalizaEstado(bruto) : estadoVazio();
    const r = aplicaAcao(estado, (req.body && typeof req.body === 'object') ? req.body : {});
    if (r.mudou) await gravarEstado(estado, antigas);
    if (r.http !== 200) return res.status(r.http).json(r.json);
    return res.status(200).json({ ...r.json, ...recorte(estado) });
  } catch (e) {
    return res.status(500).json({ error: 'Não consegui acessar a agenda. Confira se o Blob está conectado no Vercel.' });
  }
}
