// Painel (com senha): ver pedidos, confirmar, cancelar, mudar horários de trabalho e bloquear dias.
import { checkAuth, sleep } from '../lib/auth.js';
import { lerEstado, gravarEstado } from '../lib/store.js';
import { normalizaEstado, estadoVazio, normalizaConfig, hojeISO, somaDias, ehDataISO } from '../lib/agenda.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
  const a = checkAuth(req);
  if (!a.ok) { await sleep(700); return res.status(a.status).json({ error: a.msg }); }

  const b = (req.body && typeof req.body === 'object') ? req.body : {};
  const acao = String(b.acao || 'listar');

  try {
    const { bruto, antigas } = await lerEstado();
    const estado = bruto ? normalizaEstado(bruto) : estadoVazio();
    let mudou = false;

    if (acao === 'status') {
      const r = estado.reservas.find((x) => x.id === String(b.id || ''));
      if (!r) return res.status(404).json({ error: 'Horário não encontrado.' });
      if (!['pendente', 'confirmado', 'cancelado'].includes(b.status)) return res.status(400).json({ error: 'Status inválido.' });
      r.status = b.status;
      mudou = true;
    } else if (acao === 'config') {
      estado.config = normalizaConfig(b.config);
      mudou = true;
    } else if (acao === 'bloquear') {
      const d = String(b.data || '');
      if (!ehDataISO(d)) return res.status(400).json({ error: 'Data inválida.' });
      const set = new Set(estado.config.bloqueios);
      if (b.remover) set.delete(d); else set.add(d);
      estado.config.bloqueios = [...set].sort().slice(0, 200);
      mudou = true;
    } else if (acao === 'limpar') {
      const corte = somaDias(hojeISO(), -60);
      const antes = estado.reservas.length;
      estado.reservas = estado.reservas.filter((r) => r.data >= corte);
      mudou = estado.reservas.length !== antes;
    }

    if (mudou) await gravarEstado(estado, antigas);

    const corte = somaDias(hojeISO(), -14);
    return res.status(200).json({
      ok: true,
      hoje: hojeISO(),
      config: estado.config,
      reservas: estado.reservas.filter((r) => r.data >= corte).sort((x, y) => (x.data + x.hora < y.data + y.hora ? -1 : 1)),
    });
  } catch (e) {
    return res.status(500).json({ error: 'Não consegui acessar a agenda. Confira se o Blob está conectado no Vercel.' });
  }
}
