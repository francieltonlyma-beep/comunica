const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const project = process.env.GCLOUD_PROJECT;
if (project !== 'comunica-salvador' && !(project?.startsWith('demo-') && process.env.FIRESTORE_EMULATOR_HOST)) {
  throw new Error('Informe o projeto Firebase autorizado para esta publicação.');
}

const db = getFirestore(initializeApp({ projectId: project }));
const id = 'ponto-jornada-conferencia-fechamento';
const reference = db.doc(`artifacts/comunica-salvador/public/data/platformUpdates/${id}`);

db.runTransaction(async transaction => {
  if ((await transaction.get(reference)).exists) return false;
  transaction.create(reference, {
    id,
    title: 'Ponto e Jornada agora tem conferência e fechamento mensal',
    summary: 'Compare as batidas com a escala, peça ajustes pelo celular e confira o saldo de horas do mês.',
    content: [
      'Em Ponto e Jornada, abra a Conferência mensal para ver os horários previstos e registrados lado a lado. A tela destaca batidas que faltam, atrasos, saídas antecipadas e intervalos incompletos.',
      'Ao identificar uma batida faltante, selecione o dia e informe o horário em que ela realmente aconteceu. O RH pode avaliar na fila de ajustes e registrar o motivo da decisão.',
      'Faltas, afastamentos e declarações parciais entram na conferência da jornada. O RH também pode fechar ou reabrir o mês, consultar o saldo operacional e exportar o CSV para conferência da folha.',
      'Disponível para as empresas que participam do piloto de Ponto e Jornada.',
    ].join('\n\n'),
    targetTab: 'time-pilot',
    targetCompanies: [],
    authorId: 'platform-support-francielton',
    authorName: 'Comunica',
    createdAt: Date.now(),
    published: true,
  });
  return true;
}).then(created => {
  console.log(created ? 'Novidade de Ponto e Jornada publicada.' : 'Novidade de Ponto e Jornada já registrada.');
}).catch(error => {
  console.error('Falha ao publicar a novidade de Ponto e Jornada:', error);
  process.exitCode = 1;
}).finally(() => db.terminate());
