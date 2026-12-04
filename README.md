# Site da Raiane Dias · Nail Designer

Site (link da bio) feito para celular, com um **painel em `/admin`** para mudar valores, fotos, WhatsApp e Instagram sem mexer em código.

## Como funciona
- O site (`/`) abre com os valores e fotos padrão do `config.js` e, em seguida, busca o que foi salvo no painel (`/api/content`).
- O painel (`/admin`) pede senha, mostra uma prévia do site no formato de celular e salva em **Vercel Blob** (armazenamento do próprio Vercel).
- Quando você clica em **Salvar e publicar**, o site já passa a mostrar as mudanças. Não precisa publicar de novo.

## Publicar (uma vez só)
1. Suba esta pasta para um repositório no GitHub.
2. No Vercel: **Add New → Project → Import** do repositório. Framework: **Other**. Sem build command.
3. No projeto do Vercel, abra **Storage**, crie um **Blob** e conecte ao projeto. Isso cria sozinho a variável `BLOB_READ_WRITE_TOKEN`.
4. Em **Settings → Environment Variables**, crie `ADMIN_PASSWORD` com a senha que você quiser para o painel.
5. Faça um **Redeploy** (para o Vercel enxergar as novas variáveis).
6. Abra `https://SEU-SITE.vercel.app/admin`, entre com a senha e pronto.
7. O endereço público é `https://site-raiane-dias.vercel.app` (já aplicado em `index.html`).

## Observações
- Guarde a senha do painel. Se esquecer, é só trocar `ADMIN_PASSWORD` no Vercel e fazer redeploy.
- Fotos antigas trocadas pelo painel continuam guardadas no Blob (ocupam pouco espaço).
- Sem o Blob conectado, o site continua funcionando normalmente com os valores e fotos do `config.js`.

## Estrutura
- `index.html` — o site · `config.js` — valores e fotos padrão
- `admin/index.html` — painel
- `api/` — `content` (lê), `login`, `save`, `upload` (exigem senha)
- `lib/` — autenticação e validação

## Agenda online (novo)

- **Site:** a seção "Escolha seu horário" lê `/api/slots` e mostra só os horários livres
  de terça a sábado. Ao reservar, chama `/api/book`, grava o pedido e abre o WhatsApp
  com a mensagem pronta para a Raiane confirmar.
- **Painel:** aba **Agenda** (`/admin`) lista os pedidos, confirma, cancela, muda os
  horários de atendimento de cada dia, a duração de cada serviço e fecha dias (feriados).
- **Onde ficam os dados:** `agenda/estado.json` no Vercel Blob, gravado com endereço
  aleatório e com as versões antigas apagadas a cada escrita.
- **Regras padrão:** terça a quinta 09–18h, sexta 09–19h, sábado 08–17h, grade de 30 em
  30 minutos, 3h de antecedência mínima e agenda aberta por 35 dias.

## Equipe e escala

Em **Agenda → Equipe** você adiciona quem atende no estúdio. Cada profissional tem
a sua própria agenda: duas podem atender no mesmo horário sem conflito, e a visão
de semana ganha um filtro por pessoa.

- **Escala própria**: por padrão todas seguem o horário do estúdio (Ajustes). Marcando
  "tem escala própria", aquela profissional passa a ter os seus dias, horários e pausas.
- **Tabela de turno**: mostra quem trabalha em cada dia da semana.
- **No app da cliente**: quando há mais de uma profissional ativa, aparece "Com quem?"
  com a opção *Tanto faz*. Nesse caso o horário fica com quem estiver livre e com menos
  atendimentos marcados na frente.

## Meus horários (a cliente remarca sozinha)

No app, em **Agendar → "Já tenho horário marcado"** (ou no endereço `#meus`), a cliente
escreve o nome e o WhatsApp que usou para marcar e vê os próprios horários.

- Só aparece algo quando **telefone e primeiro nome** batem com a ficha.
- **Desmarcar** cancela na hora e abre o WhatsApp com o aviso pronto.
- **Remarcar** desmarca e leva direto para a agenda, liberando o horário para outra cliente.
- No painel, esses atendimentos aparecem como cancelados com a observação
  "cancelado pela cliente".

## Avisos no celular da Raiane

O app avisa a Raiane por notificação (Web Push), sem depender de a cliente mandar
mensagem no WhatsApp:

- **a cada horário novo** marcado pelo app, com nome, dia, hora e serviço;
- **todo dia por volta das 18h**, o resumo dos atendimentos do dia seguinte, e o toque
  na notificação abre direto a lista de lembretes prontos para disparar no WhatsApp.

Para ligar, uma vez só:

1. Na Vercel, em Settings › Environment Variables, cadastre `VAPID_PUBLICA`,
   `VAPID_PRIVADA` e `VAPID_CONTATO` (as chaves foram geradas junto com este projeto).
   Opcionalmente `CRON_SECRET`, que a Vercel usa para proteger o cron.
2. Faça um novo deploy para as variáveis valerem.
3. No celular da Raiane: abra `/admin`, adicione à Tela de Início (no iPhone isso é
   obrigatório para notificações) e, em Agenda → Ajustes → Avisos no celular, toque em
   "Ligar avisos neste celular". Chega um aviso de teste na hora.

Dá para ligar em mais de um aparelho; cada um recebe. Se um aparelho for trocado ou o
navegador apagar a inscrição, o servidor descarta sozinho na primeira tentativa falha.

## Lembrete da cliente

Na tela de confirmação e em "Meus horários", a cliente tem o botão **Salvar na agenda do
meu celular**: baixa um arquivo `.ics` com o horário, lembrete de um dia antes e outro de
duas horas antes, direto no calendário dela (`/api/ics`).

## Férias e dias fechados

Em **Agenda → Férias**: escolha de/até, um motivo opcional e "Fechar esses dias".

- Os dias somem na hora da agenda do app — nenhuma cliente consegue marcar neles.
- Quem já tinha horário marcado aparece numa lista, cada uma com a conversa do
  WhatsApp pronta ("preciso remarcar o seu horário de… me diz qual dia fica melhor").
  Um toque por cliente; quem já foi avisada fica esmaecida.
- No fim, dá para cancelar todos esses horários de uma vez (eles saem da agenda com a
  observação do motivo) ou deixar marcados para remarcar com calma.
- Os períodos fechados ficam listados e podem ser reabertos a qualquer momento.
- A mesma lista aparece quando a Raiane muda os dias de atendimento em Ajustes e
  algum horário já marcado cai num dia que passou a ser fechado.
