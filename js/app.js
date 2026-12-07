import { sb, clearProfile } from './supabase.js';
import { page, runLeave } from './ui.js';
import { html } from './util.js';
import * as auth from './views/auth.js';
import * as home from './views/home.js';
import * as airtime from './views/airtime.js';
import * as vouchers from './views/vouchers.js';
import * as history from './views/history.js';
import * as people from './views/people.js';
import * as profile from './views/profile.js';
import * as settings from './views/settings.js';
import * as services from './views/services.js';

const routes = [
  [/^#\/home$/, home.view],
  [/^#\/airtime$/, airtime.form],
  [/^#\/airtime\/(\d+)\/process$/, airtime.process],
  [/^#\/airtime\/(\d+)\/result$/, airtime.result],
  [/^#\/scan$/, vouchers.scan],
  [/^#\/process\/(\d+)$/, vouchers.process],
  [/^#\/result\/(\d+)$/, vouchers.result],
  [/^#\/history$/, history.view],
  [/^#\/recipients$/, people.view],
  [/^#\/profile$/, profile.view],
  [/^#\/settings$/, settings.view],
  [/^#\/services$/, services.view],
];

async function render() {
  runLeave();
  const { data: { session } } = await sb.auth.getSession();
  const hash = location.hash.split('?')[0] || '#/home';
  const query = new URLSearchParams(location.hash.split('?')[1] || '');
  if (!session) return auth.view();
  if (hash === '#/login') return (location.hash = '#/home');
  for (const [re, view] of routes) {
    const m = hash.match(re);
    if (m) return view(m[1] ? Number(m[1]) : query, query, hash);
  }
  page('Not found', html`<section class="card center"><p>Page not found.</p><a class="btn primary" href="#/home">Home</a></section>`);
}

window.addEventListener('hashchange', render);
sb.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') { clearProfile(); location.hash = '#/login'; }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
