(() => {
  if (window.__graceAppLoaded) return;
  window.__graceAppLoaded = true;

  const $ = sel => document.querySelector(sel);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  let currentUser = null;
  let currentTab = '';
  let actions = {};
  let registering = false;
  let busy = false;
  let tourRunning = false;

  const head = right =>
    `<header><span><b>GRACE</b> Snacks</span><div class="head-actions">${right}</div></header>`;

  const btn = (act, label, id = '', cls = '') =>
    `<button type="button" class="${cls}" data-a="${act}" ${id ? `data-id="${esc(id)}"` : ''}>${esc(label)}</button>`;

  function showToast(msg) {
    if (typeof window.toast === 'function') {
      window.toast(msg);
      return;
    }
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('on'), 2800);
  }

  function openRecoveryModal() {
    const dlg = $('#dlg');
    if (!dlg) return;

    dlg.innerHTML = `<form method="dialog" id="recForm" class="card">
      <h3>Recuperar contraseña</h3>
      <label>Teléfono (04121234567)
        <input name="phone" type="tel" required placeholder="04121234567">
      </label>
      <label>Código de recuperación
        <input name="recoveryCode" type="text" required minlength="4" placeholder="Tu código configurado">
      </label>
      <label>Nueva contraseña (mínimo 8)
        <input name="newPassword" type="password" required minlength="8">
      </label>
      <div class="row">
        <button type="submit">Actualizar contraseña</button>
        <button type="button" class="s" id="recCancel">Cancelar</button>
      </div>
    </form>`;

    if (typeof dlg.showModal === 'function') dlg.showModal();

    $('#recCancel')?.addEventListener('click', () => dlg.close(), { once: true });

    $('#recForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const sub = e.submitter;
      if (sub) sub.disabled = true;
      try {
        await api('resetPasswordWithCode', {
          phone: fd.get('phone'),
          recoveryCode: fd.get('recoveryCode'),
          newPassword: fd.get('newPassword')
        });
        dlg.close();
        showToast('Contraseña actualizada. Ya puedes ingresar.');
      } catch (err) {
        showToast(err?.message || 'No se pudo restablecer la contraseña');
        if (sub) sub.disabled = false;
      }
    }, { once: true });
  }

  async function runRoleTour(area, userObj) {
    if (typeof window.startTour !== 'function' || !userObj) return;
    const key = `grace-tour-seen-${userObj.role}-${userObj.id}`;
    if (tourRunning || sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    tourRunning = true;
    try {
      await window.startTour(area.tourSteps || [], async step => {
        if (step.tab && step.tab !== currentTab) {
          currentTab = step.tab;
          const adminArea = window.admin || (typeof admin !== 'undefined' ? admin : null);
          adminArea?.clear?.();
          await draw(true);
        }
      });
    } finally {
      tourRunning = false;
    }
  }

  async function draw(fromTour = false) {
    if (!fromTour) {
      if (typeof window.stopTour === 'function') window.stopTour();
      tourRunning = false;
    }

    const app = $('#app');
    if (!app) return;

    if (!currentUser) {
      app.className = 'auth-view';
      app.innerHTML =
        head('') +
        `<main><form id="auth" class="card">
          <h2>${registering ? 'Crea tu cuenta' : 'Ingresar'}</h2>
          ${registering ? '<input name="name" placeholder="Nombre y apellido" required>' : ''}
          <input name="phone" type="tel" placeholder="Teléfono (04121234567)" required>
          <input name="password" type="password" placeholder="Contraseña (mínimo 8)" required minlength="8">
          <button type="submit">${registering ? 'Registrarme' : 'Entrar'}</button>
          ${btn('toggle', registering ? 'Ya tengo cuenta' : 'Quiero registrarme', '', 's')}
          ${!registering ? btn('recover', '¿Olvidaste tu contraseña? Crear nueva', '', 's') : ''}
        </form></main>`;

      actions = {
        toggle: () => {
          registering = !registering;
          draw();
        },
        recover: () => openRecoveryModal()
      };

      const form = $('#auth');
      if (form) {
        form.onsubmit = async e => {
          e.preventDefault();
          const sub = e.submitter;
          if (sub) sub.disabled = true;
          try {
            const payload = Object.fromEntries(new FormData(e.target));
            await api(registering ? 'register' : 'login', payload);
            await start();
          } catch (err) {
            showToast(err?.message || 'Error de autenticación');
            if (sub) sub.disabled = false;
          }
        };
      }
      return;
    }

    const clientArea = window.client || (typeof client !== 'undefined' ? client : null);
    const adminArea = window.admin || (typeof admin !== 'undefined' ? admin : null);
    const area = currentUser.role === 'admin' ? adminArea : clientArea;

    if (!area || typeof area.view !== 'function') {
      app.innerHTML = `<main class="card"><h3>Error al cargar</h3><p>Vista no disponible.</p></main>`;
      return;
    }

    const v = await area.view(currentTab, () => draw(fromTour));
    const badges = v?.badges || {};
    const muted = Boolean(v?.alertsMuted);
    const tabs = Array.isArray(area.tabs) ? area.tabs : [];

    if (!tabs.includes(currentTab)) {
      currentTab = currentUser.role === 'admin' ? 'Dashboard' : 'Inicio';
    }

    const navHtml = tabs.map(t => {
      const b = !muted && badges[t];
      const pill = b ? `<span class="nav-badge ${b.alert ? 'alert' : ''}">${esc(b.count)}</span>` : '';
      return `<button type="button" class="${t === currentTab ? 'on' : 's'}" data-a="tab" data-id="${esc(t)}">${esc(t)}${pill}</button>`;
    }).join('');

    const muteBtn = currentUser.role === 'admin'
      ? btn('toggleAlerts', muted ? 'Activar alertas' : 'Silenciar alertas', '', 's')
      : '';

    app.className = currentUser.role;
    app.innerHTML =
      head(muteBtn + btn('logout', 'Salir', '', 's')) +
      `<nav>${navHtml}</nav><main>${v?.html || ''}</main>`;

    actions = {
      ...(v?.actions || {}),
      toggleAlerts: async () => {
        const r = await api('toggleAlerts');
        showToast(r?.alertsMuted ? 'Alertas silenciadas' : 'Alertas activadas');
        await draw(true);
      },
      tab: async t => {
        currentTab = t;
        adminArea?.clear?.();
        await draw(false);
      },
      logout: async () => {
        clientArea?.clearCart?.();
        adminArea?.clear?.();
        await api('logout');
        currentUser = null;
        currentTab = '';
        location.reload();
      }
    };

    v?.bind?.();

    if (!fromTour) {
      queueMicrotask(() => runRoleTour(area, currentUser));
    }
  }

  async function start() {
    try {
      currentUser = await api('me');
      currentTab = currentUser?.role === 'admin' ? 'Dashboard' : 'Inicio';
    } catch {
      currentUser = null;
      currentTab = '';
    }
    await draw(false);
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]');
    if (!b || busy) return;
    const act = b.dataset.a;
    if (!actions[act]) return;
    e.preventDefault();
    busy = true;
    b.disabled = true;
    try {
      await actions[act](b.dataset.id);
    } catch (err) {
      showToast(err?.message || 'Acción no disponible');
    } finally {
      busy = false;
      b.disabled = false;
    }
  });

  window.addEventListener('unhandledrejection', e => {
    const msg = e?.reason?.message || String(e?.reason || 'Error inesperado');
    showToast(msg);
  });

  window.addEventListener('error', e => {
    const app = $('#app');
    if (app && !app.innerHTML.trim()) {
      app.innerHTML = `<main class="card"><h3>Error al cargar</h3><p>${esc(e?.message || 'Revisa la consola')}</p></main>`;
    }
  });

  window.start = start;
  window.draw = draw;
  start();
})();
