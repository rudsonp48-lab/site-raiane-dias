// Público: a cliente consulta os próprios horários e pode cancelar para remarcar.
import { lerEstado, gravarEstado } from '../lib/store.js';
import { normalizaEstado, estadoVazio } from '../lib/agenda.js';
import { meusHorarios, cancelaPelaCliente } from '../lib/cliente.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
  const b = (req.body && typeof req.body === 'object') ? req.body : {};
  try {
    const { bruto, antigas } = await lerEstado();
    const estado = bruto ? normalizaEstado(bruto) : estadoVazio();
    const r = b.cancelar
      ? cancelaPelaCliente(estado, { id: b.cancelar, tel: b.tel, nome: b.nome, motivo: b.motivo })
      : { ...meusHorarios(estado, { tel: b.tel, nome: b.nome }), mudou: false };
    if (r.mudou) await gravarEstado(estado, antigas);
    return res.status(r.http).json(r.json);
  } catch (e) {
    return res.status(500).json({ error: 'Não consegui consultar agora. Chame no WhatsApp.' });
  }
}
