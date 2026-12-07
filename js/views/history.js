import { sb } from '../supabase.js';
import { page, $$ } from '../ui.js';
import { html, icon, formatUsdCents, localDate, statusBadge } from '../util.js';

export async function view() {
  const [o, t] = await Promise.all([
    sb.from('airtime_orders').select('id,recipient_name,phone,amount_cents,transaction_date,status,networks(network_name)').order('transaction_date', { ascending: false }).limit(200),
    sb.from('transactions').select('id,amount,transaction_date,status,networks(network_name)').order('transaction_date', { ascending: false }).limit(200),
  ]);
  const rows = [
    ...(o.data || []).map((x) => ({ kind: 'airtime', id: x.id, title: x.recipient_name, detail: x.phone, net: x.networks.network_name, amount: formatUsdCents(x.amount_cents), date: x.transaction_date, status: x.status })),
    ...(t.data || []).map((x) => ({ kind: 'voucher', id: x.id, title: 'Voucher scan', detail: x.networks.network_name, net: x.networks.network_name, amount: x.amount === null ? '' : '$' + Number(x.amount), date: x.transaction_date, status: x.status })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200);

  const main = page('Activity', html`
    <section class="purchase-intro"><p class="eyebrow">YOUR RECORDS</p><h2>Transaction activity</h2><p class="muted">Airtime outcomes are recorded by you after checking the operator response.</p></section>
    <div class="filter-chips"><button class="filter-chip selected" data-f="all">All</button><button class="filter-chip" data-f="airtime">Airtime</button><button class="filter-chip" data-f="voucher">Vouchers</button></div>
    ${rows.length ? '' : html`<section class="card empty-state"><h3>No activity yet</h3><p class="muted">Your purchases and voucher scans will show up here.</p><a class="btn primary" href="#/airtime">Buy airtime</a></section>`}
    ${rows.map((r) => html`<a class="card history-item" data-kind="${r.kind}" href="${r.kind === 'airtime' ? `#/airtime/${r.id}/result` : `#/result/${r.id}`}">
      <div class="row"><span class="activity-mark">${icon(r.kind === 'airtime' ? 'phone' : 'scan', 20)}</span>
        <span class="history-copy"><strong>${r.title}</strong><small>${r.net} · ${r.detail}</small></span>
        <span class="history-state">${statusBadge(r.status)}${r.amount ? html`<strong>${r.amount}</strong>` : ''}</span></div>
      <div class="row"><small class="muted">${localDate(r.date)}</small>${['processing', 'unknown'].includes(r.status) ? html`<span class="warn-text">Tap to update</span>` : ''}</div></a>`)}`, { active: '#/history' });

  $$('.filter-chip', main).forEach((b) => b.addEventListener('click', () => {
    $$('.filter-chip', main).forEach((x) => x.classList.toggle('selected', x === b));
    $$('.history-item', main).forEach((i) => { i.hidden = b.dataset.f !== 'all' && i.dataset.kind !== b.dataset.f; });
  }));
}
