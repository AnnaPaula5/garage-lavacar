export const pad = n => String(n).padStart(2, '0');
export const hojeISO = () => isoDe(new Date());
export const mesDe = iso => String(iso).slice(0, 7) + '-01';
export const mesAtual = () => mesDe(hojeISO());

export function isoDe(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function addDias(iso, n) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return isoDe(new Date(y, m - 1, d + n));
}
export function addMeses(mesISO, n) {
  const [y, m] = String(mesISO).split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

const fmtMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const fmtDia = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
const dt = iso => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d || 1); };
export const nomeMes = iso => fmtMes.format(dt(iso)).replace(' de ', ' ');
export const nomeDia = iso => { const t = fmtDia.format(dt(iso)); return t.charAt(0).toUpperCase() + t.slice(1); };
export const ddmm = iso => String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7);

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const dinheiro = v => brl.format(Number(v) || 0);

export function lerValor(txt) {
  let s = String(txt || '').replace(/[R$\s]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  return Math.round(parseFloat(s) * 100) / 100;
}
export const valorParaCampo = v => (v == null || v === '' || isNaN(Number(v))) ? '' : Number(v).toFixed(2).replace('.', ',');
export const soma = (arr, f = x => x.valor) => Math.round(arr.reduce((s, x) => s + (Number(f(x)) || 0), 0) * 100) / 100;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const horaCurta = h => String(h || '').slice(0, 5);
