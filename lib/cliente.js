// Área "meus horários": a própria cliente consulta, cancela e pede remarcação.
// Só devolve dados quando telefone E primeiro nome batem com a ficha.
import { soDigitos, hojeISO, dataPorExtenso, achaProfissional } from './agenda.js';

const chave = (t) =>
  String(t || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/)[0] || '';

export function meusHorarios(estado, { tel, nome }) {
  const t = soDigitos(tel);
  const pn = chave(nome);
  if (t.length < 10 || pn.length < 2) return { http: 400, json: { error: 'Escreva seu nome e o WhatsApp com DDD.' } };

  const minhas = estado.reservas.filter((r) => soDigitos(r.tel) === t);
  const cliente = estado.clientes.find((c) => soDigitos(c.tel) === t);
  const nomeFicha = chave((cliente && cliente.nome) || (minhas[0] && minhas[0].nome));
  if (!minhas.length || !nomeFicha || nomeFicha !== pn) {
    return { http: 404, json: { error: 'Não encontrei horários com esse nome e esse WhatsApp. Confira os dois ou chame no WhatsApp.' } };
  }

  const hoje = hojeISO();
  const proximos = minhas
    .filter((r) => r.data >= hoje && r.status !== 'cancelado')
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora))
    .map((r) => {
      const p = achaProfissional(estado.config, r.profId);
      return {
        id: r.id, data: r.data, hora: r.hora, servico: r.servico, status: r.status,
        dataTexto: dataPorExtenso(r.data), com: p ? p.nome : '',
      };
    });
  const anteriores = minhas.filter((r) => r.data < hoje && r.status !== 'cancelado').length;
  return { http: 200, json: { ok: true, nome: (cliente && cliente.nome) || minhas[0].nome, proximos, anteriores } };
}

export function cancelaPelaCliente(estado, { id, tel, nome, motivo }) {
  const r = meusHorarios(estado, { tel, nome });
  if (r.http !== 200) return { ...r, mudou: false };
  const alvo = estado.reservas.find((x) => x.id === String(id || '') && soDigitos(x.tel) === soDigitos(tel));
  if (!alvo) return { http: 404, json: { error: 'Esse horário não está mais na agenda.' }, mudou: false };
  if (alvo.data < hojeISO()) return { http: 409, json: { error: 'Esse horário já passou.' }, mudou: false };
  if (alvo.status === 'cancelado') return { http: 200, json: { ok: true, jaEstava: true }, mudou: false };
  alvo.status = 'cancelado';
  const nota = 'cancelado pela cliente' + (motivo ? ': ' + String(motivo).slice(0, 120) : '');
  alvo.obs = alvo.obs ? alvo.obs + ' · ' + nota : nota;
  return {
    http: 200,
    json: { ok: true, cancelado: { data: alvo.data, hora: alvo.hora, servico: alvo.servico, dataTexto: dataPorExtenso(alvo.data) } },
    mudou: true,
  };
}
