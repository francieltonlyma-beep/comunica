import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const navigation = readFileSync(new URL('../src/managementNavigation.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

test('caixa de entrada é um módulo próprio da navegação e das permissões', () => {
  assert.match(app, /\{ id: 'inbox', label: 'Caixa de entrada' \}/);
  assert.match(navigation, /id:'inbox',label:'Caixa de entrada',description:'Conversas, demandas e prazos'/);
  assert.match(navigation, /badge:unreadCount \|\| null/);
  assert.match(app, /unreadCount: unreadThreadCount/);
  assert.match(app, /activeTab === 'inbox' && \(isFirebaseAvailable[\s\S]*?: inboxSurface\)/);
});

test('atalhos abrem a aba sem depender de uma janela sobreposta', () => {
  assert.match(app, /title="Abrir Caixa de entrada" aria-label="Abrir Caixa de entrada"/);
  assert.match(app, /onClick=\{\(\) => setActiveTab\('inbox'\)\}/);
  assert.doesNotMatch(app, /setShowMessagesModal\(true\)/);
});

test('layout adapta lista e leitura sem perder o contexto da conversa', () => {
  assert.match(app, /const inboxSurface = \(/);
  assert.match(app, /Alterne sem sair da leitura atual/);
  assert.match(app, /hidden w-\[320px\][^\n]+lg:flex/);
  assert.match(app, /Voltar às conversas/);
  assert.match(app, /h-\[calc\(100dvh-7rem\)\]/);
});

test('lista lateral e balões usam separação clara e cores suaves', () => {
  assert.match(app, /min-h-0 flex-1 space-y-2 overflow-y-auto p-3/);
  assert.match(app, /border-slate-200 bg-white hover:border-blue-200 hover:bg-slate-50/);
  assert.match(app, /rounded-br-md border-blue-200\/90 bg-gradient-to-br from-blue-50 via-white to-cyan-50\/80 text-slate-900/);
  assert.match(app, /rounded-bl-md border-slate-200\/90 bg-white\/95 text-slate-900/);
  assert.doesNotMatch(app, /from-blue-600 to-blue-700 border-blue-500 text-white rounded-br-md/);
  assert.match(app, /InboxParticipantStack/);
  assert.match(app, /Ver participantes da conversa/);
  assert.match(app, /messageAuthor\?\.role/);
  assert.match(app, /activeTab === 'inbox' && activeThreadId \? 'bottom-\[calc/);
  assert.match(app, /rows="1"/);
});

test('triagem permite fixar, silenciar, arquivar e localizar demandas próprias', () => {
  for (const field of ['pinnedBy', 'mutedBy']) assert.match(app, new RegExp(field));
  assert.match(app, /Minhas demandas/);
  assert.match(app, /Prioridade inteligente/);
  assert.match(app, /Prazo mais próximo/);
  assert.match(app, /handleArchiveThread\(thread\.id\)/);
  assert.match(app, /Conversa fixada no topo/);
  assert.match(app, /Conversa silenciada/);
});

test('painel da conversa reúne resumo, arquivos, histórico e gestão em massa', () => {
  assert.match(app, /const renderThreadInfoPanel = \(\) =>/);
  assert.match(app, /Detalhes da conversa/);
  assert.match(app, /Arquivos \(\$\{attachments\.length\}\)/);
  assert.match(app, /Nenhuma alteração registrada/);
  assert.match(app, /handleServicePriority/);
  assert.match(rules, /'servicePriority'/);
  assert.match(rules, /'servicePriorityLabel'/);
  assert.match(app, /Selecionar visíveis/);
  assert.match(app, /handleBulkThreadAction/);
  assert.match(app, /Marcar como não lida/);
});

test('indicadores compartilham a contagem de conversas não arquivadas com mensagens pendentes', () => {
  assert.match(app, /detailedUnreadThreadCount = \[\.\.\.new Set\(unreadMessages\.map\(message => message\.threadId\)\)\]\s*\.filter\(threadId => !isThreadArchived\(threadId\)\)\.length/);
  assert.match(app, /\? detailedUnreadThreadCount : startupInboxResult\.value\.unread/);
  assert.match(app, /id: 'unread', label: 'Não lidas', value: unreadThreadCount/);
  assert.match(app, /\{unreadThreadCount > 9 \? '9\+' : unreadThreadCount\}/);
});

test('a leitura acompanha as mensagens recebidas enquanto a conversa está aberta', () => {
  assert.match(app, /const readingThreadId = \(activeTab === 'inbox' \|\| showMessagesModal\) && !isComposingMsg/);
  assert.match(app, /confirmOpenThreadReads\(\);\s*\}\s*\}, \[readerId, readCompanyId, dbUser, readingThreadId, openThreadUnreadIds\]/);
  assert.match(app, /message\.isLegacy \? \{ read: true \} : \{ readBy: arrayUnion\(readerId\) \}/);
});
