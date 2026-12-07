import { sb, getProfile } from '../supabase.js';
import { page, $ } from '../ui.js';
import { html, icon, formatUsdCents, fmtDate, statusBadge, airtimeTemplateIsValid } from '../util.js';

let deferredInstallPrompt = null;
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  const card = document.getElementById('installCard');
  const button = document.getElementById('installBtn');
  if (card && button && !isInstalled()) {
    card.hidden = false;
    button.hidden = false;
  }
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  const card = document.getElementById('installCard');
  if (card) card.hidden = true;
});

export async function view() {
  const p = await getProfile();
  const since = new Date(); since.setUTCDate(1); since.setUTCMonth(since.getUTCMonth() - 5); since.setUTCHours(0, 0, 0, 0);
  const iso = since.toISOString();
  const [o, t, pend, nets, favs, ro, rt] = await Promise.all([
    sb.from('airtime_orders').select('amount_cents,transaction_date').eq('status', 'successful').gte('transaction_date', iso),
    sb.from('transactions').select('amount,transaction_date').eq('status', 'successful').not('amount', 'is', null).gte('transaction_date', iso),
    sb.from('airtime_orders').select('id', { count: 'exact', head: true }).in('status', ['processing', 'unknown']),
    sb.from('networks').select('airtime_template'),
    sb.from('recipients').select('id,recipient_name,phone').eq('is_favorite', true).order('recipient_name').limit(4),
    sb.from('airtime_orders').select('id,recipient_name,phone,amount_cents,transaction_date,status,networks(network_name)').order('transaction_date', { ascending: false }).limit(5),
    sb.from('transactions').select('id,transaction_date,status,networks(network_name)').order('transaction_date', { ascending: false }).limit(5),
  ]);

  const by = {}, cnt = {};
  const add = (d, c) => { const k = d.slice(0, 7); by[k] = (by[k] || 0) + c; cnt[k] = (cnt[k] || 0) + 1; };
  (o.data || []).forEach((x) => add(x.transaction_date, x.amount_cents));
  (t.data || []).forEach((x) => add(x.transaction_date, Math.round(Number(x.amount) * 100)));
  const now = new Date(), months = [];
  for (let off = 5; off >= 0; off--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - off, 1));
    months.push({ label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), total: by[d.toISOString().slice(0, 7)] || 0 });
  }
  const key = now.toISOString().slice(0, 7), max = Math.max(1, ...months.map((m) => m.total));
  const configured = (nets.data || []).filter((n) => airtimeTemplateIsValid(n.airtime_template)).length;
  const recent = [
    ...(ro.data || []).map((x) => ({ kind: 'airtime', id: x.id, title: x.recipient_name, detail: x.phone, cents: x.amount_cents, date: x.transaction_date, status: x.status, net: x.networks.network_name })),
    ...(rt.data || []).map((x) => ({ kind: 'voucher', id: x.id, title: 'Voucher scan', detail: '', cents: null, date: x.transaction_date, status: x.status, net: x.networks.network_name })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const first = (p?.full_name || 'there').split(' ')[0];
  const c = cnt[key] || 0;

  const main = page('JUSA Airtime', html`
    <section class="home-greeting"><div><p class="eyebrow">JUSA AIRTIME YAKO</p><h2>Hello, ${first}</h2><p class="muted">Scan a scratch card or recharge a number.</p></div></section>
    <section id="installCard" class="install-card" hidden><span class="install-copy"><strong>Install JUSA Airtime</strong><small id="installHint">Add JUSA to your home screen.</small></span><button id="installBtn" class="install-button" type="button" hidden>Install</button></section>
    <section class="monthly-card"><p class="monthly-label">${icon('credit-card', 15)} RECORDED AIRTIME SPEND · THIS MONTH</p><p class="monthly-amount">${formatUsdCents(by[key] || 0)}</p>
      <div class="monthly-card-bottom"><span>${c} confirmed ${c === 1 ? 'recharge' : 'recharges'}</span><span>USD · From saved records</span></div></section>
    <section class="card spend-chart"><div class="section-heading"><h3>Spending trend</h3><span class="muted small">Last 6 months · USD</span></div>
      <div class="spend-bars" role="img" aria-label="Confirmed airtime spend over the last six months">
        ${months.map((m) => html`<div class="spend-month"><div class="spend-bar-track"><span class="spend-bar" style="height:${m.total > 0 ? Math.max(7, Math.round(m.total / max * 100)) : 3}%"></span></div><small>${m.label}</small></div>`)}
      </div></section>
    ${p?.notifications_enabled && pend.count > 0 ? html`<a class="note pending-notice" href="#/history"><strong>${pend.count} recharge${pend.count === 1 ? '' : 's'} need your attention</strong><br><span>Record a result or check an unknown attempt.</span></a>` : ''}
    ${configured === 0 ? html`<div class="note warn">No network has a verified direct-airtime code yet. ${p?.role === 'admin' ? html`<a href="#/settings">Set it up</a>` : 'Ask an admin to set it up.'}</div>` : ''}
    <a class="btn primary big" href="#/airtime">${icon('phone', 21)}<span>Buy airtime</span>${icon('arrow-right', 20)}</a>
    <a class="btn ghost big" href="#/scan">${icon('scan', 20)}<span>Scan airtime card</span></a>
    <section class="home-section"><div class="section-heading"><h3>Quick direct amounts</h3><span class="muted small">USD</span></div>
      <div class="quick-amounts">${['1', '2', '5', '10', '20'].map((a) => html`<a href="#/airtime?amount=${a}">$${a}</a>`)}</div></section>
    <section class="home-section"><div class="section-heading"><h3>Network services</h3><a class="text-link" href="#/services">View all</a></div>
      <a class="secondary-feature" href="#/services"><span class="activity-mark">${icon('signal', 20)}</span><span><strong>Balance, bundles &amp; mobile money</strong><br><small>Open a network shortcode in your dialler</small></span>${icon('chevron-right', 18)}</a></section>
    ${favs.data?.length ? html`<section class="home-section"><div class="section-heading"><h3>Favourites</h3><a class="text-link" href="#/recipients">Manage</a></div>
      <div class="favorite-list">${favs.data.map((f) => html`<a class="favorite-person" href="#/airtime?recipient=${f.id}"><span class="avatar">${f.recipient_name.charAt(0).toUpperCase()}</span><strong>${f.recipient_name}</strong><small>${f.phone}</small></a>`)}</div></section>` : ''}
    <section class="home-section"><div class="section-heading"><h3>Recent activity</h3><a class="text-link" href="#/history">See all</a></div>
      ${recent.length ? '' : html`<div class="card empty-state"><p>No activity yet. Your airtime and voucher history will appear here.</p></div>`}
      ${recent.map((r) => html`<a class="activity-row" href="${r.kind === 'airtime' ? `#/airtime/${r.id}/result` : `#/result/${r.id}`}">
        <span class="activity-mark">${icon(r.kind === 'airtime' ? 'phone' : 'scan', 20)}</span>
        <span class="activity-copy"><strong>${r.title}</strong><small>${r.net}${r.detail ? ' · ' + r.detail : ''} · ${fmtDate(r.date)} UTC</small></span>
        <span class="activity-value">${r.cents !== null ? html`<strong>${formatUsdCents(r.cents)}</strong>` : ''}${statusBadge(r.status)}</span></a>`)}
    </section>`, { back: false, active: '#/home' });

  const card = $('#installCard', main), btn = $('#installBtn', main);
  const hint = $('#installHint', main);
  if (!isInstalled()) {
    card.hidden = false;
    if (deferredInstallPrompt) btn.hidden = false;
    else hint.textContent = "Use your browser menu to add JUSA to your home screen.";
  }
  btn.onclick = async () => {
    const prompt = deferredInstallPrompt;
    if (!prompt) {
      hint.textContent = "The install prompt is unavailable. Use your browser menu to add JUSA.";
      btn.hidden = true;
      return;
    }
    btn.disabled = true;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      deferredInstallPrompt = null;
      if (choice.outcome === 'accepted') {
        card.hidden = true;
        return;
      }
      hint.textContent = "Install was dismissed. You can add JUSA from your browser menu later.";
      btn.hidden = true;
    } catch (error) {
      deferredInstallPrompt = null;
      btn.disabled = false;
      hint.textContent = "Could not open the install prompt. Use your browser menu to add JUSA.";
      console.error('Could not open the JUSA install prompt.', error);
    }
  };
}
