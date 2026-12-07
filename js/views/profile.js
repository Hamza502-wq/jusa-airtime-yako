import { sb, getProfile } from '../supabase.js';
import { page, show, $ } from '../ui.js';
import { html, icon, normalizeZwPhone } from '../util.js';

export async function view(_q, _q2, _h, saved = false) {
  const p = await getProfile(true);
  let avatarUrl = '';
  if (p.avatar_path) {
    const { data } = await sb.storage.from('avatars').createSignedUrl(p.avatar_path, 3600);
    avatarUrl = data?.signedUrl || '';
  }
  const main = page('Profile', html`
    <section class="profile-hero"><div class="avatar avatar-large">${avatarUrl ? html`<img src="${avatarUrl}" alt="">` : (p.full_name || 'J').charAt(0).toUpperCase()}</div>
      <p class="eyebrow">YOUR JUSA PROFILE ${p.role === 'admin' ? html`<span class="role-tag">ADMIN</span>` : ''}</p>
      <h2>${p.full_name || 'Set up your profile'}</h2><p class="muted">${p.phone || p.email}</p></section>
    ${saved ? html`<p class="note ok">Profile saved.</p>` : ''}<p id="err" class="note err" role="alert" hidden></p>
    <section class="card"><h3>Personal details</h3><form id="f">
      <label>Profile photo <input id="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <label>Your name <input name="n" type="text" maxlength="60" autocomplete="name" value="${p.full_name}"></label>
      <label>Your mobile number <input name="p" type="tel" inputmode="tel" autocomplete="tel" placeholder="077 123 4567" value="${p.phone}"></label>
      <label class="inline"><input name="notif" type="checkbox" ${p.notifications_enabled ? 'checked' : ''}> Show in-app reminders for pending recharges</label>
      <button class="btn primary" type="submit">Save profile</button></form></section>
    <a class="card row-link" href="#/recipients"><span class="activity-mark">${icon('users', 20)}</span><span class="row-copy"><strong>Saved recipients</strong><br><small>Your favourite recharge numbers</small></span>${icon('chevron-right', 18)}</a>
    <a class="card row-link" href="#/history"><span class="activity-mark">${icon('receipt', 20)}</span><span class="row-copy"><strong>Transaction activity</strong><br><small>Review your airtime records</small></span>${icon('chevron-right', 18)}</a>
    <a class="card row-link" href="#/settings"><span class="activity-mark">${icon('settings', 20)}</span><span class="row-copy"><strong>Settings</strong><br><small>SIM preference, PIN privacy${p.role === 'admin' ? ', network codes' : ''}</small></span>${icon('chevron-right', 18)}</a>
    <a class="card row-link" href="#/services"><span class="activity-mark">${icon('signal', 20)}</span><span class="row-copy"><strong>Network services</strong><br><small>Balances, bundles and more</small></span>${icon('chevron-right', 18)}</a>
    <button id="out" class="btn ghost" type="button">${icon('user', 18)}Sign out</button>`, { active: '#/profile' });

  $('#out', main).onclick = () => sb.auth.signOut();
  $('#f', main).onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target), err = $('#err', main), btn = $('button[type=submit]', main);
    const raw = String(f.get('p')).trim(), phone = raw ? normalizeZwPhone(raw) : '';
    if (raw && !phone) return show(err, 'Enter a valid Zimbabwe mobile number, such as 0771234567.');
    btn.disabled = true;
    const patch = { full_name: String(f.get('n')).trim().slice(0, 60), phone, notifications_enabled: !!f.get('notif') };
    const file = $('#photo', main).files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) { btn.disabled = false; return show(err, 'Photo must be under 2 MB.'); }
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
      if (!ext) { btn.disabled = false; return show(err, 'Use a JPG, PNG or WebP photo.'); }
      const path = `${p.id}/avatar-${Date.now()}.${ext}`;
      const up = await sb.storage.from('avatars').upload(path, file, { contentType: file.type });
      if (up.error) { btn.disabled = false; return show(err, 'Photo upload failed.'); }
      if (p.avatar_path) sb.storage.from('avatars').remove([p.avatar_path]);
      patch.avatar_path = path;
    }
    const { error } = await sb.from('profiles').update(patch).eq('id', p.id);
    if (error) { btn.disabled = false; return show(err, 'Could not save your profile.'); }
    view(null, null, null, true);
  };
}
