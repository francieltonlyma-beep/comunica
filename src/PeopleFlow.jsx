import { useState } from 'react';
import { Users, Briefcase, Clock, Search, ArrowRight } from 'lucide-react';

const areas = [['management','Equipe',Users],['careers','Talentos',Briefcase],['time-pilot','Ponto',Clock]];
export function PeopleFlow({ current, canOpen, navigate }) {
  const available = areas.filter(([id]) => canOpen(id));
  if (available.length < 2) return null;
  return <nav aria-label="Áreas de pessoas" className="mb-3 flex gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
    {available.map(([id,label,Icon]) => <button key={id} type="button" aria-current={current===id?'page':undefined}
      className={'flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold sm:text-sm '+(current===id?'bg-blue-700 text-white':'text-slate-700 hover:bg-slate-100')}
      onClick={()=>{ if (id!==current) navigate(id); }}><Icon size={16} aria-hidden="true"/>{label}</button>)}
  </nav>;
}

const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const action = 'inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-900 hover:border-blue-500';
export function PeopleSearch({ people, describe, onFile, onPoint, onAttendance, onEdit }) {
  const [query,setQuery] = useState('');
  const term = normalize(query);
  const matches = term ? people.filter(person=>normalize([person.name, describe(person)].join(' ')).includes(term)) : [];
  return <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
    <label className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 text-slate-600 focus-within:ring-2 focus-within:ring-blue-500">
      <Search size={18}/><input type="search" aria-label="Buscar colaborador ativo" placeholder="Buscar por nome, cargo ou setor" value={query} onChange={event=>setQuery(event.target.value)} className="min-h-11 w-full min-w-0 bg-transparent text-base outline-none"/>
    </label>
    {term && <><p role="status" className="mt-2 text-xs text-slate-600">{matches.length ? matches.length+' resultado(s) entre os ativos' : 'Nenhum colaborador ativo encontrado.'}</p>
      <ul className="max-h-80 divide-y divide-slate-200 overflow-y-auto">{matches.map(person=><li key={person.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div className="min-w-0 break-words"><strong className="text-sm text-slate-900">{person.name}</strong><p className="text-xs text-slate-600">{describe(person)}</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={action} onClick={()=>onEdit(person)}>Cadastro</button>
          {onFile && <button type="button" className={action} onClick={()=>onFile(person.id)}>Ficha RH</button>}
          {onPoint && <button type="button" className={action} onClick={()=>onPoint(person.id)}>Ponto</button>}
          {onAttendance && <button type="button" className={action} onClick={()=>onAttendance(person.id)}>Faltas</button>}
        </div>
      </li>)}</ul></>}
  </section>;
}

export function HiredList({ applications, title, onProfile, onAdmission }) {
  const [query,setQuery] = useState('');
  const matches = applications.filter(item=>normalize([item.name,title(item)].join(' ')).includes(normalize(query)));
  return <details className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
    <summary className="cursor-pointer text-sm font-bold text-slate-900">Contratações · {applications.length} candidatura(s)</summary>
    <p className="mt-2 text-xs text-slate-600">Confira a vaga e a pessoa antes de abrir ou preparar a admissão na Gestão de Equipes.</p>
    <input type="search" aria-label="Buscar contratação" placeholder="Nome ou vaga" className="my-2 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base" value={query} onChange={e=>setQuery(e.target.value)}/>
    {!matches.length && <p className="text-sm text-slate-600">Nenhuma contratação encontrada.</p>}
    <ul className="max-h-80 divide-y divide-slate-200 overflow-y-auto">{matches.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
      <button type="button" className="min-w-0 break-words text-left text-sm font-bold text-blue-800" onClick={()=>onProfile(item.id)}>{item.name}<span className="block text-xs font-normal text-slate-600">{title(item)}</span></button>
      <button type="button" className={action} onClick={()=>onAdmission(item)}>Admissão <ArrowRight size={14}/></button>
    </li>)}</ul>
  </details>;
}
