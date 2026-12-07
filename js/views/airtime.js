import { sb, call, getProfile } from '../supabase.js';
import { page, show, go, $, $$ } from '../ui.js';
import { html, icon, formatUsdCents, fmtDate, statusBadge, airtimeTemplateIsValid, ussdAmountValue } from '../util.js';

export async function form(query) {
  const p = await getProfile();
  const [n, r] = await Promise.all([
    sb.from('networks').select('id,network_name,airtime_template').order('id'),
    sb.from('recipients').select('id,recipient_name,phone,is_favorite').order('is_favorite', { ascending: false }).order('recipient_name'),
  ]);
  const networks = n.data || [], people = r.data || [];
  const preId = Number(query.get('recipient')) || 0;
  const pre = people.find((x) => x.id === preId);
  const name = pre ? pre.recipient_name : p?.full_name || '', phone = pre ? pre.phone : p?.phone || '';
  let amount = query.get('amount') || ''; if (!/^\d{1,5}(\.\d{1,2})?$/.test(amount)) amount = '';
  const ready = networks.filter((x) => airtimeTemplateIsValid(x.airtime_template));
  let picked = false;

  const main = page('Buy airtime', html`
    <section class="purchase-intro"><p class="eyebrow">QUICK RECHARGE</p><h2>Who needs airtime?</h2><p class="muted">Choose a network, enter a number and amount. You’ll review the USSD code before dialling.</p></section>
    <p id="err" class="note err" role="alert" hidden></p>
    ${ready.length === 0 ? html`<section class="card empty-state"><h3>Set up a network first</h3><p class="muted">${p?.role === 'admin' ? 'Add a verified airtime USSD template in Settings.' : 'An admin needs to add a verified airtime USSD template.'}</p>${p?.role === 'admin' ? html`<a class="btn primary" href="#/settings">Configure airtime codes</a>` : ''}</section>` : html`
    <form id="f">
      <input type="hidden" id="rid" value="${pre ? pre.id : ''}">
      <section class="card"><div class="section-heading"><h3>Choose network</h3></div>
        <div class="network-pick">${networks.map((x) => { const av = airtimeTemplateIsValid(x.airtime_template); const chk = av && !picked; if (av) picked = true;
          return html`<label class="network-option ${av ? '' : 'unavailable'}"><input type="radio" name="network_id" value="${x.id}" ${chk ? 'checked' : ''} ${av ? '' : 'disabled'}><span class="network-mark">${x.network_name}</span><small>${av ? 'Ready' : 'Set up first'}</small></label>`; })}</div></section>
      <section class="card"><div class="section-heading"><h3>Recipient</h3><a class="text-link" href="#/recipients">Saved people</a></div>
        ${people.length ? html`<label>Choose a saved recipient<select id="saved"><option value="">Enter a number instead</option>
          ${people.map((x) => html`<option value="${x.id}" data-n="${x.recipient_name}" data-p="${x.phone}" ${x.id === preId ? 'selected' : ''}>${x.recipient_name} · ${x.phone}${x.is_favorite ? ' · Favourite' : ''}</option>`)}</select></label>` : ''}
        <label>Name <input id="rname" type="text" maxlength="60" autocomplete="name" placeholder="Who is this for?" value="${name}" required></label>
        <label>Zimbabwe mobile number <span class="phone-input"><input id="rphone" type="tel" inputmode="tel" autocomplete="tel" placeholder="077 123 4567" value="${phone}" required><button id="contacts" class="contact-button" type="button">${icon('contact', 18)}Contacts</button></span></label>
        <label class="inline"><input id="save" type="checkbox"> Save this recipient</label>
        <label id="favRow" class="inline" hidden><input id="fav" type="checkbox"> Add to favourites</label></section>
      <section class="card"><div class="section-heading"><h3>Recharge amount</h3><span class="muted small">USD</span></div>
        <div class="amount-chips">${['1', '2', '5', '10', '20'].map((a) => html`<button class="amount-chip" type="button" data-a="${a}">$${a}</button>`)}</div>
        <label>Amount (USD) <div class="money-input"><span>$</span><input id="amount" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00" value="${amount}" required></div></label></section>
      <div class="note warn">This starts a dialler flow only. No payment is made by JUSA, and you’ll need to confirm the result after the network responds.</div>
      <button class="btn primary big" type="submit">Review recharge ${icon('arrow-right', 19)}</button>
    </form>`}`, { active: '#/airtime' });
  const f = $('#f', main); if (!f) return;

  const rid = $('#rid', main), saved = $('#saved', main), nm = $('#rname', main), ph = $('#rphone', main), save = $('#save', main), favRow = $('#favRow', main);
  const sync = () => { save.disabled = !!rid.value; if (rid.value) save.checked = false; favRow.hidden = !save.checked; };
  if (saved) saved.onchange = () => { const o = saved.selectedOptions[0]; rid.value = o.value; if (o.value) { nm.value = o.dataset.n; ph.value = o.dataset.p; } sync(); };
  [nm, ph].forEach((el) => el.addEventListener('input', () => { if (rid.value) { rid.value = ''; if (saved) saved.value = ''; sync(); } }));
  save.onchange = sync; sync();
  $$('.amount-chip', main).forEach((c) => c.onclick = () => { $('#amount', main).value = c.dataset.a; $$('.amount-chip', main).forEach((x) => x.classList.toggle('selected', x === c)); });
  const cb = $('#contacts', main);
  if (!('contacts' in navigator && 'ContactsManager' in window)) cb.hidden = true;
  else cb.onclick = () => navigator.contacts.select(['name', 'tel'], { multiple: false }).then((x) => {
    if (!x.length) return; if (x[0].name?.[0]) nm.value = x[0].name[0]; if (x[0].tel?.[0]) ph.value = x[0].tel[0]; rid.value = ''; sync();
  }).catch(() => {});

  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#err', main), btn = $('button[type=submit]', main); show(err, ''); btn.disabled = true;
    const net = f.querySelector('input[name=network_id]:checked');
    const res = await call('create-airtime-order', {
      network_id: net ? Number(net.value) : 0, recipient_id: rid.value ? Number(rid.value) : null,
      recipient_name: nm.value, phone: ph.value, amount: $('#amount', main).value,
      save_recipient: save.checked, favorite: $('#fav', main).checked,
    });
    if (res.ok) return go(`#/airtime/${res.id}/process`);
    show(err, res.error || 'Could not create the order.'); btn.disabled = false;
  };
}

async function loadOrder(id) {
  const { data } = await sb.from('airtime_orders').select('*, networks(network_name, airtime_template)').eq('id', id).maybeSingle();
  return data;
}

export async function process(id) {
  const o = await loadOrder(id);
  if (!o) return go('#/airtime');
  if (o.status !== 'processing') return go(`#/airtime/${id}/result`);
  const p = await getProfile();
  const tpl = o.networks.airtime_template, valid = airtimeTemplateIsValid(tpl);
  let link = '';
  if (valid) link = 'tel:' + tpl.replace('{PHONE}', '0' + o.phone.slice(4)).replace('{AMOUNT}', ussdAmountValue(o.amount_cents)).replace(/#/g, '%23');
  const sim = p?.preferred_sim || 'ask';
  page('Review recharge', html`
    <section class="card order-review"><p class="eyebrow">CHECK BEFORE YOU DIAL</p><h2>${o.networks.network_name} airtime</h2>
      <div class="receipt-total">${formatUsdCents(o.amount_cents)}</div>
      <div class="receipt-detail"><span>To</span><strong>${o.recipient_name}</strong></div>
      <div class="receipt-detail"><span>Mobile number</span><strong>${o.phone}</strong></div>
      <div class="receipt-detail"><span>Payment</span><strong>Complete in your phone dialler</strong></div></section>
    ${valid ? html`<div class="note warn">JUSA has not paid for airtime. Review the code in your dialler, select the correct SIM, and confirm only if the network details are right.</div>
      ${sim !== 'ask' ? html`<p class="muted small center">Preferred SIM reminder: ${sim === 'sim1' ? 'SIM 1' : 'SIM 2'}.</p>` : ''}
      <a class="btn primary big" href="${link}">Open dialler</a>
      <a class="btn ghost" href="#/airtime/${id}/result">I’ve returned — record result</a>`
      : html`<p class="note err">The verified dial code is missing or invalid. No dial link was created.</p>`}
    <p class="muted small center">If you start another recharge, this attempt will remain pending until you record its result.</p>
    <a class="text-link center-link" href="#/airtime">Start another recharge</a>`);
}

export async function result(id, query) {
  const o = await loadOrder(id);
  if (!o) return go('#/history');
  const final = ['successful', 'failed'].includes(o.status);
  const main = page(final ? 'Recharge receipt' : 'Record result', html`
    <p id="err" class="note err" role="alert" hidden></p>
    <section class="card receipt-card"><div class="receipt-head"><div><p class="eyebrow">${final ? 'RECHARGE RECORD' : 'AWAITING YOUR RESULT'}</p><h2>${o.networks.network_name}</h2></div>${statusBadge(o.status)}</div>
      <div class="receipt-total">${formatUsdCents(o.amount_cents)}</div>
      <div class="receipt-detail"><span>Recipient</span><strong>${o.recipient_name}</strong></div>
      <div class="receipt-detail"><span>Number</span><strong>${o.phone}</strong></div>
      <div class="receipt-detail"><span>Reference</span><strong>JY-${String(id).padStart(6, '0')}</strong></div>
      <div class="receipt-detail"><span>Recorded</span><strong>${fmtDate(o.transaction_date)} UTC</strong></div>
      <p class="muted small">This is your JUSA record, not an operator-issued receipt. Airtime is counted as spent only after you mark it successful.</p></section>
    ${final ? html`${o.network_response ? html`<div class="note">${o.network_response}</div>` : ''}<a class="btn primary" href="#/airtime">Buy airtime again</a><a class="btn ghost" href="#/history">View activity</a>`
      : html`<section class="card"><h3>What did the network say?</h3>
        <label>Confirmation message or note <textarea id="resp" rows="3" maxlength="1000" placeholder="Paste the airtime confirmation, or describe the result"></textarea></label>
        <button class="btn success" data-s="successful">Confirmed successful</button><button class="btn danger" data-s="failed">The recharge failed</button><button class="btn ghost" data-s="unknown">No reply / not sure</button></section>
        <p class="muted small">Only mark this successful if the operator confirms the airtime arrived. Unknown recharges remain pending until you check and update them.</p>`}`);
  $$('[data-s]', main).forEach((b) => b.onclick = async () => {
    $$('[data-s]', main).forEach((x) => (x.disabled = true));
    const res = await call('finish-record', { kind: 'airtime', id, status: b.dataset.s, response: $('#resp', main).value });
    if (res.ok) return result(id, query);
    show($('#err', main), res.error || 'Could not save.'); $$('[data-s]', main).forEach((x) => (x.disabled = false));
  });
}
