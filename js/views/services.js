import { getProfile } from '../supabase.js';
import { page } from '../ui.js';
import { html, icon } from '../util.js';

const SERVICES = {
  Econet: [['Balance', '*121#'], ['Bundles', '*143#'], ['Mobile money', '*151#']],
  NetOne: [['Balance', '*134#'], ['Bundles', '*379#'], ['OneMoney', '*111#']],
  Telecel: [['Balance', '*122#'], ['Bundles', '*480#'], ['Main menu', '*145#'], ['Telecash', '*888#']],
};
export async function view() {
  const p = await getProfile();
  const sim = p?.preferred_sim === 'sim1' ? 'SIM 1 in your dialler' : p?.preferred_sim === 'sim2' ? 'SIM 2 in your dialler' : 'a SIM in your dialler';
  page('Network services', html`
    <section class="purchase-intro"><p class="eyebrow">USEFUL SHORTCODES</p><h2>Network services</h2><p class="muted">Balance, bundles and mobile money menus for Zimbabwe networks.</p></section>
    <div class="note warn">Tapping a code opens your phone dialler. Review it, choose ${sim}, then press Call. Websites cannot place calls or force a SIM.</div>
    ${Object.entries(SERVICES).map(([n, items]) => html`<section class="card"><div class="section-heading"><h3>${n}</h3>${icon('radio', 18)}</div>
      ${items.map(([l, c]) => html`<a class="service-row" href="tel:${c.replace('#', '%23')}"><span class="activity-mark">${icon(l === 'Balance' ? 'wallet' : 'signal', 19)}</span><span><strong>${l}</strong><br><small>${c}</small></span><b>Dial</b></a>`)}</section>`)}`);
}
