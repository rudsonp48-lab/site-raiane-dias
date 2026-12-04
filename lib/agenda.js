// Regras da agenda: dias de funcionamento, grade de horários e checagem de conflito.
// Tudo em horário de Brasília, independente de onde o servidor estiver.

export const TZ = 'America/Sao_Paulo';

export const CONFIG_PADRAO = {
  // 0 = domingo … 6 = sábado. Terça a sábado.
  horarios: {
    2: [['09:00', '18:00']],
    3: [['09:00', '18:00']],
    4: [['09:00', '18:00']],
    5: [['09:00', '19:00']],
    6: [['08:00', '17:00']],
  },
  pausas: { 2: [['12:00', '13:00']], 3: [['12:00', '13:00']], 4: [['12:00', '13:00']], 5: [['12:00', '13:00']] }, // almoço
  passo: 30, // de quanto em quanto tempo um horário pode começar (minutos)
  antecedenciaHoras: 3, // tempo mínimo entre agora e o horário escolhido
  janelaDias: 35, // até quantos dias à frente dá para agendar
  bloqueios: [], // ['2026-12-25'] feriados, férias, dias fechados
  profissionais: [
    { id: 'raiane', nome: 'Raiane', cor: '#d8b9a6', ativo: true, horarios: null, pausas: null },
  ],
  servicos: [
    { id: 'banho', nome: 'Banho de gel', dur: 90 },
    { id: 'simples', nome: 'Alongamento simples', dur: 120 },
    { id: 'decorado', nome: 'Alongamento decorado', dur: 150 },
    { id: 'extremo', nome: 'Alongamento extremo', dur: 180 },
    { id: 'manutencao', nome: 'Manutenção', dur: 90 },
    { id: 'remocao', nome: 'Remoção', dur: 45 },
  ],
};

export const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/* ---------- datas (sem depender do fuso do servidor) ---------- */

export function hojeISO(tz = TZ) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function minutosAgora(tz = TZ) {
  const s = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
}

export function diaDaSemana(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function somaDias(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function ehDataISO(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00Z'));
}

export function ehHora(v) {
  return typeof v === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(v);
}

export const paraMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const paraHora = (min) => String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');

/* ---------- configuração ---------- */

export const PALETA_PROF = ['#d8b9a6', '#9fb8c8', '#c8a2c8', '#a8c3a0', '#dcc07a', '#c99090'];

const slugId = (t, alt) =>
  String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || alt;

function faixasPorDia(raw, minDur) {
  const fora = {};
  for (let d = 0; d <= 6; d++) {
    const brutas = Array.isArray((raw || {})[d]) ? raw[d] : [];
    const faixas = [];
    for (const f of brutas.slice(0, 3)) {
      if (!Array.isArray(f) || !ehHora(f[0]) || !ehHora(f[1])) continue;
      if (paraMin(f[1]) - paraMin(f[0]) < minDur) continue;
      faixas.push([f[0], f[1]]);
    }
    if (faixas.length) fora[d] = faixas;
  }
  return fora;
}

export function normalizaProfissional(p, i) {
  const q = p && typeof p === 'object' ? p : {};
  const nome = String(q.nome || '').trim().slice(0, 40);
  const propria = q.horarios && typeof q.horarios === 'object' ? faixasPorDia(q.horarios, 30) : null;
  const pausas = q.pausas && typeof q.pausas === 'object' ? faixasPorDia(q.pausas, 1) : null;
  return {
    id: slugId(q.id || nome, 'prof-' + (i + 1)),
    nome: nome || 'Profissional ' + (i + 1),
    cor: /^#[0-9a-fA-F]{6}$/.test(String(q.cor || '')) ? String(q.cor) : PALETA_PROF[i % PALETA_PROF.length],
    ativo: q.ativo !== false,
    horarios: propria && Object.keys(propria).length ? propria : null, // null = segue a escala do estúdio
    pausas: pausas && Object.keys(pausas).length ? pausas : null,
  };
}

export function profissionaisAtivos(config) {
  const lista = (config.profissionais || []).filter((p) => p.ativo);
  return lista.length ? lista : (config.profissionais || []).slice(0, 1);
}

export function achaProfissional(config, id) {
  return (config.profissionais || []).find((p) => p.id === String(id || '')) || null;
}

export function normalizaConfig(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const horarios = {};
  for (let d = 0; d <= 6; d++) {
    const faixasRaw = Array.isArray((c.horarios || {})[d]) ? c.horarios[d] : (CONFIG_PADRAO.horarios[d] || []);
    const faixas = [];
    for (const f of faixasRaw.slice(0, 3)) {
      if (!Array.isArray(f) || !ehHora(f[0]) || !ehHora(f[1])) continue;
      if (paraMin(f[1]) - paraMin(f[0]) < 30) continue;
      faixas.push([f[0], f[1]]);
    }
    if (faixas.length) horarios[d] = faixas;
  }
  const servicosRaw = Array.isArray(c.servicos) && c.servicos.length ? c.servicos : CONFIG_PADRAO.servicos;
  const servicos = [];
  for (const s of servicosRaw.slice(0, 12)) {
    const nome = String((s && s.nome) || '').trim().slice(0, 48);
    const dur = Math.min(480, Math.max(15, Math.round(Number((s && s.dur) || 0) / 15) * 15 || 60));
    if (!nome) continue;
    const id = String((s && s.id) || nome).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'servico';
    if (servicos.some((x) => x.id === id)) continue;
    servicos.push({ id, nome, dur });
  }
  const pausas = {};
  for (let d = 0; d <= 6; d++) {
    const brutas = Array.isArray((c.pausas || {})[d]) ? c.pausas[d] : (c.pausas ? [] : (CONFIG_PADRAO.pausas[d] || []));
    const faixas = [];
    for (const f of brutas.slice(0, 3)) {
      if (!Array.isArray(f) || !ehHora(f[0]) || !ehHora(f[1])) continue;
      if (paraMin(f[1]) <= paraMin(f[0])) continue;
      faixas.push([f[0], f[1]]);
    }
    if (faixas.length) pausas[d] = faixas;
  }
  const brutosProf = Array.isArray(c.profissionais) && c.profissionais.length ? c.profissionais : CONFIG_PADRAO.profissionais;
  const profissionais = [];
  for (const p of brutosProf.slice(0, 12)) {
    const np = normalizaProfissional(p, profissionais.length);
    if (profissionais.some((x) => x.id === np.id)) np.id = np.id + '-' + (profissionais.length + 1);
    profissionais.push(np);
  }
  if (!profissionais.some((p) => p.ativo)) profissionais[0].ativo = true;
  const bloqueios = (Array.isArray(c.bloqueios) ? c.bloqueios : []).filter(ehDataISO).slice(0, 200);
  return {
    horarios: Object.keys(horarios).length ? horarios : CONFIG_PADRAO.horarios,
    pausas,
    passo: [15, 20, 30, 60].includes(Number(c.passo)) ? Number(c.passo) : CONFIG_PADRAO.passo,
    antecedenciaHoras: Math.min(72, Math.max(0, Number(c.antecedenciaHoras) >= 0 ? Number(c.antecedenciaHoras) : CONFIG_PADRAO.antecedenciaHoras)),
    janelaDias: Math.min(120, Math.max(7, Number(c.janelaDias) || CONFIG_PADRAO.janelaDias)),
    bloqueios: [...new Set(bloqueios)].sort(),
    servicos: servicos.length ? servicos : CONFIG_PADRAO.servicos,
    profissionais,
  };
}

export function normalizaAviso(a) {
  const q = a && typeof a === 'object' ? a : {};
  return {
    endpoint: String(q.endpoint || '').slice(0, 500),
    p256dh: String(q.p256dh || '').slice(0, 200),
    auth: String(q.auth || '').slice(0, 60),
    aparelho: String(q.aparelho || '').slice(0, 60),
    criado: typeof q.criado === 'string' ? q.criado : new Date().toISOString(),
  };
}

export function estadoVazio() {
  return { v: 3, config: normalizaConfig(null), reservas: [], clientes: [], tarefas: [], avisos: [] };
}

export function normalizaTarefa(t) {
  const o = t && typeof t === 'object' ? t : {};
  const dow = Number.isInteger(o.dow) && o.dow >= 0 && o.dow <= 6 ? o.dow : null;
  return {
    id: String(o.id || '').slice(0, 24) || novoId(),
    titulo: String(o.titulo || '').replace(/\s+/g, ' ').trim().slice(0, 120),
    data: ehDataISO(o.data) ? o.data : '',
    dow,
    prioridade: !!o.prioridade,
    feita: !!o.feita,
    feitaEm: ehDataISO(o.feitaEm) ? o.feitaEm : '',
    criado: typeof o.criado === 'string' ? o.criado : new Date().toISOString(),
  };
}

// Tarefas que valem para um dia: as marcadas nele e as que se repetem naquele dia da semana.
export function tarefasDoDia(tarefas, iso) {
  const d = diaDaSemana(iso);
  return tarefas
    .filter((t) => t.data === iso || (t.dow === d && !t.data))
    .map((t) => ({ ...t, concluida: t.dow === null ? t.feita : t.feitaEm === iso }));
}

export function normalizaEstado(raw) {
  const e = raw && typeof raw === 'object' ? raw : {};
  const reservas = (Array.isArray(e.reservas) ? e.reservas : [])
    .filter((r) => r && ehDataISO(r.data) && ehHora(r.hora))
    .slice(-1500)
    .map((r) => ({
      id: String(r.id || '').slice(0, 24),
      data: r.data,
      hora: r.hora,
      dur: Math.min(480, Math.max(15, Number(r.dur) || 60)),
      servico: String(r.servico || '').slice(0, 48),
      nome: String(r.nome || '').slice(0, 60),
      tel: String(r.tel || '').replace(/\D/g, '').slice(0, 15),
      obs: String(r.obs || '').slice(0, 300),
      status: ['pendente', 'confirmado', 'cancelado'].includes(r.status) ? r.status : 'pendente',
      criado: typeof r.criado === 'string' ? r.criado : new Date().toISOString(),
      valor: Math.max(0, Math.min(99999, Number(r.valor) || 0)),
      pago: !!r.pago,
      origem: r.origem === 'painel' ? 'painel' : 'site',
      clienteId: String(r.clienteId || '').slice(0, 24),
      profId: String(r.profId || '').slice(0, 24),
    }));

  const estado = {
    v: 3,
    avisos: (Array.isArray(e.avisos) ? e.avisos : []).slice(0, 20).map(normalizaAviso).filter((a) => a.endpoint && a.p256dh && a.auth),
    tarefas: (Array.isArray(e.tarefas) ? e.tarefas : []).slice(0, 500).map(normalizaTarefa).filter((t) => t.titulo),
    config: normalizaConfig(e.config),
    reservas,
    clientes: (Array.isArray(e.clientes) ? e.clientes : []).slice(0, 3000).map(normalizaCliente).filter((c) => c.nome || c.tel),
  };

  // todo atendimento antigo passa a pertencer à primeira profissional da escala
  const idsProf = estado.config.profissionais.map((p) => p.id);
  const primeira = idsProf[0];
  for (const r of estado.reservas) if (!idsProf.includes(r.profId)) r.profId = primeira;

  // liga cada atendimento a uma ficha de cliente (e cria a ficha quando falta)
  for (const r of estado.reservas) {
    if (r.clienteId && estado.clientes.some((c) => c.id === r.clienteId)) continue;
    const c = achaOuCriaCliente(estado, { nome: r.nome, tel: r.tel });
    r.clienteId = c.id;
  }
  return estado;
}

/* ---------- disponibilidade ---------- */

const ocupa = (reservas, iso) =>
  reservas
    .filter((r) => r.data === iso && r.status !== 'cancelado')
    .map((r) => [paraMin(r.hora), paraMin(r.hora) + r.dur]);

export function horariosProf(config, reservas, iso, dur, hoje, agoraMin_, prof) {
  const dow = diaDaSemana(iso);
  const faixas = ((prof && prof.horarios) ? prof.horarios[dow] : config.horarios[dow]) || [];
  if (!faixas.length) return [];
  const minhas = prof ? reservas.filter((r) => r.profId === prof.id) : reservas;
  const cheios = ocupa(minhas, iso);
  const pausas = ((prof && prof.pausas) ? prof.pausas[dow] : (config.pausas || {})[dow]) || [];
  for (const [pi, pf] of pausas) cheios.push([paraMin(pi), paraMin(pf)]);
  const limite = iso === hoje ? agoraMin_ + config.antecedenciaHoras * 60 : -1;
  const livres = [];
  for (const [ini, fim] of faixas) {
    for (let t = paraMin(ini); t + dur <= paraMin(fim); t += config.passo) {
      if (t < limite) continue;
      if (cheios.some(([a, b]) => t < b && t + dur > a)) continue;
      livres.push(paraHora(t));
    }
  }
  return livres;
}

// Sem profId: junta os horários de toda a equipe (a cliente escolhe o horário, o app escolhe quem atende).
export function horariosDoDia(config, reservas, iso, dur, hoje, agoraMin_, profId) {
  if (config.bloqueios.includes(iso)) return [];
  const ativos = profissionaisAtivos(config);
  if (profId) {
    const p = ativos.find((x) => x.id === String(profId));
    return p ? horariosProf(config, reservas, iso, dur, hoje, agoraMin_, p) : [];
  }
  if (ativos.length < 2) return horariosProf(config, reservas, iso, dur, hoje, agoraMin_, ativos[0] || null);
  const todas = new Set();
  for (const p of ativos) for (const h of horariosProf(config, reservas, iso, dur, hoje, agoraMin_, p)) todas.add(h);
  return [...todas].sort();
}

// Quem da equipe está livre naquele horário exato.
export function quemEstaLivre(config, reservas, iso, hora, dur, hoje, agoraMin_) {
  return profissionaisAtivos(config).filter((p) =>
    horariosProf(config, reservas, iso, dur, hoje, agoraMin_, p).includes(hora));
}

export function agendaPublica(estado, dur, opts = {}) {
  const hoje = opts.hoje || hojeISO();
  const agora = typeof opts.agora === 'number' ? opts.agora : minutosAgora();
  const cfg = estado.config;
  const dias = [];
  for (let i = 0; i <= cfg.janelaDias; i++) {
    const iso = somaDias(hoje, i);
    const horas = horariosDoDia(cfg, estado.reservas, iso, dur, hoje, agora, opts.profId);
    if (horas.length) dias.push({ data: iso, dia: DIAS[diaDaSemana(iso)], horas });
  }
  return dias;
}

export function podeAgendar(estado, { data, hora, dur, profId }, opts = {}) {
  const hoje = opts.hoje || hojeISO();
  const agora = typeof opts.agora === 'number' ? opts.agora : minutosAgora();
  if (!ehDataISO(data) || !ehHora(hora)) return 'Data ou horário inválido.';
  if (data < hoje) return 'Essa data já passou.';
  if (data > somaDias(hoje, estado.config.janelaDias)) return 'Essa data ainda está longe demais para agendar.';
  const livres = horariosDoDia(estado.config, estado.reservas, data, dur, hoje, agora, profId);
  if (!livres.includes(hora)) return 'Esse horário acabou de ser ocupado. Escolha outro, por favor.';
  return null;
}

export function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function dataPorExtenso(iso) {
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const [y, m, d] = iso.split('-').map(Number);
  return `${DIAS[diaDaSemana(iso)]}, ${d} de ${meses[m - 1]}`;
}

/* ---------- clientes ---------- */

export const soDigitos = (t) => String(t == null ? '' : t).replace(/\D/g, '').slice(-11);

export function normalizaCliente(c) {
  const tel = soDigitos(c && c.tel);
  return {
    id: String((c && c.id) || '').slice(0, 24) || novoId(),
    nome: String((c && c.nome) || '').replace(/\s+/g, ' ').trim().slice(0, 60),
    tel,
    obs: String((c && c.obs) || '').slice(0, 600),
    nasc: /^\d{2}-\d{2}$/.test((c && c.nasc) || '') ? c.nasc : '',
    criado: typeof (c && c.criado) === 'string' ? c.criado : new Date().toISOString(),
  };
}

export function achaCliente(estado, tel, nome) {
  const t = soDigitos(tel);
  if (t) {
    const porTel = estado.clientes.find((c) => c.tel === t);
    if (porTel) return porTel;
  }
  const n = String(nome || '').trim().toLowerCase();
  if (n) return estado.clientes.find((c) => c.nome.toLowerCase() === n) || null;
  return null;
}

export function achaOuCriaCliente(estado, { nome, tel, obs }) {
  let c = achaCliente(estado, tel, nome);
  if (c) {
    if (!c.nome && nome) c.nome = String(nome).trim().slice(0, 60);
    if (!c.tel && tel) c.tel = soDigitos(tel);
    return c;
  }
  c = normalizaCliente({ nome, tel, obs });
  estado.clientes.push(c);
  return c;
}

/* ---------- números do negócio ---------- */

export function resumoFinanceiro(reservas, hoje) {
  const validas = reservas.filter((r) => r.status !== 'cancelado');
  const mes = hoje.slice(0, 7);
  const soma = (lista) => lista.reduce((t, r) => t + (Number(r.valor) || 0), 0);
  const doMes = validas.filter((r) => r.data.slice(0, 7) === mes);
  const feitos = doMes.filter((r) => r.data <= hoje);
  return {
    hoje: soma(validas.filter((r) => r.data === hoje)),
    mes: soma(doMes),
    recebido: soma(doMes.filter((r) => r.pago)),
    pendente: soma(feitos.filter((r) => !r.pago)),
    atendimentosMes: doMes.length,
    ticket: doMes.length ? Math.round(soma(doMes) / doMes.length) : 0,
  };
}
