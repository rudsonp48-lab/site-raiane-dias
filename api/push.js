// Avisos no celular da Raiane: a página se inscreve aqui (precisa da senha do painel).
import { lerEstado, gravarEstado } from '../lib/store.js';
import { normalizaEstado, estadoVazio, normalizaAviso } from '../lib/agenda.js';
import { confere } from '../lib/auth.js';
import { temVapid, vapidPublica, envia } from '../lib/push.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // a chave pública não é segredo: a página precisa dela para se inscrever
  if (req.method === 'GET') return res.status(200).json({ ativo: temVapid(), chave: vapidPublica() });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
  if (!confere(req)) return res.status(401).json({ error: 'Senha incorreta.' });
  if (!temVapid()) return res.status(503).json({ error: 'Os avisos ainda não foram ligados no servidor (falta a chave VAPID).' });

  const b = (req.body && typeof req.body === 'object') ? req.body : {};
  try {
    const { bruto, antigas } = await lerEstado();
    const estado = bruto ? normalizaEstado(bruto) : estadoVazio();

    if (b.remover) {
      const antes = estado.avisos.length;
      estado.avisos = estado.avisos.filter((a) => a.endpoint !== String(b.remover));
      if (estado.avisos.length !== antes) await gravarEstado(estado, antigas);
      return res.status(200).json({ ok: true, aparelhos: estado.avisos.length });
    }

    const novo = normalizaAviso(b.inscricao || {});
    if (!novo.endpoint || !novo.p256dh || !novo.auth) return res.status(400).json({ error: 'Inscrição inválida.' });
    estado.avisos = estado.avisos.filter((a) => a.endpoint !== novo.endpoint).concat([novo]).slice(-10);
    await gravarEstado(estado, antigas);

    if (b.testar) {
      const r = await envia(novo, { titulo: 'Avisos ligados ✓', corpo: 'É assim que você vai saber de cada horário novo.', url: '/admin' });
      return res.status(200).json({ ok: true, aparelhos: estado.avisos.length, teste: r });
    }
    return res.status(200).json({ ok: true, aparelhos: estado.avisos.length });
  } catch (e) {
    return res.status(500).json({ error: 'Não consegui salvar o aviso agora.' });
  }
}
