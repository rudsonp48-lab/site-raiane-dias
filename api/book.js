// Público: registra um pedido de horário. A confirmação final é feita pela Raiane no WhatsApp.
import { lerEstado, gravarEstado } from '../lib/store.js';
import { avisaTodos } from '../lib/push.js';
import { normalizaEstado, estadoVazio, podeAgendar, novoId, dataPorExtenso, hojeISO, achaOuCriaCliente, quemEstaLivre, profissionaisAtivos } from '../lib/agenda.js';

const limpo = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });

  const b = (req.body && typeof req.body === 'object') ? req.body : {};
  const nome = limpo(b.nome, 60);
  const tel = String(b.tel || '').replace(/\D/g, '').slice(0, 13);
  const obs = limpo(b.obs, 300);

  if (nome.length < 2) return res.status(400).json({ error: 'Escreva seu nome.' });
  if (tel.length < 10) return res.status(400).json({ error: 'Escreva seu WhatsApp com DDD.' });

  try {
    const { bruto, antigas } = await lerEstado();
    const estado = bruto ? normalizaEstado(bruto) : estadoVazio();

    const servico = estado.config.servicos.find((s) => s.id === String(b.servico || ''));
    if (!servico) return res.status(400).json({ error: 'Escolha um serviço.' });

    const data = String(b.data || '');
    const hora = String(b.hora || '');
    const equipe = profissionaisAtivos(estado.config);
    const pedida = String(b.prof || '');
    const escolhida = equipe.find((p) => p.id === pedida);
    if (pedida && !escolhida) return res.status(400).json({ error: 'Escolha quem vai te atender.' });

    const erro = podeAgendar(estado, { data, hora, dur: servico.dur, profId: escolhida ? escolhida.id : '' });
    if (erro) return res.status(409).json({ error: erro });

    // sem escolha: fica com quem estiver livre naquele horário (a menos ocupada da semana primeiro)
    let prof = escolhida;
    if (!prof) {
      const livres = quemEstaLivre(estado.config, estado.reservas, data, hora, servico.dur);
      const carga = (p) => estado.reservas.filter((r) => r.profId === p.id && r.data >= hojeISO() && r.status !== 'cancelado').length;
      prof = livres.sort((a, c) => carga(a) - carga(c))[0];
      if (!prof) return res.status(409).json({ error: 'Esse horário acabou de ser ocupado. Escolha outro, por favor.' });
    }

    const futuras = estado.reservas.filter((r) => r.tel === tel && r.status !== 'cancelado' && r.data >= hojeISO());
    if (futuras.length >= 3) {
      return res.status(429).json({ error: 'Você já tem horários marcados. Fale com a Raiane no WhatsApp para marcar mais um.' });
    }

    const cliente = achaOuCriaCliente(estado, { nome, tel });
    if (obs && !cliente.obs) cliente.obs = obs;

    const reserva = {
      id: novoId(),
      data,
      hora,
      dur: servico.dur,
      servico: servico.nome,
      nome,
      tel,
      obs,
      status: 'pendente',
      criado: new Date().toISOString(),
      valor: 0,
      pago: false,
      origem: 'site',
      clienteId: cliente.id,
      profId: prof.id,
    };
    estado.reservas.push(reserva);

    // avisa a Raiane no celular (se falhar, o agendamento continua valendo)
    try {
      if (estado.avisos && estado.avisos.length) {
        const mortas = await avisaTodos(estado.avisos, {
          titulo: 'Novo horário pedido',
          corpo: nome + ' · ' + dataPorExtenso(data) + ' às ' + hora + ' · ' + servico.nome
            + (estado.config.profissionais.length > 1 ? ' · com ' + prof.nome : ''),
          url: '/admin',
          tag: 'pedido-' + reserva.id,
        });
        if (mortas.length) estado.avisos = estado.avisos.filter((a) => !mortas.includes(a.endpoint));
      }
    } catch (e) { /* aviso é extra, nunca derruba o agendamento */ }

    await gravarEstado(estado, antigas);

    return res.status(200).json({
      ok: true,
      id: reserva.id,
      resumo: { servico: servico.nome, data, hora, dataTexto: dataPorExtenso(data), com: prof.nome },
    });
  } catch (e) {
    return res.status(500).json({ error: 'Não consegui registrar agora. Tente de novo ou chame no WhatsApp.' });
  }
}
