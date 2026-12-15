const clean = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const guides = [
  [/atestado|declaracao medica/, 'medical', 'Confira o colaborador e o tipo de registro. Para atestado, informe o primeiro e o último dia do afastamento. Para declaração, informe data e horários.'],
  [/banco de horas|horas? extras?|saldo de horas|espelho|quantas horas/, 'history', 'Em Meu ponto → Espelho, escolha a competência e confira o saldo e o tratamento das horas. Os valores dependem da apuração e da regra vigente.'],
  [/ponto manual|batida manual|ajust.*ponto|esqueci.*ponto/, 'manual', 'Em Manual, confira o tipo de batida, a data e a hora reais. Informe a justificativa e envie para aprovação.'],
  [/\bponto\b|batida/, 'time-pilot', 'Em Meu ponto → Hoje, toque em Bater ponto. Confira os dados antes de confirmar.'],
  [/escala|calendario|minha folga/, 'scale', 'Selecione a data em Escalas e calendário para conferir sua programação publicada.'],
  [/compras?|requisicao de material/, 'integra', 'Em Compras, use Nova solicitação se estiver disponível. Informe categoria, item, quantidade, unidade, setor, destino, data necessária e justificativa.'],
  [/\bpdi\b|meu desenvolvimento|minhas metas/, 'my-development', 'Consulte suas metas e feedbacks em Meu desenvolvimento.'],
  [/chamado|solicitar servico/, 'new-service', 'Selecione o serviço desejado e preencha os campos solicitados pela equipe responsável.'],
  [/mensage|conversa/, 'inbox', 'Abra a Caixa de entrada e escolha a conversa.'],
  [/enquete/, 'polls', 'Selecione a enquete disponível para sua equipe e confira as opções antes de responder.'],
  [/curriculo|candidat|vaga/, 'careers', 'No Banco de Talentos, selecione a vaga para consultar as candidaturas.'],
  [/comunicado|aviso/, 'announcements', 'Consulte os comunicados em Avisos e políticas.'],
];

export function guideReply(input, items, tab, fields = []) {
  const q = clean(input);
  if (!q) return null;
  const current = items.find(item => item.id === tab);
  const context = /nesta tela|nessa tela|aqui|esta tela|essa tela|quais campos|como preencher/.test(q);
  const field = fields.filter(f => clean(f.name).length >= 3 && (' '+q+' ').includes(' '+clean(f.name)+' ')).sort((a,b)=>b.name.length-a.name.length)[0];
  if (field && /campo|preench|digitar|informar|selecionar/.test(q))
    return {text: field.hint, field: field.name, tab};
  const match = guides.find(([pattern]) => pattern.test(q));
  const navigation = /^(onde|como|abrir|abra|acessar|ir para|me leve|mostrar|ver|quero|preciso|qual a minha|qual e minha|qual minha|qual e a minha|quando e minha|quantas horas|esqueci|tenho quantas|qual meu saldo|em que|me mostre)\b/.test(q);
  if (match && !/^(quem|quando foi|quais|quantos|tem |ha )/.test(q) && (navigation || q.split(' ').length <= 3 || /meu saldo|tenho de horas/.test(q))) {
    const [,id,tip] = match;
    if (!items.some(item => item.id === id)) return {text: id === 'medical'
      ? 'Seu perfil não tem acesso ao registro médico. Consulte o RH sobre o canal para entregar o documento.'
      : 'Esse atalho não está disponível para seu perfil ou empresa. Consulte o responsável pelo acesso.'};
    return {text:tip, id};
  }
  if (context) {
    const tip = guides.find(([,id]) => id === tab)?.[2] || current?.description || current?.detail;
    return {text:[current?.label, tip, fields.length ? 'Campos visíveis (★ obrigatório)' : 'Pergunte pelo nome da ferramenta que deseja abrir.'].filter(Boolean).join('\n'), fields:fields.slice(0,8).map(f=>f.name), tab};
  }
  const target = items.find(item => clean(item.label) === q || (navigation && (' '+q+' ').includes(' '+clean(item.label)+' ')));
  return target ? {id:target.id,text:target.description || target.detail || target.label} : null;
}

export function visibleFields() {
  const names = new Set();
  const result = [];
  for (const el of document.querySelectorAll('#main-content input, #main-content select, #main-content textarea')) {
    if (el.disabled || el.readOnly || ['hidden','password','file','submit','button'].includes(el.type) || !el.getClientRects().length) continue;
    const label = el.labels?.[0];
    const name = (el.getAttribute('aria-label') || (label?.firstChild !== el ? label?.firstChild?.textContent?.trim() : '') || el.placeholder || '').trim().replace(/\s*\*$/, '');
    if (!name || names.has(name) || name.length > 60 || label?.firstChild === el && !el.placeholder && !el.getAttribute('aria-label')) continue;
    names.add(name);
    const kind = el.tagName === 'SELECT' ? 'Selecione uma opção' : ({date:'Escolha a data',time:'Informe o horário',number:'Digite um número',email:'Informe um e-mail',checkbox:'Marque ou desmarque a opção',radio:'Selecione a opção'})[el.type] || 'Preencha o campo';
    result.push({el,name,required:el.required,hint:kind+' em “'+name+'”.'+(el.required?' Campo obrigatório.':'')});
  }
  return result;
}

export function spotlight(el) {
  el.scrollIntoView({behavior:'smooth',block:'center'});
  el.focus({preventScroll:true});
  el.animate?.([{outline:'4px solid #0284c7',outlineOffset:'4px'},{outline:'4px solid transparent',outlineOffset:'4px'}],{duration:2400});
}
