export const reportBrand = {
  name: 'Comunica',
  description: 'Gestão de equipes e comunicação interna',
  site: 'https://comunica-info.web.app',
  icon: '/pwa/icon-192.png',
};

export function brandedCsvRows([headers, ...rows]) {
  return [[...headers, `Gerado por ${reportBrand.name}`], ...rows.map(row => [...row, reportBrand.site])];
}

export const reportSignature = `Gerado por ${reportBrand.name} — ${reportBrand.site}`;
export const reportSignatureHtml = `Gerado por <strong>${reportBrand.name}</strong> · <a href="${reportBrand.site}">${reportBrand.site}</a>`;
