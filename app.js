let user = null, tab = '', actions = {}, registering = false, busy = false, tourRunning = false;
const head = right => `<header><span><b>GRACE</b> Snacks</span><div class="head-actions">${right}</div></header>`;

function openDevModal() {
  stopTour();
  tourRunning = false;
  modal('Modo prueba (solo local)', [
    ['pin', 'PIN de prueba (1234)', ''],
    ['role', 'Entrar como (admin o client)', 'client']
  ], async f => {
    const role = String(f.role || '').trim().toLowerCase();
    if (role !== 'admin' && role !== 'client') throw new Error('Rol inválido: usa admin o client');
    client.clearCart?.();
    admin.clear?.();
    await api('devRoleSwitch', { pin: f.pin, role });
    await start();
  });
}

async function runRoleTour(area, currentUser) {
  const key = `grace-tour-seen-${currentUser.role}-${currentUser.id}`;
  if (tourRunning || sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, '1');
  tourRunning = true;
  try {
    await startTour(area.tourSteps || [], async step => {
      if (step.tab && step.tab !== tab) { tab = step.tab; admin.clear?.(); await draw(true); }
    });
  } finally { tourRunning = false; }
}

async function draw(fromTour = false) {
  if (!fromTour) { stopTour(); tourRunning = false; }
  const app = $('#app');
  if (!user) {
    app.innerHTML = head(btn('devModal', 'Modo prueba', '', 's')) + `<main><form id="auth" class="card"><h2>${registering ? 'Crea tu cuenta' : 'Ingresar'}</h2>
      ${registering ? '<input name="name" placeholder="Nombre y apellido" required>' : ''}
      <input name="phone" type="tel" placeholder="Teléfono (04121234567)" required>
      <input name="password" type="password" placeholder="Contraseña (mínimo 8)" required minlength="8">
      <button>${registering ? 'Registrarme' : 'Entrar'}</button>
      ${btn('toggle', registering ? 'Ya tengo cuenta' : 'Quiero registrarme', '', 's')}
      <p><small>¿Olvidaste tu contraseña? Pide una temporal en caja.</small></p></form></main>`;
    actions = { toggle: () => { registering = !registering; draw(); }, devModal: () => openDevModal() };
    $('#auth').onsubmit = async e => {
      e.preventDefault();
      const sub = e.submitter;
      if (sub) sub.disabled = true;
      try { await api(registering ? 'register' : 'login', Object.fromEntries(new FormData(e.target))); await start(); }
      catch (x) { toast(x.message); if (sub) sub.disabled = false; }
    };
    return;
  }

  const area = user.role === 'admin' ? admin : client;
  const v = await area.view(tab, () => draw(fromTour));
  const badges = v.badges || {};
  const muted = Boolean(v.alertsMuted);

  const navHtml = area.tabs.map(t => {
    const b = !muted && badges[t];
    const pill = b ? `<span class="nav-badge ${b.alert ? 'alert' : ''}">${esc(b.count)}</span>` : '';
    return `<button class="${t === tab ? 'on' : 's'}" data-a="tab" data-id="${t}">${t}${pill}</button>`;
  }).join('');

  const muteBtn = user.role === 'admin' ? btn('toggleAlerts', muted ? 'Activar alertas' : 'Silenciar alertas', '', 's') : '';
  app.className = user.role;
  app.innerHTML = head(muteBtn + btn('devModal', 'Cambiar rol', '', 's') + btn('logout', 'Salir', '', 's')) + `<nav>${navHtml}</nav><main>${v.html}</main>`;

  actions = {
    ...v.actions,
    devModal: () => openDevModal(),
    toggleAlerts: async () => { const r = await api('toggleAlerts'); toast(r.alertsMuted ? 'Alertas silenciadas' : 'Alertas activadas'); await draw(true); },
    tab: async t => { tab = t; admin.clear?.(); await draw(false); },
    logout: async () => { client.clearCart?.(); await api('logout'); location.reload(); }
  };
  v.bind?.();

  if (!fromTour) queueMicrotask(() => runRoleTour(area, user));
}

async function start() {
  try { user = await api('me'); tab = user.role === 'admin' ? 'Dashboard' : 'Inicio'; }
  catch { user = null; }
  await draw(false);
}

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]');
  if (!b || busy) return;
  e.preventDefault();
  busy = true;
  b.disabled = true;
  try { await actions[b.dataset.a]?.(b.dataset.id); }
  catch (x) { toast(x.message); }
  finally { busy = false; b.disabled = false; }
});

window.addEventListener('error', e => {
  const app = $('#app');
  if (app && !app.innerHTML.trim()) app.innerHTML = `<main class="card"><h3>Error al cargar</h3><p>${esc(e.message || 'Revisa la consola')}</p></main>`;
});

start();