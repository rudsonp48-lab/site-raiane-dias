// Ações do painel, separadas do servidor para poderem ser testadas.
import {
  normalizaConfig, normalizaCliente, normalizaTarefa, achaOuCriaCliente,
  hojeISO, somaDias, ehDataISO, ehHora, paraMin, novoId, soDigitos, diaDaSemana,
} from './agenda.js';

const txt = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const num = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

function conflito(estado, { data, hora, dur, ignorarId, profId }) {
  const ini = paraMin(hora), fim = ini + dur;
  return estado.reservas.some((r) => {
    if (r.id === ignorarId || r.data !== data || r.status === 'cancelado') return false;
    if (profId && r.profId !== profId) return false; // cada profissional tem a sua própria agenda
    const a = paraMin(r.hora), b = a + r.dur;
    return ini < b && fim > a;
  });
}

export function recorte(estado) {
  const hoje = hojeISO();
  const corte = somaDias(hoje, -200);
  return {
    hoje,
    diaSemana: diaDaSemana(hoje),
    config: estado.config,
    tarefas: estado.tarefas,
    clientes: estado.clientes.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    reservas: estado.reservas.filter((r) => r.data >= corte).sort((x, y) => (x.data + x.hora < y.data + y.hora ? -1 : 1)),
  };
}

// Devolve { http, json, mudou }. Não grava nada: quem chama decide.
export function aplicaAcao(estado, b) {
  const acao = String((b && b.acao) || 'listar');
  let mudou = false;

    if (acao === 'status') {
      const r = estado.reservas.find((x) => x.id === String(b.id || ''));
      if (!r) return { http: 404, json: { error: 'Horário não encontrado.' } };
      if (!['pendente', 'confirmado', 'cancelado'].includes(b.status)) return { http: 400, json: { error: 'Status inválido.' } };
      r.status = b.status;
      mudou = true;

    } else if (acao === 'criar') {
      const data = String(b.data || ''), hora = String(b.hora || '');
      if (!ehDataISO(data) || !ehHora(hora)) return { http: 400, json: { error: 'Data ou horário inválido.' } };
      const dur = num(b.dur, 480) || 60;
      const equipe = estado.config.profissionais;
      const prof = equipe.find((p) => p.id === String(b.prof || '')) || equipe.find((p) => p.ativo) || equipe[0];
      if (!b.forcar && conflito(estado, { data, hora, dur, profId: prof.id })) {
        return { http: 409, json: { error: 'Esse horário bate com outro atendimento. Marque "encaixar mesmo assim" se for proposital.' } };
      }
      const cliente = achaOuCriaCliente(estado, { nome: txt(b.nome, 60), tel: soDigitos(b.tel) });
      estado.reservas.push({
        id: novoId(), data, hora, dur,
        servico: txt(b.servico, 48) || 'Atendimento',
        nome: cliente.nome || txt(b.nome, 60), tel: cliente.tel,
        obs: txt(b.obs, 300),
        status: 'confirmado',
        criado: new Date().toISOString(),
        valor: num(b.valor, 99999), pago: !!b.pago,
        origem: 'painel', clienteId: cliente.id, profId: prof.id,
      });
      mudou = true;

    } else if (acao === 'editar') {
      const r = estado.reservas.find((x) => x.id === String(b.id || ''));
      if (!r) return { http: 404, json: { error: 'Atendimento não encontrado.' } };
      const data = b.data != null ? String(b.data) : r.data;
      const hora = b.hora != null ? String(b.hora) : r.hora;
      const dur = b.dur != null ? (num(b.dur, 480) || r.dur) : r.dur;
      if (!ehDataISO(data) || !ehHora(hora)) return { http: 400, json: { error: 'Data ou horário inválido.' } };
      const novaProf = b.prof != null ? (estado.config.profissionais.find((p) => p.id === String(b.prof)) || null) : null;
      const idProf = novaProf ? novaProf.id : r.profId;
      if (!b.forcar && conflito(estado, { data, hora, dur, ignorarId: r.id, profId: idProf })) {
        return { http: 409, json: { error: 'Esse horário bate com outro atendimento.' } };
      }
      r.data = data; r.hora = hora; r.dur = dur; r.profId = idProf;
      if (b.servico != null) r.servico = txt(b.servico, 48);
      if (b.obs != null) r.obs = txt(b.obs, 300);
      if (b.valor != null) r.valor = num(b.valor, 99999);
      if (b.pago != null) r.pago = !!b.pago;
      if (b.nome != null) r.nome = txt(b.nome, 60);
      if (b.tel != null) r.tel = soDigitos(b.tel);
      if (b.status && ['pendente', 'confirmado', 'cancelado'].includes(b.status)) r.status = b.status;
      mudou = true;

    } else if (acao === 'remover') {
      const n = estado.reservas.length;
      estado.reservas = estado.reservas.filter((r) => r.id !== String(b.id || ''));
      mudou = estado.reservas.length !== n;

    } else if (acao === 'cliente') {
      const c = b.cliente && typeof b.cliente === 'object' ? b.cliente : {};
      if (b.remover) {
        const id = String(b.remover);
        const quantos = estado.reservas.filter((r) => r.clienteId === id).length;
        if (quantos && !b.comHistorico) {
          return { http: 409, json: { error: 'Essa cliente tem ' + quantos + ' atendimento(s). Apague junto com o histórico.', atendimentos: quantos } };
        }
        estado.clientes = estado.clientes.filter((x) => x.id !== id);
        if (b.comHistorico) estado.reservas = estado.reservas.filter((r) => r.clienteId !== id);
        mudou = true;
      } else {
        const existente = estado.clientes.find((x) => x.id === String(c.id || ''));
        if (existente) {
          if (c.nome != null) existente.nome = txt(c.nome, 60);
          if (c.tel != null) existente.tel = soDigitos(c.tel);
          if (c.obs != null) existente.obs = String(c.obs).slice(0, 600);
          if (c.nasc != null) existente.nasc = /^\d{2}-\d{2}$/.test(c.nasc) ? c.nasc : '';
        } else {
          if (!txt(c.nome, 60) && !soDigitos(c.tel)) return { http: 400, json: { error: 'Escreva o nome ou o telefone.' } };
          estado.clientes.push(normalizaCliente(c));
        }
        mudou = true;
      }

    } else if (acao === 'importar') {
      const cls = Array.isArray(b.clientes) ? b.clientes.slice(0, 2000) : [];
      const rss = Array.isArray(b.reservas) ? b.reservas.slice(0, 2000) : [];
      let nc = 0, nr = 0;
      for (const c of cls) {
        const nome = txt(c.nome, 60), tel = soDigitos(c.tel);
        if (!nome && !tel) continue;
        const achou = estado.clientes.find((x) => (tel && x.tel === tel) || (!tel && x.nome.toLowerCase() === nome.toLowerCase()));
        if (achou) {
          if (!achou.nome && nome) achou.nome = nome;
          if (!achou.obs && c.obs) achou.obs = String(c.obs).slice(0, 600);
          continue;
        }
        estado.clientes.push(normalizaCliente(c)); nc++;
      }
      for (const r of rss) {
        const data = String(r.data || ''), hora = String(r.hora || '');
        if (!ehDataISO(data) || !ehHora(hora)) continue;
        if (estado.reservas.some((x) => x.data === data && x.hora === hora && soDigitos(x.tel) === soDigitos(r.tel))) continue;
        const cliente = achaOuCriaCliente(estado, { nome: txt(r.nome, 60), tel: soDigitos(r.tel) });
        estado.reservas.push({
          id: novoId(), data, hora, dur: num(r.dur, 480) || 90,
          servico: txt(r.servico, 48) || 'Atendimento',
          nome: cliente.nome, tel: cliente.tel, obs: txt(r.obs, 300),
          status: 'confirmado', criado: new Date().toISOString(),
          valor: num(r.valor, 99999), pago: !!r.pago, origem: 'painel', clienteId: cliente.id,
        });
        nr++;
      }
      mudou = nc > 0 || nr > 0;
      return { http: 200, json: { ok: true, importados: { clientes: nc, reservas: nr } }, mudou };

    } else if (acao === 'tarefa') {
      if (b.remover) {
        const n = estado.tarefas.length;
        estado.tarefas = estado.tarefas.filter((t) => t.id !== String(b.remover));
        mudou = estado.tarefas.length !== n;
      } else if (b.concluir) {
        const t = estado.tarefas.find((x) => x.id === String(b.concluir));
        if (!t) return { http: 404, json: { error: 'Tarefa não encontrada.' } };
        const dia = ehDataISO(b.dia) ? b.dia : hojeISO();
        if (t.dow === null) t.feita = !t.feita;
        else t.feitaEm = t.feitaEm === dia ? '' : dia;
        mudou = true;
      } else {
        const t = b.tarefa && typeof b.tarefa === 'object' ? b.tarefa : {};
        const existente = estado.tarefas.find((x) => x.id === String(t.id || ''));
        if (existente) {
          if (t.titulo != null) existente.titulo = txt(t.titulo, 120);
          if (t.data != null) existente.data = ehDataISO(t.data) ? t.data : '';
          if (t.dow !== undefined) existente.dow = Number.isInteger(t.dow) ? t.dow : null;
          if (t.prioridade != null) existente.prioridade = !!t.prioridade;
        } else {
          if (!txt(t.titulo, 120)) return { http: 400, json: { error: 'Escreva a tarefa.' } };
          if (estado.tarefas.length >= 300) return { http: 409, json: { error: 'Muitas tarefas guardadas. Apague algumas antes.' } };
          estado.tarefas.push(normalizaTarefa(t));
        }
        mudou = true;
      }

    } else if (acao === 'config') {
      estado.config = normalizaConfig(b.config);
      mudou = true;

    } else if (acao === 'bloquear') {
      // um dia só, ou um período de férias (de … até)
      const de = String(b.de || b.data || '');
      const ate = String(b.ate || b.de || b.data || '');
      if (!ehDataISO(de) || !ehDataISO(ate)) return { http: 400, json: { error: 'Data inválida.' } };
      if (ate < de) return { http: 400, json: { error: 'A data final é antes da inicial.' } };

      const dias = [];
      for (let d = de, guarda = 0; d <= ate && guarda < 400; d = somaDias(d, 1), guarda++) dias.push(d);
      if (dias.length > 120) return { http: 400, json: { error: 'No máximo 120 dias de uma vez.' } };

      const set = new Set(estado.config.bloqueios);
      for (const d of dias) { if (b.remover) set.delete(d); else set.add(d); }
      estado.config.bloqueios = [...set].sort().slice(-200);
      mudou = true;

      // quem já tinha horário marcado nesses dias
      const afetados = b.remover ? [] : estado.reservas
        .filter((r) => dias.includes(r.data) && r.status !== 'cancelado')
        .sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora))
        .map((r) => ({ id: r.id, nome: r.nome, tel: r.tel, data: r.data, hora: r.hora, servico: r.servico }));
      return { http: 200, json: { ok: true, dias: dias.length, de, ate, afetados }, mudou: true };

    } else if (acao === 'cancelarLote') {
      const ids = Array.isArray(b.ids) ? b.ids.map(String).slice(0, 200) : [];
      const nota = txt(b.motivo, 120) || 'estúdio fechado nesse dia';
      let quantos = 0;
      for (const r of estado.reservas) {
        if (!ids.includes(r.id) || r.status === 'cancelado') continue;
        r.status = 'cancelado';
        r.obs = r.obs ? r.obs + ' · ' + nota : nota;
        quantos++;
      }
      if (quantos) mudou = true;
      return { http: 200, json: { ok: true, cancelados: quantos }, mudou };

    } else if (acao === 'limpar') {
      const corte = somaDias(hojeISO(), -365);
      const antes = estado.reservas.length;
      estado.reservas = estado.reservas.filter((r) => r.data >= corte);
      mudou = estado.reservas.length !== antes;
    }

  return { http: 200, json: { ok: true }, mudou };
}
