// Público: devolve os dias e horários livres. Nunca devolve dados das clientes.
import { lerEstado } from '../lib/store.js';
import { agendaPublica, normalizaEstado, estadoVazio, hojeISO } from '../lib/agenda.js';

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
    const dias = agendaPublica(estado, escolhido.dur);
    return res.status(200).json({
      hoje: hojeISO(),
      servicos,
      servico: escolhido.id,
      janelaDias: estado.config.janelaDias,
      dias,
    });
  } catch (e) {
    return res.status(500).json({ error: 'Não consegui carregar os horários agora.' });
  }
}
