import { html, icon, $, $$ } from './util.js';

const app = document.getElementById('app');
const TABS = [['home', '#/home', 'Home'], ['scan', '#/scan', 'Scan'], ['phone', '#/airtime', 'Buy'], ['receipt', '#/history', 'Activity'], ['user', '#/profile', 'Profile']];

// Renders the page shell and returns the <main> element for the view to fill/bind.
export function page(title, content, { back = true, nav = true, active = '' } = {}) {
  document.title = title + ' · JUSA';
  app.innerHTML = html`
    <header class="topbar">${back ? html`<a class="back" href="#/home" id="backBtn" aria-label="Back">${icon('chevron-left', 21)}</a>` : ''}<img class="brand-mark" src="assets/jusa-logo.png" alt=""><h1>${title}</h1></header>
    <main class="wrap">${content}</main>
    ${nav ? html`<nav class="tabs" aria-label="Main navigation">${TABS.map(([i, h, l]) => html`<a href="${h}" class="${h === active ? 'active' : ''}" ${h === active ? 'aria-current="page"' : ''}>${icon(i, 21)}<span>${l}</span></a>`)}</nav>` : ''}`.s;
  const b = $('#backBtn'); if (b) b.addEventListener('click', (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } });
  window.scrollTo(0, 0);
  return $('main', app);
}
export const show = (el, msg) => { el.textContent = msg; el.hidden = !msg; };
export const go = (hash) => { location.hash = hash; };
export { $, $$ };

// Views register cleanup (e.g. stop the camera) that runs before the next route renders.
let leaveFn = null;
export const onLeave = (fn) => { leaveFn = fn; };
export const runLeave = () => { if (leaveFn) { try { leaveFn(); } catch (e) {} leaveFn = null; } };
