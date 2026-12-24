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
  d.innerHTML = `<form><h3>${title}</h3>${fields.map(([k, label, v]) => `<label>${label}<input name="${k}" value="${esc(v)}" ${k === 'password' ? 'type="password"' : ''} required></label>`).join('')}<button>Confirmar</button><button type="button" class="s">Cancelar</button></form>`;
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