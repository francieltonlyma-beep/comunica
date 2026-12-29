// Candidate phones are entered as free text. Treat unprefixed local numbers as Brazilian.
export function candidateWhatsAppUrl(phone) {
  if (typeof phone !== 'string') return null;
  const value = phone.trim();
  if (!/^\+?[\d\s().-]+$/.test(value)) return null;
  let digits = value.replace(/\D/g, '');
  const international = value.startsWith('+') || digits.startsWith('00');
  if (digits.startsWith('00') && !value.startsWith('+')) digits = digits.slice(2);
  if (!international) {
    if (digits.length === 10 || digits.length === 11) digits = '55' + digits;
    else if (!digits.startsWith('55')) return null;
  }
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  if (digits.startsWith('55') && !/^55[1-9]\d(?:[2-5]\d{7}|9\d{8})$/.test(digits)) return null;
  return 'https://wa.me/' + digits;
}
