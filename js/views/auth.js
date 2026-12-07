import { sb } from '../supabase.js';
import { page, show, $ } from '../ui.js';
import { html } from '../util.js';

export function view() {
  let signup = false;
  const draw = () => {
    const main = page(signup ? 'Create account' : 'Sign in', html`
      <section class="card auth">
        <div class="auth-brand"><img src="assets/jusa-logo.png" alt="JUSA Airtime Yako logo"><h2>JUSA Airtime Yako</h2><p class="muted">Scan. Dial. Recharge.</p></div>
        <form id="f">
          ${signup ? html`<label>Your name <input name="name" type="text" maxlength="60" autocomplete="name" required></label>` : ''}
          <label>Email <input name="email" type="email" autocomplete="email" required></label>
          <label>Password <input name="password" type="password" minlength="8" autocomplete="${signup ? 'new-password' : 'current-password'}" required></label>
          <p id="msg" class="note err" hidden></p>
          <button class="btn primary" type="submit">${signup ? 'Create account' : 'Sign in'}</button>
        </form>
        <button id="sw" class="tab-switch" type="button">${signup ? 'I already have an account' : 'New here? Create an account'}</button>
      </section>`, { back: false, nav: false });
    $('#sw', main).onclick = () => { signup = !signup; draw(); };
    $('#f', main).onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target), msg = $('#msg', main), btn = $('button[type=submit]', main);
      btn.disabled = true; show(msg, '');
      let res;
      if (signup) {
        res = await sb.auth.signUp({ email: f.get('email'), password: f.get('password'), options: { data: { full_name: String(f.get('name')).trim() } } });
        if (!res.error && !res.data.session) { msg.className = 'note ok'; show(msg, 'Check your email to confirm your account, then sign in.'); btn.disabled = false; return; }
      } else {
        res = await sb.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
      }
      if (res.error) { msg.className = 'note err'; show(msg, res.error.message); btn.disabled = false; return; }
      if (location.hash === '#/home') window.dispatchEvent(new Event('hashchange')); else location.hash = '#/home';
    };
  };
  draw();
}
