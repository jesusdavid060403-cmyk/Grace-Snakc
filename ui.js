const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const money = c => '$' + (Number(c || 0) / 100).toFixed(2);
const card = (h, b, id = '') => `<section class="card"${id ? ` id="${id}"` : ''}><h3>${h}</h3>${b}</section>`;
const btn = (a, t, id = '', c = '') => `<button class="${c}" data-a="${a}" data-id="${id}">${t}</button>`;
const table = (h, rows) => rows.length
  ? `<div class="scroll"><table><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table></div>`
  : '<p>Sin registros.</p>';

function toast(t) {
  const e = $('#toast');
  if (!e) return;
  e.textContent = t;
  e.className = 'show';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { e.className = ''; }, 2800);
}

const activity = s =>
  card('Compras', table(['Fecha', 'Importe', 'Puntos', 'Estado'], s.purchases.map(p => [p.date, money(p.cents), p.points, p.voided ? 'Anulada' : 'Válida']))) +
  card('Canjes', table(['Fecha', 'Recompensa', 'Puntos'], s.redemptions.map(r => [r.date, esc(r.name), r.cost]))) +
  card('Movimientos', table(['Fecha', 'Motivo', 'Puntos'], s.moves.map(m => [m.date, esc(m.reason), m.points])));

const progress = s => {
  const lvl = s.level || { name: 'Semilla', perk: 'Acumula puntos', min: 0 };
  const pct = s.next
    ? Math.max(0, Math.min(100, ((s.spend - lvl.min) / Math.max(1, s.next.min - lvl.min)) * 100))
    : 100;
  return `<p>Nivel <b>${esc(lvl.name)}</b> · ${esc(lvl.perk)}</p><div class="bar"><i style="width:${pct}%"></i></div><small>${s.next ? `Acumula ${money(s.next.min - s.spend)} más para ${esc(s.next.name)}` : 'Nivel máximo'}</small>`;
};

function modal(title, fields, ok) {
  const d = $('#dlg');
  d.innerHTML = `<form><h3>${title}</h3>${fields.map(([k, label, v]) => `<label>${label}<input name="${k}" value="${esc(v)}" ${k === 'password' || k.toLowerCase().includes('pass') ? 'type="password"' : ''} required></label>`).join('')}<button>Confirmar</button><button type="button" class="s">Cancelar</button></form>`;
  d.querySelector('.s').onclick = () => d.close();
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter;
    if (b) b.disabled = true;
    try {
      await ok(Object.fromEntries(new FormData(e.target)));
      d.close();
      toast('Listo ✔');
    } catch (x) {
      toast(x.message);
      if (b) b.disabled = false;
    }
  };
  d.showModal();
}

let activeTourCleanup = null;
function stopTour() {
  if (activeTourCleanup) { activeTourCleanup(); activeTourCleanup = null; }
}

async function waitForSelector(selector, tries = 12) {
  if (!selector) return null;
  for (let i = 0; i < tries; i++) {
    const el = document.querySelector(selector);
    if (el) return el;
    await new Promise(r => requestAnimationFrame(r));
  }
  return null;
}

async function startTour(steps, onStepEnter) {
  stopTour();
  if (!Array.isArray(steps) || !steps.length) return;
  let idx = 0;
  let closed = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'tour-backdrop';
  const box = document.createElement('div');
  box.className = 'tour-box';
  document.body.append(backdrop, box);

  const clearHighlight = () => document.querySelectorAll('.tour-target').forEach(el => el.classList.remove('tour-target'));

  const renderStep = async () => {
    if (closed) return;
    clearHighlight();
    const step = steps[idx];
    box.innerHTML = `<div class="tour-step">Asistente · Paso ${idx + 1} de ${steps.length}</div><h4>${esc(step.title)}</h4><p>Cargando vista...</p>`;
    if (onStepEnter) await onStepEnter(step, idx);
    if (closed) return;

    const target = await waitForSelector(step.selector);
    if (target) {
      target.classList.add('tour-target');
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    box.innerHTML = `
      <div class="tour-step">Asistente · Paso ${idx + 1} de ${steps.length}</div>
      <h4>${esc(step.title)}</h4>
      <p>${esc(step.body)}</p>
      <div class="tour-actions">
        <button type="button" class="s" data-tour="skip">Salir</button>
        <div>
          ${idx > 0 ? '<button type="button" class="s" data-tour="prev">Anterior</button>' : ''}
          <button type="button" data-tour="next">${idx === steps.length - 1 ? 'Finalizar' : 'Siguiente'}</button>
        </div>
      </div>`;
  };

  const onClick = async e => {
    const act = e.target.closest('[data-tour]')?.dataset.tour;
    if (!act) return;
    if (act === 'skip') return stopTour();
    if (act === 'prev' && idx > 0) { idx--; await renderStep(); }
    if (act === 'next') {
      if (idx < steps.length - 1) { idx++; await renderStep(); }
      else { stopTour(); toast('Tutorial completado ✔'); }
    }
  };

  box.addEventListener('click', onClick);
  activeTourCleanup = () => {
    closed = true;
    clearHighlight();
    box.removeEventListener('click', onClick);
    box.remove();
    backdrop.remove();
  };

  await renderStep();
}

let user = null, tab = '', actions = {}, registering = false, busy = false, tourRunning = false;
const head = right => `<header><span><b>GRACE</b> Snacks</span><div class="head-actions">${right}</div></header>`;

function openForgotPasswordModal(defaultPhone = '') {
  stopTour();
  modal('Recuperar contraseña', [
    ['phone', 'Teléfono registrado (ej. 04121234567)', defaultPhone]
  ], async f => {
    const phone = String(f.phone || '').trim();
    if (!phone) throw new Error('Ingresa un teléfono válido');
    await api('requestPasswordReset', { phone });
    toast('Solicitud enviada. Espera que el admin apruebe tu clave temporal.');
  });
}

function openForceChangePasswordModal() {
  stopTour();
  const d = $('#dlg');
  d.innerHTML = `<form id="force-pass-form">
    <h3>Cambia tu contraseña</h3>
    <p><small>Entraste con una clave temporal. Crea tu nueva contraseña para continuar.</small></p>
    <label>Contraseña temporal actual<input name="currentPassword" type="password" required minlength="6"></label>
    <label>Nueva contraseña (mínimo 8)<input name="newPassword" type="password" required minlength="8"></label>
    <button type="submit">Guardar contraseña</button>
  </form>`;
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter;
    if (b) b.disabled = true;
    const data = Object.fromEntries(new FormData(e.target));
    try {
      const res = await api('changePassword', data);
      user = res.user || { ...user, mustChangePassword: false };
      d.close();
      toast('Contraseña actualizada ✔');
      await draw(false);
    } catch (x) {
      toast(x.message);
      if (b) b.disabled = false;
    }
  };
  d.showModal();
}

async function openResetRequestsModal() {
  stopTour();
  const d = $('#dlg');
  d.innerHTML = `<div class="modal-card">
    <h3>Solicitudes de contraseña</h3>
    <div id="reset-requests-list"><p>Cargando solicitudes...</p></div>
    <button type="button" class="s" id="close-reset-dlg">Cerrar</button>
  </div>`;
  d.querySelector('#close-reset-dlg').onclick = () => d.close();
  d.showModal();

  const listEl = d.querySelector('#reset-requests-list');
  const load = async () => {
    try {
      const rows = await api('listPasswordResetRequests');
      if (!Array.isArray(rows) || !rows.length) {
        listEl.innerHTML = '<p>No hay solicitudes pendientes.</p>';
        return;
      }
      listEl.innerHTML = rows.map(r => `
        <div class="reset-row" data-id="${esc(r.id)}" style="display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap;">
          <span><b>${esc(r.phone)}</b></span>
          <input type="text" class="temp-pass" placeholder="Clave temporal (mín. 6)" minlength="6" style="flex:1;min-width:140px;">
          <button type="button" class="btn-approve" data-req="${esc(r.id)}">Aprobar</button>
        </div>
      `).join('');

      listEl.querySelectorAll('.btn-approve').forEach(btnEl => {
        btnEl.onclick = async () => {
          const rowEl = btnEl.closest('.reset-row');
          const tempPassword = rowEl.querySelector('.temp-pass').value.trim();
          if (tempPassword.length < 6) {
            toast('Escribe una clave temporal de al menos 6 caracteres.');
            return;
          }
          btnEl.disabled = true;
          try {
            const res = await api('approvePasswordReset', {
              requestId: btnEl.dataset.req,
              tempPassword
            });
            if (navigator.clipboard?.writeText) {
              navigator.clipboard.writeText(res.tempPassword).catch(() => {});
            }
            toast(`Aprobada. Clave temporal: ${res.tempPassword}`);
            await load();
          } catch (x) {
            toast(x.message);
            btnEl.disabled = false;
          }
        };
      });
    } catch (x) {
      listEl.innerHTML = `<p>Error: ${esc(x.message)}</p>`;
    }
  };
  await load();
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
    app.innerHTML = head('') + `<main><form id="auth" class="card"><h2>${registering ? 'Crea tu cuenta' : 'Ingresar'}</h2>
      ${registering ? '<input name="name" placeholder="Nombre y apellido" required>' : ''}
      <input name="phone" type="tel" placeholder="Teléfono (04121234567)" required>
      <input name="password" type="password" placeholder="Contraseña (mínimo 8)" required minlength="8">
      <button>${registering ? 'Registrarme' : 'Entrar'}</button>
      ${btn('toggle', registering ? 'Ya tengo cuenta' : 'Quiero registrarme', '', 's')}
      <p><button type="button" class="link-btn" data-a="forgotPassword">¿Olvidaste tu contraseña? Solicitar recuperación</button></p></form></main>`;
    actions = {
      toggle: () => { registering = !registering; draw(); },
      forgotPassword: () => openForgotPasswordModal($('#auth input[name="phone"]')?.value || '')
    };
    $('#auth').onsubmit = async e => {
      e.preventDefault();
      const sub = e.submitter;
      if (sub) sub.disabled = true;
      try {
        user = await api(registering ? 'register' : 'login', Object.fromEntries(new FormData(e.target)));
        tab = user.role === 'admin' ? 'Dashboard' : 'Inicio';
        await draw(false);
        if (user.mustChangePassword) openForceChangePasswordModal();
      } catch (x) {
        toast(x.message);
        if (sub) sub.disabled = false;
      }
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

  const muteBtn = user.role === 'admin'
    ? btn('resetRequests', 'Solicitudes de clave', '', 's') + btn('toggleAlerts', muted ? 'Activar alertas' : 'Silenciar alertas', '', 's')
    : '';
  app.className = user.role;
  app.innerHTML = head(muteBtn + btn('logout', 'Salir', '', 's')) + `<nav>${navHtml}</nav><main>${v.html}</main>`;

  actions = {
    ...v.actions,
    resetRequests: () => openResetRequestsModal(),
    toggleAlerts: async () => { const r = await api('toggleAlerts'); toast(r.alertsMuted ? 'Alertas silenciadas' : 'Alertas activadas'); await draw(true); },
    tab: async t => { tab = t; admin.clear?.(); await draw(false); },
    logout: async () => { client.clearCart?.(); await api('logout'); location.reload(); }
  };
  v.bind?.();

  if (user.mustChangePassword) {
    openForceChangePasswordModal();
    return;
  }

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
