export const formatDate = (value: string | number | Date | null | undefined) => {
  if (!value) return '';
  const civilDate = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (civilDate) return `${civilDate[3]}/${civilDate[2]}/${civilDate[1]}`;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('pt-BR');
};
export const formatSectorPostDate = (value: string, today: string, yesterday: string) => {
  const match = /^(\d{1,2}\/\d{1,2}\/\d{4})(?=\s|$)/.exec(value || '');
  if (!match) return value;
  const [day, month, year] = match[1].split('/');
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  if (date === today) return `Hoje${value.slice(match[1].length)}`;
  if (date === yesterday) return `Ontem${value.slice(match[1].length)}`;
  return value;
};
