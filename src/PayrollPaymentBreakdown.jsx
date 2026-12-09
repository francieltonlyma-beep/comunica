import { payrollPaymentTotals } from './payrollModel.js';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const display = value => value == null ? '—' : currency.format(value / 100);

export default function PayrollPaymentBreakdown({ values }) {
  const { sections, total } = payrollPaymentTotals(values);
  return <section className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
    <h4 className="font-semibold">Demonstrativo do rateio</h4>
    <p>Os adiantamentos aparecem na distribuição e são abatidos no cálculo do saldo a pagar. C indica crédito ao colaborador e D indica desconto.</p>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[38rem] text-left">
        <thead className="bg-slate-100 dark:bg-slate-800"><tr>
          {['Parcela', 'Banco/Pix (C)', 'Em mãos (C)', 'Rateado (C)', 'Valor de referência', 'Diferença'].map(label =>
            <th key={label} scope="col" className="p-2">{label}</th>)}
        </tr></thead>
        <tbody>{sections.map(item => <tr key={item.key} className="border-t border-slate-200 dark:border-slate-700">
          <th scope="row" className="p-2 font-medium">{item.label}</th>
          {[item.bank, item.cash, item.allocated, item.due].map((value, position) =>
            <td key={position} className="whitespace-nowrap p-2 tabular-nums">{display(value)}</td>)}
          <td className={`whitespace-nowrap p-2 font-semibold tabular-nums ${item.difference ? 'text-amber-800 dark:text-amber-200' : ''}`}>
            {item.difference == null ? 'A conferir' : item.difference < 0 ? `${display(-item.difference)} acima` : item.difference > 0 ? `${display(item.difference)} a ratear` : 'Conferido'}
          </td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="font-semibold">Total distribuído, incluindo adiantamentos · {display(total)}</p>
  </section>;
}
