import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { readPdfTextRows } from './payrollPdfRows.js';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function readPayrollPdf(file) {
  const task = getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
    enableXfa: false,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 150) throw new Error('page-limit');
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const { items } = await page.getTextContent();
      pages.push({ title: `Página ${number}`, hasText: items.some(item => item.str?.trim()), rows: readPdfTextRows(items) });
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
