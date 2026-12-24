type QuestionDefinition = { label: string; hint: string; options: string[] };
type Question = { type: string; question: string; options: string[] };
type LegacyQuestion = { type: string; question?: unknown; options?: unknown[] };

export const VACANCY_QUESTION_TYPES: Record<string, QuestionDefinition> = {
  single: { label: 'Escolha única', hint: 'O candidato escolhe uma alternativa.', options: ['', ''] },
  yesNo: { label: 'Sim ou não', hint: 'Resposta objetiva para requisitos básicos.', options: ['Sim', 'Não'] },
  scale: { label: 'Escala de 1 a 5', hint: 'Ajuda a entender preferência ou percepção.', options: ['1 — Discordo totalmente', '2 — Discordo', '3 — Neutro', '4 — Concordo', '5 — Concordo totalmente'] },
};
export const POLL_QUESTION_TYPES: Record<string, QuestionDefinition> = {
  single: { label: 'Escolha única', hint: 'Crie alternativas personalizadas.', options: ['', ''] },
  yesNo: { label: 'Sim ou não', hint: 'Ideal para perguntas objetivas.', options: ['Sim', 'Não'] },
  scale: { label: 'Escala de 1 a 5', hint: 'Meça concordância ou satisfação.', options: ['1 — Muito baixo', '2 — Baixo', '3 — Regular', '4 — Bom', '5 — Excelente'] },
  mood: { label: 'Clima com emojis', hint: 'Uma leitura rápida da percepção da equipe.', options: ['😞 Muito ruim', '😕 Ruim', '😐 Neutro', '🙂 Bom', '🤩 Excelente'] },
};
export const createPollQuestion = (type: string = 'single'): Question => ({ type, question: '', options: [...(POLL_QUESTION_TYPES[type]?.options || POLL_QUESTION_TYPES.single.options)] });
export const createVacancyQuestion = (type: string = 'single'): Question => ({ type, question: '', options: [...(VACANCY_QUESTION_TYPES[type]?.options || VACANCY_QUESTION_TYPES.single.options)] });
export const normalizeVacancyQuiz = (questions: unknown): Question[] => {
  if (!Array.isArray(questions) || !questions.length) return [];
  if (questions.length > 10) throw new Error('Use no máximo 10 perguntas no questionário.');
  return (questions as LegacyQuestion[]).map((item, index) => {
    const type = VACANCY_QUESTION_TYPES[item.type] ? item.type : 'single';
    const question = String(item.question || '').trim();
    const options = type === 'single'
      ? (item.options || []).map((option: unknown) => String(option || '').trim()).filter(Boolean)
      : [...VACANCY_QUESTION_TYPES[type].options];
    if (!question) throw new Error(`Escreva o enunciado da pergunta ${index + 1}.`);
    if (options.length < 2 || options.length > 8) throw new Error(`A pergunta ${index + 1} precisa ter de 2 a 8 opções.`);
    return { question, type, options };
  });
};
