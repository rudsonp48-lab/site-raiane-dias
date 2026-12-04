// Roda uma vez por dia (cron da Vercel): avisa a Raiane dos atendimentos de amanhã.
import { lerEstado, gravarEstado } from '../lib/store.js';
import { normalizaEstado, estadoVazio, hojeISO, somaDias, dataPorExtenso } from '../lib/agenda.js';
import { avisaTodos, temVapid } from '../lib/push.js';
import { confere } from '../lib/auth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const segredo = process.env.CRON_SECRET;
  const daVercel = segredo && req.headers.authorization === 'Bearer ' + segredo;
  if (!daVercel && !confere(req)) return res.status(401).json({ error: 'Sem permissão.' });

  try {
    const { bruto, antigas } = await lerEstado();
    const estado = bruto ? normalizaEstado(bruto) : estadoVazio();
    const amanha = somaDias(hojeISO(), 1);
    const lista = estado.reservas
      .filter((r) => r.data === amanha && r.status !== 'cancelado')
      .sort((a, b) => a.hora.localeCompare(b.hora));

    if (!lista.length) return res.status(200).json({ ok: true, amanha, atendimentos: 0, avisados: 0 });
    if (!temVapid() || !estado.avisos.length) {
      return res.status(200).json({ ok: true, amanha, atendimentos: lista.length, avisados: 0, motivo: 'nenhum aparelho inscrito' });
    }

    const nomes = lista.map((r) => r.hora + ' ' + String(r.nome || '').split(' ')[0]).join(' · ');
    const mortas = await avisaTodos(estado.avisos, {
      titulo: 'Amanhã: ' + lista.length + ' atendimento' + (lista.length > 1 ? 's' : ''),
      corpo: dataPorExtenso(amanha) + ' — ' + nomes.slice(0, 140) + '. Toque para avisar as clientes.',
      url: '/admin#lembretes',
      tag: 'lembretes-' + amanha,
    });
    if (mortas.length) {
      estado.avisos = estado.avisos.filter((a) => !mortas.includes(a.endpoint));
      await gravarEstado(estado, antigas);
    }
    return res.status(200).json({ ok: true, amanha, atendimentos: lista.length, avisados: estado.avisos.length });
  } catch (e) {
    return res.status(500).json({ error: 'Falhou ao montar os lembretes.' });
  }
}
