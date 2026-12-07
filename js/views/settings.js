import { sb, getProfile } from '../supabase.js';
import { page, show, $, $$ } from '../ui.js';
import { html, airtimeTemplateIsValid } from '../util.js';

export async function view(_q, _q2, _h, flash = '') {
  const p = await getProfile(true), admin = p.role === 'admin';
  const { data } = await sb.from('networks').select('*').order('id');
  const nets = data || [];
  const main = page('Settings', html`
    ${flash ? html`<p class="note ok">${flash}</p>` : ''}<p id="err" class="note err" role="alert" hidden></p>
    <section class="card"><h3>SIM preference</h3><p class="muted small">A website cannot choose a SIM for you. Pick the SIM in your phone's dialler after opening a code.</p>
      <form id="sim">${[['ask', 'Ask each time'], ['sim1', 'SIM 1'], ['sim2', 'SIM 2']].map(([v, l]) => html`<label class="inline"><input type="radio" name="sim" value="${v}" ${p.preferred_sim === v ? 'checked' : ''}> ${l}</label>`)}
        <label class="inline"><input type="checkbox" name="mask" ${p.mask_pin ? 'checked' : ''}> Hide the voucher PIN on screen</label>
        <button class="btn primary" type="submit">Save</button></form>
      <p class="muted small">Voucher PINs are read on your phone and never stored. Only a keyed one-way fingerprint is kept to block duplicates.</p></section>
    ${admin ? html`
      <section class="card"><h3>Direct airtime USSD codes <span class="role-tag">ADMIN</span></h3>
        <p class="muted small">Codes you have verified with each operator. <code>{PHONE}</code> becomes the local 07… number; <code>{AMOUNT}</code> the USD amount. Each must appear once. Leave blank to disable.</p>
        ${nets.map((n) => html`<form class="airtime" data-id="${n.id}"><h4>${n.network_name}</h4>
          <label>Recharge dial code <input name="t" type="text" autocomplete="off" placeholder="Use {PHONE} and {AMOUNT}" value="${n.airtime_template}"></label>
          <button class="btn primary" type="submit">Save code</button></form>`)}</section>
      <section class="card"><h3>Voucher scanner networks <span class="role-tag">ADMIN</span></h3>
        <p class="muted small">PIN length 0 = unknown; the scanner will ask the user to pick the network.</p>
        ${nets.map((n) => html`<form class="voucher" data-id="${n.id}"><h4>${n.network_name}</h4>
          <label>PIN length (digits) <input name="len" type="number" min="0" max="30" value="${n.pin_length}"></label>
          <label>USSD template <input name="t" type="text" autocomplete="off" placeholder="*123*{PIN}#" value="${n.ussd_template}"></label>
          <label class="inline"><input name="act" type="checkbox" ${n.is_active ? 'checked' : ''}> Active</label>
          <button class="btn primary" type="submit">Save ${n.network_name}</button></form>`)}</section>`
      : html`<section class="card"><h3>Network setup</h3><p class="muted small">Network codes are managed by an admin.</p>
        ${nets.map((n) => html`<p>${n.network_name}: ${airtimeTemplateIsValid(n.airtime_template) ? 'airtime ready' : 'airtime not set up'} · ${n.is_active ? 'vouchers ready' : 'vouchers not set up'}</p>`)}</section>`}
    <section class="card"><h3>About</h3><p><strong>JUSA Airtime Yako</strong> v0.3 (Supabase)<br><span class="muted">Scan. Dial. Recharge.</span></p></section>`);

  const err = $('#err', main), done = (m) => view(null, null, null, m);
  $('#sim', main).onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    const { error } = await sb.from('profiles').update({ preferred_sim: f.get('sim'), mask_pin: !!f.get('mask') }).eq('id', p.id);
    error ? show(err, 'Could not save.') : done('Settings saved.');
  };
  $$('form.airtime', main).forEach((fm) => fm.onsubmit = async (e) => {
    e.preventDefault(); const t = String(new FormData(fm).get('t')).trim();
    if (t && !airtimeTemplateIsValid(t)) return show(err, 'Use one {PHONE} and one {AMOUNT} placeholder, with only USSD digits, *, # and +.');
    const { error } = await sb.from('networks').update({ airtime_template: t }).eq('id', fm.dataset.id);
    error ? show(err, 'Could not save (admin only).') : done('Airtime dial code saved.');
  });
  $$('form.voucher', main).forEach((fm) => fm.onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(fm), t = String(f.get('t')).trim(), len = parseInt(f.get('len'), 10) || 0, act = !!f.get('act');
    if (len < 0 || len > 30) return show(err, 'PIN length must be between 0 and 30.');
    if (t && !(/^[0-9*#]*\{PIN\}[0-9*#]*$/.test(t) && t.split('{PIN}').length === 2)) return show(err, 'Template may only contain digits, * and #, plus one {PIN} placeholder, e.g. *123*{PIN}#');
    if (act && !t) return show(err, 'To activate a network, set its verified recharge template.');
    const { error } = await sb.from('networks').update({ pin_length: len, ussd_template: t, is_active: act }).eq('id', fm.dataset.id);
    error ? show(err, 'Could not save (admin only).') : done('Network saved.');
  });
}
