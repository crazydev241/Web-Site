const count = (el, to) => { const t0 = performance.now(); const step = t => { const p = Math.min(1, (t - t0) / 800); el.textContent = Math.round(to * p); if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
const load = async () => {
  const d = await (await fetch('/api/public')).json();
  count(n1, d.total); count(n2, d.distinct); count(n3, d.repeated);
  document.documentElement.style.setProperty('--rose', d.color);
  document.querySelector('[data-name]').textContent = document.title = d.name;
  if (!d.active) { f.querySelector('button').disabled = true; msg.textContent = 'Les participations sont fermées.'; }
  return d;
};
load().catch(() => { msg.textContent = 'Connexion impossible. Recharge la page.'; });
f.onsubmit = async e => {
  e.preventDefault();
  const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Envoi…';
  try {
    const body = { ...Object.fromEntries(new FormData(f)), consent: f.consent.checked };
    const r = await fetch('/api/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) { msg.textContent = (await r.json()).error; return; }
    msg.textContent = 'Participation enregistrée ! 🔥 Merci d’avoir participé.';
    f.reset();
    tampon.classList.remove('ok'); void tampon.offsetWidth; tampon.classList.add('ok');
    for (let i = 0; i < 14; i++) { const h = Object.assign(document.createElement('i'), { textContent: '❤' }); h.style.left = Math.random() * 100 + 'vw'; h.style.animationDelay = Math.random() + 's'; hearts.append(h); setTimeout(() => h.remove(), 3500); }
    const { whatsapp } = await load();
    if (whatsapp) { wa.hidden = false; wa.querySelector('a').href = whatsapp; }
  } catch { msg.textContent = 'Envoi impossible. Vérifie ta connexion.'; }
  finally { btn.disabled = false; btn.textContent = 'Participer'; }
};
// le détective suit le pointeur et le doigt
addEventListener('pointermove', e => {
  const r = document.querySelector('.hero').getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1;
  yeux.style.transform = `translate(${6 * dx / d}px, ${6 * dy / d}px)`;
});