import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock3, X, ShieldAlert } from 'lucide-react';
import { punchConfirmationCopy } from './timePunchConfirmation.js';
import './TimePunchConfirmation.css';

const time = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const date = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: 'long',
});

export default function TimePunchConfirmation({ confirmation, recordedAt, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const hasRecordedAt = Boolean(recordedAt);
  useEffect(() => {
    if (paused || !hasRecordedAt) return undefined;
    const timer = window.setTimeout(onDismiss, 7200);
    return () => window.clearTimeout(timer);
  }, [onDismiss, paused, hasRecordedAt]);

  const content = punchConfirmationCopy(confirmation);
  const contingency = confirmation.contingency;
  return createPortal(
    <div className="point-celebration-layer">
      <div className={'point-celebration' + (contingency ? ' point-celebration--contingency' : '')}
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}>
        <button className="point-celebration-close" type="button" aria-label="Fechar confirmação da batida" onClick={onDismiss}><X size={21} /></button>
        <div className="point-celebration-status" role="status" aria-live="polite" aria-atomic="true">
          <span className="point-celebration-eyebrow"><Clock3 size={17} aria-hidden="true" /> Comunica · Ponto e jornada</span>
          <div className="point-celebration-icon" aria-hidden="true">
            <span className="point-celebration-ring" />
            <span className="point-celebration-symbol"><Check size={46} strokeWidth={3.3} /></span>
            {Array.from({ length: 8 }, (_, index) => <span key={index} className="point-celebration-spark" style={{ '--spark-angle': index * 45 + 'deg', '--spark-delay': index * 22 + 'ms' }} />)}
          </div>
          <h2>{content.title}</h2>
          <p className="point-celebration-message">{content.message}</p>
          <div className="point-celebration-stamp">
            {recordedAt ? <><strong>{time.format(recordedAt)}</strong><span>{date.format(recordedAt)} · Brasília</span></> : <><strong className="point-celebration-sync">Registro confirmado</strong><span>Horário sincronizando com o espelho</span></>}
          </div>
          {contingency && <p className="point-celebration-note"><ShieldAlert size={18} aria-hidden="true" /> Contingência registrada · sem verificação de aparelho ou localização.</p>}
          <p className="point-celebration-mode">Modo piloto · Registro de teste</p>
        </div>
        <button className="point-celebration-okay" type="button" onClick={onDismiss}>Tudo certo!</button>
      </div>
    </div>,
    document.body,
  );
}
