import { sb } from '../supabase.js';
import { page, show, $, $$ } from '../ui.js';
import { html, normalizeZwPhone } from '../util.js';

export async function view(_q, _q2, _h, flash = '') {
  const { data } = await sb.from('recipients').select('id,recipient_name,phone,is_favorite').order('is_favorite', { ascending: false }).order('recipient_name');
  const list = data || [];
  const main = page('Saved people', html`
    <section class="purchase-intro"><p class="eyebrow">YOUR PEOPLE</p><h2>Saved recipients</h2><p class="muted">Keep favourite numbers ready for your next recharge.</p></section>
    ${flash ? html`<p class="note ok">${flash}</p>` : ''}<p id="err" class="note err" role="alert" hidden></p>
    <section class="card"><h3>Add a recipient</h3><form id="f">
      <label>Name <input name="n" type="text" maxlength="60" autocomplete="name" required></label>
      <label>Zimbabwe mobile number <input name="p" type="tel" inputmode="tel" placeholder="077 123 4567" autocomplete="tel" required></label>
      <label class="inline"><input name="fav" type="checkbox"> Add to favourites</label>
      <button class="btn primary" type="submit">Save recipient</button></form></section>
    ${list.length ? '' : html`<p class="muted center">Your saved people will appear here.</p>`}
    ${list.map((r) => html`<section class="card"><div class="recipient-summary"><div class="avatar">${r.recipient_name.charAt(0).toUpperCase()}</div>
      <div><strong>${r.recipient_name}</strong><div class="muted small">${r.phone}</div></div>${r.is_favorite ? html`<span class="favorite-tag">Favourite</span>` : ''}</div>
      <div class="two"><a class="btn primary" href="#/airtime?recipient=${r.id}">Recharge</a><button class="btn ghost" data-t="${r.id}" data-v="${r.is_favorite}">${r.is_favorite ? 'Unfavourite' : 'Favourite'}</button></div>
      <button class="text-link danger-link" data-d="${r.id}">Remove recipient</button></section>`)}`);

  $('#f', main).onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target), err = $('#err', main);
    const phone = normalizeZwPhone(f.get('p'));
    if (!phone) return show(err, 'Enter a valid Zimbabwe mobile number, such as 0771234567.');
    const { error } = await sb.from('recipients').upsert({ recipient_name: String(f.get('n')).trim(), phone, is_favorite: !!f.get('fav') }, { onConflict: 'user_id,phone' });
    if (error) return show(err, 'Could not save the recipient.');
    view(null, null, null, 'Recipient saved.');
  };
  $$('[data-t]', main).forEach((b) => b.onclick = async () => { await sb.from('recipients').update({ is_favorite: b.dataset.v !== 'true' }).eq('id', b.dataset.t); view(null, null, null, 'Favourite updated.'); });
  $$('[data-d]', main).forEach((b) => b.onclick = async () => { if (confirm('Remove this recipient?')) { await sb.from('recipients').delete().eq('id', b.dataset.d); view(null, null, null, 'Recipient removed.'); } });
}
