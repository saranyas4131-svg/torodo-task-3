// Front-desk day sheet. Talks to the API in docs/desk-rules.md (section D6).
import { formatHour, formatRupees } from './format.js';

const $ = (id) => document.getElementById(id);
const els = {
  pick: $('pick'), venue: $('venue'), date: $('date'), print: $('print'), title: $('title'), status: $('status'),
  totals: $('totals'), thead: document.querySelector('#sheet thead'), tbody: document.querySelector('#sheet tbody'),
  payDialog: $('pay-dialog'), payForm: $('pay-form'), paySummary: $('pay-summary'), payAmount: $('pay-amount'),
  payError: $('pay-error'), payCancel: $('pay-cancel'),
};
let paying = null;

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.error?.message || `Request failed (${res.status})`);
  return data;
}

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined) node.append(c);
  return node;
};

// Render a printable, chronological day sheet.
function renderTotals(t) {
  const values = [
    ['Bookings',t.bookings], ['Arrived',t.arrived], ['No-show',t.noShow],
    ['Total value',formatRupees(t.amountPaise)], ['Paid',formatRupees(t.paidPaise)], ['Due',formatRupees(t.duePaise)],
  ];
  els.totals.replaceChildren(...values.map(([label,value]) => el('div',{},label,el('strong',{},String(value)))));
}

function bookingCell(b) {
  const actions = el('div',{class:'cell-actions'},
    el('button',{type:'button',onclick:()=>checkin(b,'arrived')},'Arrived'),
    el('button',{type:'button',onclick:()=>checkin(b,'no_show')},'No-show'));
  if (b.checkin) actions.append(el('button',{type:'button',onclick:()=>checkin(b,null)},'Undo'));
  if (b.duePaise>0) actions.append(el('button',{type:'button',onclick:()=>openPayment(b)},'Take payment'));
  return el('div',{class:'booking'},
    el('div',{class:'who'},b.name,' ',el('span',{class:'badge '+b.source},b.source)),
    el('div',{class:'small'},'Phone ending '+b.phoneLast4),
    el('div',{class:'money'},formatRupees(b.amountPaise)+' · Paid '+formatRupees(b.paidPaise)+' · ',
      el('span',{class:'due'},'Due '+formatRupees(b.duePaise))),
    el('div',{class:'checkin '+(b.checkin||'')},b.checkin==='arrived'?'Arrived':b.checkin==='no_show'?'No-show':'Not checked in'),
    actions);
}

function renderSheet(day) {
  els.title.textContent = `${day.venue.name} - ${day.weekday} ${day.date}`;
  renderTotals(day.totals);
  els.status.textContent = day.closed ? 'Venue is closed on this day.' : '';
  els.thead.replaceChildren(el('tr',{},el('th',{class:'time',scope:'col'},'Time'),
    ...day.pitches.map(p=>el('th',{scope:'col'},p.label))));
  els.tbody.replaceChildren(...day.rows.map(row=>el('tr',{},
    el('th',{class:'time',scope:'row'},formatHour(row.start)+' – '+formatHour(row.end)),
    ...row.cells.map(b=>b?el('td',{},bookingCell(b)):el('td',{class:'free'},'free')))));
}

async function loadDay() {
  const params = new URLSearchParams({ venue: els.venue.value, date: els.date.value });
  history.replaceState(null, '', `?${params}`);
  els.status.textContent = 'Loading...';
  try {
    renderSheet(await api('GET', `/api/desk/day?${params}`));
  } catch (err) {
    els.status.textContent = err.message;
  }
}

async function checkin(b, status) {
  try {
    await api('POST',`/api/desk/bookings/${b.id}/checkin`,{status});
    await loadDay();
  } catch (err) { els.status.textContent = err.message; }
}

function openPayment(b) {
  paying = b;
  els.paySummary.textContent = b.name + ' — Due ' + formatRupees(b.duePaise);
  els.payAmount.value = String(b.duePaise / 100);
  els.payAmount.max = String(b.duePaise / 100);
  els.payAmount.min = '0.01';
  els.payAmount.step = '0.01';
  els.payError.textContent = '';
  els.payDialog.showModal();
}

els.payForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!paying) return;
  const amountPaise = Math.round(Number(els.payAmount.value)*100);
  const method = new FormData(els.payForm).get('method');
  const button = els.payForm.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    await api('POST',`/api/desk/bookings/${paying.id}/payments`,{amountPaise,method});
    els.payDialog.close();
    await loadDay();
  } catch (err) { els.payError.textContent = err.message; }
  finally { button.disabled = false; }
});
els.payCancel.addEventListener('click', () => els.payDialog.close());
els.pick.addEventListener('submit', (event) => { event.preventDefault(); loadDay(); });
els.print.addEventListener('click', () => window.print());

const { venues } = await api('GET', '/api/venues');
for (const v of venues) els.venue.append(el('option', { value: v.id }, v.name));
const params = new URLSearchParams(location.search);
els.venue.value = params.get('venue') || 'VN';
els.date.value = params.get('date') || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
loadDay();
