// Arquivo de agenda para a cliente salvar o horário no celular, com lembrete 1 dia antes.
const so = (v, n) => String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').slice(0, n);

export default async function handler(req, res) {
  const q = req.query || {};
  const data = so(q.d, 10), hora = so(q.h, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{2}:\d{2}$/.test(hora)) return res.status(400).send('data inválida');
  const dur = Math.min(480, Math.max(15, Number(q.dur) || 90));
  const servico = so(q.s, 60) || 'Atendimento';
  const local = so(q.l, 120) || 'Studio Raiane Dias — QN 204, Sala 104, Samambaia, DF';

  // o estúdio é em Brasília (UTC-3): converte para UTC somando 3 horas
  const [A, M, D] = data.split('-').map(Number);
  const [hh, mm] = hora.split(':').map(Number);
  const ini = new Date(Date.UTC(A, M - 1, D, hh + 3, mm));
  const fim = new Date(ini.getTime() + dur * 60000);
  const z = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Studio Raiane Dias//Agenda//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:' + data + hora.replace(':', '') + '@site-raiane-dias',
    'DTSTAMP:' + z(new Date()),
    'DTSTART:' + z(ini), 'DTEND:' + z(fim),
    'SUMMARY:' + servico + ' — Studio Raiane Dias',
    'LOCATION:' + local,
    'DESCRIPTION:Seu horário no Studio Raiane Dias. Para remarcar\\, abra o app em Meus horários.',
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Amanhã é o seu horário no Studio Raiane Dias', 'END:VALARM',
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Seu horário é daqui a pouco', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="horario-raiane-dias.ics"');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(ics);
}
