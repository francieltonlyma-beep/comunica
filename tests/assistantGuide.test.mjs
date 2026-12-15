import test from 'node:test';
import assert from 'node:assert/strict';
import { guideReply } from '../src/assistantGuide.js';

const examples = [
  ['Onde bato meu ponto?', 'time-pilot'],
  ['Como envio um atestado?', 'medical'],
  ['Qual é minha escala?', 'scale'],
  ['Quantas horas extras tenho?', 'history'],
  ['Como solicito uma compra?', 'integra'],
  ['Onde vejo meu PDI?', 'my-development'],
  ['Esqueci de bater o ponto', 'manual'],
  ['Abrir Nova ferramenta', 'future']
];
const items = examples.map(([,id]) => ({id,label:id === 'future' ? 'Nova ferramenta' : id}));
for (const [question,id] of examples) test(question, () => {
  assert.equal(guideReply(question,items,'dashboard')?.id,id);
  assert.equal(guideReply(question,[],'dashboard')?.id,undefined);
});
test('Mantém consultas e orienta sobre campos visíveis', () => {
  assert.equal(guideReply('Quem está de férias?',items,'scale'),null);
  assert.equal(guideReply('Quais avisos recentes?',items,'scale'),null);
  const fields = [{name:'Quantidade',hint:'Digite um número'}];
  assert.equal(guideReply('Como preencher quantidade?',items,'integra',fields).field,'Quantidade');
  assert.equal(guideReply('Quais campos há nesta tela?',items,'integra',fields).fields[0],'Quantidade');
});
