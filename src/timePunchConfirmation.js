const copy = {
  entry: { title: 'Entrada registrada!', message: 'Que seja uma ótima jornada!' },
  breakStart: { title: 'Intervalo registrado!', message: 'Aproveite sua pausa.' },
  breakEnd: { title: 'Retorno registrado!', message: 'Boa continuação de jornada!' },
  exit: { title: 'Saída registrada!', message: 'Tudo certo. Até a próxima!' },
};

export function confirmedPunchResult(result) {
  return result && typeof result.recordId === 'string' && result.recordId.length > 0 &&
    Object.hasOwn(copy, result.punchType)
    ? { recordId: result.recordId, punchType: result.punchType, contingency: result.contingency === true }
    : null;
}

export function punchConfirmationCopy(confirmation) {
  return copy[confirmation.punchType];
}

export function punchConfirmationTime(confirmation, rows, serverConfirmed) {
  if (!serverConfirmed) return null;
  const row = rows?.find(item => item.id === confirmation.recordId && item.kind === 'punch');
  const date = row?.occurredAt?.toDate?.();
  return date instanceof Date && Number.isFinite(date.getTime()) ? date : null;
}
