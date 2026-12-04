// Público: devolve os dias e horários livres. Nunca devolve dados das clientes.
import { lerEstado } from '../lib/store.js';
import { agendaPublica, normalizaEstado, estadoVazio, hojeISO, profissionaisAtivos } from '../lib/agenda.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    let estado;
    try {
      const { bruto } = await lerEstado();
      estado = bruto ? normalizaEstado(bruto) : estadoVazio();
    } catch (e) {
      estado = estadoVazio(); // agenda ainda não criada: mostra a grade padrão
    }
    const servicos = estado.config.servicos;
    const pedido = String((req.query && req.query.servico) || '');
    const escolhido = servicos.find((s) => s.id === pedido) || servicos[0];
    const equipe = profissionaisAtivos(estado.config);
    const pedidoProf = String((req.query && req.query.prof) || '');
    const prof = equipe.find((p) => p.id === pedidoProf) ? pedidoProf : '';
    const dias = agendaPublica(estado, escolhido.dur, { profId: prof });
    return res.status(200).json({
      hoje: hojeISO(),
      servicos,
      servico: escolhido.id,
      equipe: equipe.map((p) => ({ id: p.id, nome: p.nome, cor: p.cor })),
      prof,
      janelaDias: estado.config.janelaDias,
      dias,
    });
  } catch (e) {
    return res.status(500).json({ error: 'Não consegui carregar os horários agora.' });
  }
}
