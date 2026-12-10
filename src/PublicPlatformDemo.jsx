import { useEffect, useState } from 'react';
import { initializeApp } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Bell, CalendarDays, Clock, ShoppingCart, Users } from 'lucide-react';

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}, 'platform-demo-visitor');
const visit = httpsCallable(getFunctions(app), 'platformDemo', { timeout: 15000 });
const button = 'rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-700';
const secondary = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100';
const panel = 'rounded-xl border border-slate-200 bg-white p-4 sm:p-5';

const sections = [
  { id: 'avisos', label: 'Avisos', icon: Bell },
  { id: 'escalas', label: 'Escalas', icon: CalendarDays },
  { id: 'ponto', label: 'Ponto', icon: Clock },
  { id: 'talentos', label: 'Banco de Talentos', icon: Users },
  { id: 'compras', label: 'Compras', icon: ShoppingCart },
];
const employees = [
  { name: 'Ana Martins', team: 'Operação', shifts: ['08h–17h', '08h–17h', 'Folga', '08h–17h', '08h–17h'] },
  { name: 'Rafael Lima', team: 'Operação', shifts: ['Folga', '10h–19h', '10h–19h', '10h–19h', '10h–19h'] },
  { name: 'Marina Costa', team: 'Atendimento', shifts: ['09h–18h', '09h–18h', '09h–18h', 'Folga', '09h–18h'] },
];
const weekdays = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'];
const dateTime = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

function DemoWorkspace() {
  const [section, setSection] = useState('avisos');
  const [confirmed, setConfirmed] = useState(false);
  const [team, setTeam] = useState('Todos');
  const [punches, setPunches] = useState([]);
  const [interview, setInterview] = useState(false);
  const [quoted, setQuoted] = useState(false);

  return (
    <>
      <div className="mt-7">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Laboratório do Comunica</h1>
        <p className="mt-2 text-slate-600">Explore Gestão e Integra com dados fictícios. As ações desta sessão são simulações.</p>
      </div>
      <nav aria-label="Módulos da demonstração" className="my-6 flex flex-wrap gap-2">
        {sections.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={id === section} onClick={() => setSection(id)}
            className={id === section ? button + ' inline-flex items-center gap-2' : secondary + ' inline-flex items-center gap-2'}>
            <Icon className="h-4 w-4" aria-hidden="true" />{label}
          </button>
        ))}
      </nav>
      {section === 'avisos' && (
        <section className={panel}>
          <h2 className="text-xl font-bold">Comunicados por setor</h2>
          <article className="mt-4 rounded-xl bg-blue-50 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-blue-900">Operação</p>
            <h3 className="mt-1 font-bold">Conferência de equipamentos na troca de turno</h3>
            <p className="mt-2 text-sm text-slate-700">Antes de encerrar o turno, confira o checklist e comunique qualquer pendência à próxima equipe.</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" className={button} disabled={confirmed} onClick={() => setConfirmed(true)}>{confirmed ? 'Leitura confirmada' : 'Confirmar leitura'}</button>
              <p role="status" className="text-sm text-slate-700">{confirmed ? '9' : '8'} de 12 leituras confirmadas</p>
            </div>
          </article>
        </section>
      )}
      {section === 'escalas' && (
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Escala semanal</h2>
            <label className="flex items-center gap-2 text-sm font-semibold">Setor
              <select value={team} onChange={event => setTeam(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-2">
                <option>Todos</option><option>Operação</option><option>Atendimento</option>
              </select>
            </label>
          </div>
          <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Turnos e folgas da equipe">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-slate-100"><tr><th scope="col" className="p-3">Colaborador</th>{weekdays.map(day => <th scope="col" key={day} className="p-3">{day}</th>)}</tr></thead>
              <tbody>{employees.filter(employee => team === 'Todos' || employee.team === team).map(employee => (
                <tr key={employee.name} className="border-b border-slate-200">
                  <th scope="row" className="p-3 font-semibold">{employee.name}</th>
                  {employee.shifts.map((shift, index) => <td key={weekdays[index]} className="p-3">{shift}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
      {section === 'ponto' && (
        <section className={panel}>
          <h2 className="text-xl font-bold">Batida de ponto</h2>
          <p className="mt-2 text-sm text-slate-700">Ana Martins · Turno das 08h às 17h</p>
          <button type="button" className={button + ' mt-4'} disabled={punches.length === 2}
            onClick={() => setPunches(current => current.length < 2 ? [...current, Date.now()] : current)}>
            {['Simular entrada', 'Simular saída', 'Jornada encerrada'][punches.length]}
          </button>
          <ul aria-live="polite" className="mt-3 space-y-1 text-sm text-slate-700">
            {punches.map((time, index) => <li key={index}>{index === 0 ? 'Entrada' : 'Saída'} registrada às {dateTime.format(time)}</li>)}
          </ul>
        </section>
      )}
      {section === 'talentos' && (
        <section className={panel}>
          <h2 className="text-xl font-bold">Vaga de Assistente de Operações</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {['Inscrição', 'Triagem', 'Entrevista'].map(stage => (
              <div className="rounded-xl bg-slate-100 p-4" key={stage}>
                <h3 className="font-bold">{stage}</h3>
                <p className="mt-2 text-sm text-slate-700">{stage === 'Inscrição' ? 'Carlos Ribeiro' : (interview ? 'Entrevista' : 'Triagem') === stage ? 'Júlia Mendes' : 'Nenhuma candidatura'}</p>
              </div>
            ))}
          </div>
          <button type="button" className={button + ' mt-4'} disabled={interview} onClick={() => setInterview(true)}>{interview ? 'Júlia avançou para entrevista' : 'Mover Júlia para entrevista'}</button>
        </section>
      )}
      {section === 'compras' && (
        <section className={panel}>
          <h2 className="text-xl font-bold">Solicitação de compra</h2>
          <div className="mt-4 rounded-xl bg-slate-100 p-4">
            <h3 className="font-bold">Materiais para a operação</h3>
            <p className="mt-2 text-sm text-slate-700">10 caixas de luvas e 5 óculos de proteção</p>
            <p className="mt-3 text-sm font-semibold text-blue-900" role="status">{quoted ? 'Em cotação' : 'Aguardando comprador'}</p>
          </div>
          <button type="button" className={button + ' mt-4'} disabled={quoted} onClick={() => setQuoted(true)}>{quoted ? 'Cotação iniciada' : 'Simular início da cotação'}</button>
        </section>
      )}
    </>
  );
}

function DemoSession({ token }) {
  const [state, setState] = useState(() => /^[a-f0-9]{64}$/.test(token) ? 'loading' : 'invalid');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!/^[a-f0-9]{64}$/.test(token)) return;
    let active = true;
    let pending = false;
    let expiry;
    async function validate() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const { data } = await visit({ action: 'visit', token });
        if (!active) return;
        window.clearTimeout(expiry);
        expiry = window.setTimeout(() => setState('invalid'), data.remainingMs);
        setState('ready');
      } catch (error) {
        if (!active) return;
        window.clearTimeout(expiry);
        setState(error.code === 'functions/permission-denied' || error.code === 'functions/invalid-argument' ? 'invalid' : 'error');
      } finally {
        pending = false;
      }
    }
    void validate();
    const timer = window.setInterval(validate, 120000);
    document.addEventListener('visibilitychange', validate);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearTimeout(expiry);
      document.removeEventListener('visibilitychange', validate);
    };
  }, [token, retry]);

  if (state === 'ready') return <DemoWorkspace />;
  return (
    <section className={panel + ' mt-8'} aria-live="polite">
      <h1 className="text-xl font-bold">Demonstração do Comunica</h1>
      <p className="mt-2 text-slate-700">{{
        loading: 'Validando o link…',
        invalid: 'Este link é inválido, expirou ou foi revogado. Solicite um novo acesso.',
        error: 'Não foi possível validar o link agora.',
      }[state]}</p>
      {state === 'error' && <button type="button" className={button + ' mt-4'} onClick={() => { setState('loading'); setRetry(value => value + 1); }}>Tentar novamente</button>}
    </section>
  );
}

export default function PublicPlatformDemo() {
  const [token, setToken] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    function readLink() {
      setToken(window.location.hash.slice(1));
    }
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2 font-extrabold"><img src="/assets/comunica-logo-transparent.png" className="h-9 w-9 object-contain" alt="" />Comunica</div>
          <a className="text-sm font-semibold text-blue-800 underline underline-offset-4" href="/#fale-conosco">Falar com o Comunica</a>
        </div>
      </header>
      <main id="main-content" className="mx-auto max-w-5xl px-4 pb-12 sm:px-6">
        <DemoSession token={token} key={token} />
      </main>
    </div>
  );
}
