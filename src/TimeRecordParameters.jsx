import { useState } from 'react';

export default function TimeRecordParameters({ policy, busy, onSave }) {
  const [days, setDays] = useState(policy.adjustmentDays);
  const [minimum, setMinimum] = useState(policy.reasonLength);
  const [deviceVerification, setDevice] = useState(policy.deviceVerification !== false);
  const [followUp, setFollowUp] = useState(policy.reminderFollowUp || 0);
  const [tolerance, setTolerance] = useState(policy.attendanceTolerance || 0);
  const changed = Number(followUp) !== (policy.reminderFollowUp || 0) || Number(tolerance) !== (policy.attendanceTolerance || 0) || deviceVerification !== (policy.deviceVerification !== false) || Number(days) !== policy.adjustmentDays || Number(minimum) !== policy.reasonLength;
  const input = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2';
  return <form className="space-y-4 rounded-2xl border bg-white p-5" onSubmit={event => {
    event.preventDefault();
    if (changed) onSave({ adjustmentDays: Number(days), reasonLength: Number(minimum), deviceVerification, reminderFollowUp: Number(followUp), attendanceTolerance: Number(tolerance) });
  }}>
    <h2 className="font-bold">Parâmetros dos registros</h2>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Prazo para solicitar ajuste (dias)
        <input type="number" required min="0" max="365" className={input} value={days} onChange={event => setDays(event.target.value)} />
        <small>Conte a partir do horário da batida faltante. Use 0 para deixar sem prazo.</small>
      </label>
      <label>Tamanho mínimo da justificativa (caracteres)
        <input type="number" required min="4" max="500" className={input} value={minimum} onChange={event => setMinimum(event.target.value)} />
      </label>
      <label>Repetir lembrete se a batida não for registrada
        <select className={input} value={followUp} onChange={event => setFollowUp(event.target.value)}><option value="0">Não repetir</option><option value="5">Após 5 minutos</option><option value="10">Após 10 minutos</option></select>
        <small>O reenvio não registra o ponto automaticamente.</small>
      </label>
      <label>Tolerância de atraso no painel (minutos)
        <input className={input} type="number" min="0" max="30" required value={tolerance} onChange={event=>setTolerance(event.target.value)} />
        <small>Apenas alerta operacional; não altera a batida, o espelho ou o saldo.</small>
      </label>
    </div>
    <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={deviceVerification} onChange={event => setDevice(event.target.checked)} />
      <span>Usar verificação pelo aparelho na batida padrão<small className="block">O aparelho solicita digital, rosto ou código de desbloqueio, conforme sua configuração. O Comunica não recebe fotos nem modelos biométricos. O registro por contingência permanece disponível e sinalizado ao RH.</small></span>
    </label>
    <button disabled={busy || !changed} className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50">Salvar parâmetros</button>
  </form>;
}
