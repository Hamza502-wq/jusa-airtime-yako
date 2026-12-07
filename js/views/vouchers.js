import { sb, call, getProfile } from '../supabase.js';
import { page, show, go, onLeave, $, $$ } from '../ui.js';
import { html, icon, fmtDate, statusBadge } from '../util.js';

const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = TESS; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
}
function extractPin(text) {
  let best = '';
  text.split(/\r?\n/).forEach((line) => {
    if (/\b(SN|BN|S\/N|SERIAL|BATCH)\b/i.test(line)) return;
    (line.match(/\d[\d\s-]{8,}\d/g) || []).forEach((g) => { const d = g.replace(/\D/g, ''); if (d.length >= 10 && d.length <= 30 && d.length > best.length) best = d; });
  });
  return best;
}
async function sha256Hex(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function scan() {
  const p = await getProfile();
  const { data } = await sb.from('networks').select('id,network_name,pin_length,is_active,ussd_template').order('id');
  const usable = (data || []).filter((n) => n.is_active && n.ussd_template.includes('{PIN}'));
  const main = page('Scan Voucher', html`
    <div class="cam"><video id="video" playsinline muted autoplay></video><div class="guide"></div><div id="camMsg" class="cam-msg">Starting camera…</div></div>
    <div class="two"><button id="torch" class="btn ghost" type="button" hidden>${icon('flashlight')}Flashlight</button><button id="rescan" class="btn ghost" type="button">${icon('refresh')}Rescan</button></div>
    <p class="muted center">Point the camera at the scratched PIN. Hold steady.</p>
    <section class="card"><h3>Camera not reading the PIN?</h3>
      <p class="muted small">Enter the voucher PIN here instead. It stays in your browser; the server receives only a one-way fingerprint.</p>
      <label>Voucher PIN <input id="mpin" type="password" inputmode="numeric" autocomplete="off" maxlength="30" placeholder="Enter PIN digits"></label>
      <label>Network <select id="mnet"><option value="">${usable.length ? 'Choose network' : 'No networks set up'}</option>${usable.map((n) => html`<option value="${n.id}">${n.network_name}</option>`)}</select></label>
      <button id="mgo" class="btn primary" type="button">Continue to dialler</button><p id="merr" class="note err" hidden></p></section>
    <section id="found" class="card" hidden><h3>Voucher found</h3>
      <div class="row"><span class="muted">Network</span><strong id="fnet"></strong></div><div class="row"><span class="muted">PIN</span><strong id="fpin" class="mono"></strong></div>
      <div class="two"><button id="reveal" class="btn ghost" type="button">Show / hide PIN</button><button id="wrong" class="btn ghost" type="button">Not right, rescan</button></div>
      <div id="pick" hidden><p class="note warn">Choose the network printed on the voucher:</p><div id="plist" class="two"></div></div>
      <button id="go" class="btn primary" type="button">Recharge now</button><p id="ferr" class="note err" hidden></p></section>`, { active: '#/scan' });

  const video = $('#video', main), camMsg = $('#camMsg', main), found = $('#found', main);
  let stream = null, timer = null, busy = false, worker = null, last = '', cur = null;
  const stop = () => { clearInterval(timer); timer = null; if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; if (worker) { worker.terminate().catch(() => {}); worker = null; } };
  onLeave(stop);

  async function begin() {
    found.hidden = true; last = ''; cur = null;
    if (!navigator.mediaDevices?.getUserMedia) { camMsg.textContent = 'Camera unavailable. Enter the PIN below.'; return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video.srcObject = stream; camMsg.textContent = 'Loading text reader…';
      const track = stream.getVideoTracks()[0], caps = track.getCapabilities ? track.getCapabilities() : {};
      if (caps.torch) { const tb = $('#torch', main); tb.hidden = false; let on = false; tb.onclick = () => { on = !on; track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); }; }
      await loadTesseract(); worker = await Tesseract.createWorker('eng');
      camMsg.textContent = 'Scanning…'; timer = setInterval(tick, 800);
    } catch (e) { camMsg.textContent = 'Camera or reader unavailable. Enter the PIN below.'; }
  }
  async function tick() {
    if (busy || !worker || !video.videoWidth) return; busy = true;
    try {
      const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0);
      const pin = extractPin((await worker.recognize(c)).data.text || '');
      if (pin && pin === last) { stop(); showFound(pin); } else last = pin;
    } catch (e) {} busy = false;
  }
  function showFound(pin) {
    const m = usable.filter((n) => n.pin_length > 0 && n.pin_length === pin.length);
    cur = { pin, net: m.length === 1 ? m[0] : null }; found.hidden = false;
    let shown = !p?.mask_pin; const paint = () => { $('#fpin', main).textContent = shown ? pin : pin.replace(/\d(?=\d{4})/g, '•'); }; paint();
    $('#reveal', main).onclick = () => { shown = !shown; paint(); };
    $('#wrong', main).onclick = () => begin();
    const pick = $('#pick', main), list = $('#plist', main);
    if (cur.net) { $('#fnet', main).textContent = cur.net.network_name; pick.hidden = true; }
    else {
      $('#fnet', main).textContent = 'Not sure'; pick.hidden = false; list.innerHTML = '';
      usable.forEach((n) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.textContent = n.network_name; b.onclick = () => { cur.net = n; $('#fnet', main).textContent = n.network_name; pick.hidden = true; }; list.appendChild(b); });
    }
    $('#go', main).onclick = () => start(cur.pin, cur.net, $('#ferr', main), $('#go', main));
  }
  async function start(pin, net, err, btn) {
    show(err, '');
    if (!net) return show(err, 'Choose the network first.');
    if (!crypto.subtle) return show(err, 'Secure fingerprinting needs HTTPS.');
    btn.disabled = true;
    const r = await call('start-voucher', { network_id: net.id, hash: await sha256Hex(pin) });
    if (!r.ok) { show(err, r.error || 'Could not start.'); btn.disabled = false; return; }
    try { sessionStorage.setItem('jusa_pin_' + r.id, pin); } catch (e) {}
    stop(); go('#/process/' + r.id);
  }
  $('#rescan', main).onclick = () => { stop(); begin(); };
  $('#mgo', main).onclick = () => {
    const pin = $('#mpin', main).value.replace(/\D/g, ''), err = $('#merr', main);
    const net = usable.find((n) => String(n.id) === $('#mnet', main).value);
    if (pin.length < 8) return show(err, 'Enter the full PIN.');
    start(pin, net, err, $('#mgo', main));
  };
  begin();
}

export async function process(id) {
  const { data: tx } = await sb.from('transactions').select('id,status,networks(network_name,ussd_template)').eq('id', id).maybeSingle();
  if (!tx) return go('#/home');
  if (tx.status !== 'processing') return go('#/result/' + id);
  const p = await getProfile(), key = 'jusa_pin_' + id;
  let pin = null; try { pin = sessionStorage.getItem(key); } catch (e) {}
  const sim = p?.preferred_sim || 'ask', tpl = tx.networks.ussd_template, ok = pin && tpl.includes('{PIN}');
  const main = page('Recharging', html`<section class="card center"><h3>${tx.networks.network_name} recharge</h3>
    <p id="msg" class="muted">${!pin ? 'The PIN is no longer held in this browser (it is cleared after dialling). If you did not dial, mark this attempt as Failed on the next screen and rescan.' : !ok ? 'No valid USSD template. Ask an admin to fix it.' : 'Ready. Tap the button, then press Call.'}</p>
    ${ok ? html`<a id="dial" class="btn primary big" href="${'tel:' + tpl.replace('{PIN}', pin).replace(/#/g, '%23')}">${icon('phone', 21)}Tap to dial</a>` : ''}
    ${sim !== 'ask' ? html`<p class="note">Your phone may let you pick a SIM when dialling. Choose <strong>${sim === 'sim1' ? 'SIM 1' : 'SIM 2'}</strong>.</p>` : ''}
    <p class="muted small">A browser cannot run the code by itself. Tapping opens your phone's dialler with the recharge code filled in; press Call there, then read the network's reply.</p>
    <a class="btn ghost" href="#/result/${id}">I've dialled. Enter the result</a></section>`);
  const dial = $('#dial', main);
  if (dial) dial.addEventListener('click', () => {
    try { sessionStorage.removeItem(key); } catch (e) {}   // PIN removed right away so it can't be dialled twice
    $('#msg', main).textContent = 'Dialling… when the network replies, come back and enter the result. Do not dial again.';
    setTimeout(() => { dial.style.pointerEvents = 'none'; dial.style.opacity = '.5'; dial.removeAttribute('href'); }, 400);
  });
}

export async function result(id) {
  const { data: tx } = await sb.from('transactions').select('*, networks(network_name)').eq('id', id).maybeSingle();
  if (!tx) return go('#/home');
  const final = ['successful', 'failed'].includes(tx.status);
  const main = page('Result', html`<section class="card"><div class="row"><strong>${tx.networks.network_name}</strong>${statusBadge(tx.status)}</div>
    <p class="muted small">${fmtDate(tx.transaction_date)} UTC</p>
    ${final ? html`${tx.amount !== null ? html`<p>Amount: <strong>${Number(tx.amount)}</strong></p>` : ''}${tx.network_response ? html`<p class="note">${tx.network_response}</p>` : ''}<a class="btn primary" href="#/home">Done</a>`
      : html`<p>Read the network's reply on your phone, then record what happened. <strong>A recharge counts as successful only if the network confirms it.</strong></p>
        <label>Network reply / confirmation SMS <textarea id="resp" rows="3" maxlength="1000" placeholder="Paste or type the confirmation message"></textarea></label>
        <label>Amount (optional) <input id="amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="e.g. 5"></label>
        <button class="btn success" data-s="successful">Network confirmed: Successful</button><button class="btn danger" data-s="failed">Network said it failed</button><button class="btn ghost" data-s="unknown">No reply / not sure</button>
        <p class="muted small">"Not sure" is never retried automatically. Check your balance first. If the airtime did not arrive, mark it Failed from Activity, then rescan.</p><p id="err" class="note err" hidden></p>`}</section>`);
  $$('[data-s]', main).forEach((b) => b.onclick = async () => {
    $$('[data-s]', main).forEach((x) => (x.disabled = true));
    const r = await call('finish-record', { kind: 'voucher', id, status: b.dataset.s, amount: $('#amt', main).value, response: $('#resp', main).value });
    if (r.ok) return go('#/history');
    show($('#err', main), r.error || 'Could not save.'); $$('[data-s]', main).forEach((x) => (x.disabled = false));
  });
}
