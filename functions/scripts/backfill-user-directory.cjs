// Execute uma vez antes de restringir a leitura dos perfis completos.
const {initializeApp} = require('firebase-admin/app');
const {getFirestore} = require('firebase-admin/firestore');
const {publicDirectoryProfile} = require('../lib/userDirectory');

if (process.env.GCLOUD_PROJECT !== 'comunica-salvador' &&
    !String(process.env.GCLOUD_PROJECT || '').startsWith('demo-')) {
  throw new Error('Projeto Firebase explícito obrigatório.');
}
initializeApp({projectId:process.env.GCLOUD_PROJECT});
const db = getFirestore();

(async () => {
  const companies = await db.collection('artifacts/comunica-salvador/public/data/companies').listDocuments();
  let created = 0, alreadyPresent = 0, removed = 0;
  for (const company of companies) {
    const users = await company.collection('users').get();
    const directoryCollection = company.collection('userDirectory');
    const existingDirectory = await directoryCollection.get();
    const userIds = new Set(users.docs.map(user => user.id));
    for (const entry of existingDirectory.docs) {
      if (userIds.has(entry.id)) continue;
      // Recheck membership transactionally: an admission may have happened since the list was read.
      const didRemove = await db.runTransaction(async transaction => {
        const [profile, current] = await transaction.getAll(company.collection('users').doc(entry.id), entry.ref);
        if (profile.exists || !current.exists) return false;
        transaction.delete(entry.ref);
        return true;
      });
      if (didRemove) removed++;
    }
    // Confirm the profile still exists when writing; never recreate a just-deleted employee.
    for (let start = 0; start < users.docs.length; start += 20) {
      const results = await Promise.all(users.docs.slice(start, start + 20).map(user =>
        db.runTransaction(async transaction => {
          const directory = directoryCollection.doc(user.id);
          const [profile, previous] = await transaction.getAll(user.ref, directory);
          if (!profile.exists) return 'skipped';
          const data = profile.data();
          if (user.id === 'platform-support-francielton' || data.isDeveloper === true) return 'skipped';
          if (data.terminationDate || data.isEmployee === false) {
            if (previous.exists && previous.data().isEmployee !== false) transaction.update(directory, {isEmployee:false});
            return 'skipped';
          }
          if (previous.exists) return 'present';
          transaction.create(directory, publicDirectoryProfile({id:user.id,...data}));
          return 'created';
        })));
      created += results.filter(result => result === 'created').length;
      alreadyPresent += results.filter(result => result === 'present').length;
    }
  }
  console.log(`Diretório: ${created} criados, ${alreadyPresent} já existentes, ${removed} órfãos removidos, ${companies.length} empresas.`);
})().catch(error => {console.error('Falha na preparação do diretório:', error); process.exitCode = 1;})
  .finally(() => db.terminate());
