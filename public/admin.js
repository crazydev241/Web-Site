let page = 0;
let data;
const api = (u, method = 'GET', body) => fetch('/api' + u, { method, headers: { 'Content-Type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) });
const day = d => new Date(d).toLocaleDateString('fr');
function table() {
  const list = data.groups.filter(g => g.id.includes(q.value.trim().toUpperCase()) && (!rep.checked || g.occurrences > 1)).sort((a, b) => b[order.value] - a[order.value]);
  const pages = Math.max(1, Math.ceil(list.length / 20)); page = Math.min(page, pages - 1);
  t.innerHTML = '<tr><th>ID<th>Fois<th>Pseudos<th>Première<th>Dernière<th></tr>' + list.slice(page * 20, page * 20 + 20).map(g => `<tr><td>${g.id}<td>${g.occurrences}<td>${g.names}<td>${day(g.first)}<td>${day(g.last)}<td><button data-id="${g.id}">Supprimer</button>`).join('');
  pg.textContent = list.length ? `Page ${page + 1} sur ${pages}` : 'Aucun résultat.';
  prev.disabled = !page; next.disabled = page >= pages - 1;
}
async function load() {
  const r = await api('/admin/stats');
  if (!r.ok) { login.hidden = false; dash.hidden = true; return; }
  data = await r.json(); login.hidden = true; dash.hidden = false;
  url.value = data.whatsapp; sname.value = data.name; color.value = data.color; actif.checked = data.active;
  sum.textContent = `Total ${data.total}, distincts ${data.distinct}, répétés ${data.repeated}, aujourd’hui ${data.today}, semaine ${data.days.reduce((n, d) => n + d.n, 0)}.`;
  const max = Math.max(1, ...data.days.map(d => d.n));
  bars.innerHTML = data.days.map(d => `<div style="height:${100 * d.n / max}%" title="${d.d}">${d.n}</div>`).join('');
  logs.innerHTML = data.log.slice().reverse().map(l => `<li>${day(l.at)} : ${l.action.replace(/</g, '&lt;')}</li>`).join('');
  table();
}
q.oninput = order.onchange = rep.onchange = () => { page = 0; table(); };
prev.onclick = () => { page--; table(); };
next.onclick = () => { page++; table(); };
lf.onsubmit = async e => { e.preventDefault(); const r = await api('/login', 'POST', Object.fromEntries(new FormData(lf))); if (r.ok) load(); else err.textContent = (await r.json()).error; };
t.onclick = async e => { const id = e.target.dataset.id; if (!id) return; if (e.target.textContent !== 'Confirmer') { e.target.textContent = 'Confirmer'; return; } await api('/admin/profile/' + id, 'DELETE'); load(); };
save.onclick = async () => { const r = await api('/admin/settings', 'PUT', { whatsapp: url.value.trim(), name: sname.value, color: color.value, active: actif.checked }); ok.textContent = r.ok ? 'Réglages enregistrés.' : (await r.json()).error; if (r.ok) load(); };
exp.onclick = async () => {
  await document.fonts.load('80px Titre');
  const [W, H] = fmt.value.split('x').map(Number);
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d');
  const text = (s, px, py, size, fill = '#17121a') => { x.fillStyle = fill; x.font = `${size}px ${size > 50 ? 'Titre' : 'Trebuchet MS'}`; x.fillText(s, px, py, W - px - 80); };
  const box = (px, py, w, h, fill) => { x.fillStyle = fill; x.fillRect(px, py, w, h); };
  box(0, 0, W, H, '#2b1250');
  const disc = (px, py, r, fill) => { x.fillStyle = fill; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };
  for (let px = 0; px <= W; px += 90) { disc(px, 0, 50, '#1d1028'); disc(px, -5, 45, '#e5383b'); }
  disc(0, H, 260, '#6c3fd1'); disc(W, H, 220, '#e5383b');
  box(66, 82, W - 112, H - 132, '#1d1028'); box(50, 66, W - 112, H - 132, '#fff4e4');
  text(data.name, 100, 178, 86, '#e5383b'); text('By CRAZY, ' + day(Date.now()), 100, 228, 34);
  [[data.total, 'participations'], [data.distinct, 'identifiants'], [data.repeated, 'répétés']].forEach(([n, l], i) => { const px = 100 + i * (W - 200) / 3; text(n, px, 330, 80, '#7b4fd6'); text(l, px, 375, 30); });
  const rows = rank.checked ? data.groups.slice(0, Math.floor((H - 560) / 70)) : [], max = rows[0]?.occurrences || 1;
  rows.forEach((g, i) => { const y = 440 + i * 70, w = (W - 480) * g.occurrences / max; text(g.id, 100, y + 36, 32); box(280, y, w, 46, '#e5383b'); text(g.occurrences, 295 + w, y + 36, 32); });
  text('Des soumissions, pas des preuves.', 100, H - 100, 28);
  Object.assign(document.createElement('a'), { download: `crazy-check-${fmt.value}.jpg`, href: c.toDataURL('image/jpeg', .92) }).click();
};
load();