import { careerInterviewUrl, careerInterviewWhen } from './careerInterview.js';

export default function CareerInterviewDetails({ interview }) {
  const when = careerInterviewWhen(interview);
  const link = interview.format === 'Online' ? careerInterviewUrl(interview.location) : '';
  return (
    <div className="space-y-1.5 break-words">
      <p className="font-bold">{[when, interview.format].filter(Boolean).join(' · ')}</p>
      {link
        ? <a href={link} target="_blank" rel="noreferrer" className="inline-flex rounded-lg bg-blue-700 px-3 py-2 font-bold text-white">Entrar na videochamada</a>
        : interview.location && <p>{interview.location}</p>}
      {interview.contact && <p>Para confirmar ou pedir outro horário, fale com {interview.contact}</p>}
    </div>
  );
}
