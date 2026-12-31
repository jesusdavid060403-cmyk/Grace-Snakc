(() => {
  function extractClientId(rawValue) {
    const raw = String(rawValue || '').trim();
    if (!raw) return '';

    const hashMatch = raw.match(/#?client=([^&\s]+)/i);
    if (hashMatch && hashMatch[1]) {
      return decodeURIComponent(hashMatch[1]).trim();
    }

    try {
      const url = new URL(raw);
      const fromHash = new URLSearchParams(url.hash.replace(/^#/, '')).get('client');
      if (fromHash) return decodeURIComponent(fromHash).trim();
      const fromQuery = url.searchParams.get('client');
      if (fromQuery) return decodeURIComponent(fromQuery).trim();
    } catch {
      // No es URL válida; tratar como ID directo
    }

    return raw.replace(/^#?client=/i, '').trim();
  }

  function buildClientQrUrl(clientId) {
    const cleanId = encodeURIComponent(String(clientId || '').trim());
    const base = `${location.origin}${location.pathname}`;
    return `${base}#client=${cleanId}`;
  }

  function buildClientQrImageUrl(clientId, size = 260) {
    const s = Math.max(160, Math.min(500, Number(size) || 260));
    const target = buildClientQrUrl(clientId);
    return `https://api.qrserver.com/v1/create-qr-code/?size=${s}x${s}&margin=12&data=${encodeURIComponent(target)}`;
  }

  function sanitizeFilePart(text) {
    return String(text || 'cliente')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'cliente';
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function renderCleanClientQrCanvas({ clientId, clientName = '', businessName = 'GRACE Snacks', size = 320 }) {
    const qrSize = Math.max(220, Math.min(480, Number(size) || 320));
    const pad = 28;
    const headerH = 88;
    const footerH = 22;
    const width = qrSize + pad * 2;
    const height = headerH + qrSize + footerH + pad;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#fbf8f3';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, width - 20, height - 20);

    ctx.fillStyle = '#2b1b12';
    ctx.textAlign = 'center';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(businessName || 'GRACE Snacks'), width / 2, 42);

    ctx.fillStyle = '#6c584c';
    ctx.font = '500 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(clientName || 'Cliente').slice(0, 36), width / 2, 66);

    const shortId = String(clientId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8).toUpperCase();
    if (shortId) {
      ctx.font = '500 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(`ID: ${shortId}`, width / 2, 83);
    }

    const qrImg = await loadImage(buildClientQrImageUrl(clientId, qrSize));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pad - 6, headerH - 6, qrSize + 12, qrSize + 12);
    ctx.drawImage(qrImg, pad, headerH, qrSize, qrSize);

    return canvas;
  }

  async function downloadClientQrPng({ clientId, clientName = '', businessName = 'GRACE Snacks', onToast } = {}) {
    if (!clientId) {
      onToast?.('No hay ID de cliente para descargar el QR.');
      return false;
    }

    const fileName = `grace-qr-${sanitizeFilePart(clientName || clientId)}.png`;

    try {
      const canvas = await renderCleanClientQrCanvas({ clientId, clientName, businessName });
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));

      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        onToast?.('QR descargado en tus archivos.');
        return true;
      }
    } catch {
      // Fallback directo si CORS bloquea canvas
    }

    window.open(buildClientQrImageUrl(clientId, 360), '_blank', 'noopener,noreferrer');
    onToast?.('QR abierto para guardar.');
    return true;
  }

  function renderClientQrCardHtml({ clientId, clientName = '', businessName = 'GRACE Snacks' }) {
    const safeName = String(clientName || 'Cliente').replace(/[<>&"]/g, '');
    const safeBiz = String(businessName || 'GRACE Snacks').replace(/[<>&"]/g, '');
    const shortId = String(clientId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8).toUpperCase();
    const imgUrl = buildClientQrImageUrl(clientId, 240);

    return `
      <div class="grace-qr-clean" style="display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px;border-radius:16px;background:#fbf8f3;border:1px solid #e3d8cc;max-width:320px;margin:0 auto;text-align:center">
        <div style="font-weight:700;color:#2b1b12;font-size:18px">${safeBiz}</div>
        <div style="font-size:14px;color:#2b1b12;font-weight:600">${safeName}</div>
        ${shortId ? `<small style="color:#6c584c">ID: ${shortId}</small>` : ''}
        <img src="${imgUrl}" alt="QR de ${safeName}" style="width:220px;height:220px;border-radius:12px;background:#fff;padding:10px;border:1px solid #eadfd3">
        <button type="button" class="s" data-qr-download="${encodeURIComponent(String(clientId || ''))}" data-qr-name="${safeName}">
          Descargar QR (PNG)
        </button>
      </div>
    `;
  }

  function bindQrDownloadButtons(root = document, { businessName = 'GRACE Snacks', onToast } = {}) {
    root.querySelectorAll('[data-qr-download]').forEach(btn => {
      if (btn.dataset.qrBound === '1') return;
      btn.dataset.qrBound = '1';
      btn.addEventListener('click', () => {
        const clientId = decodeURIComponent(btn.dataset.qrDownload || '');
        const clientName = btn.dataset.qrName || '';
        downloadClientQrPng({ clientId, clientName, businessName, onToast });
      });
    });
  }

  function navigateToClientFromQr(rawValue, { onOpenClient, onToast } = {}) {
    const clientId = extractClientId(rawValue);
    if (!clientId) {
      onToast?.('QR no válido: no se detectó el ID del cliente.');
      return null;
    }

    try {
      sessionStorage.setItem('grace_pending_qr_client', clientId);
    } catch {}

    const nextHash = `#client=${encodeURIComponent(clientId)}`;
    if (location.hash !== nextHash) {
      history.replaceState(null, '', nextHash);
    }

    if (typeof onOpenClient === 'function') {
      onOpenClient(clientId);
    }
    return clientId;
  }

  async function openQrScannerModal({ onDetected, onToast } = {}) {
    const dlg = document.querySelector('#dlg');
    if (!dlg) return;

    let stream = null;
    let rafId = null;
    let stopped = false;

    const cleanup = () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
        stream = null;
      }
    };

    dlg.innerHTML = `
      <form id="qr-scan-form" method="dialog">
        <h3>Escanear QR del cliente</h3>
        <p><small>Apunta la cámara al QR de la tarjeta del cliente o pega el enlace/ID.</small></p>
        <div style="border-radius:10px;overflow:hidden;background:#111;margin:10px 0;aspect-ratio:4/3;display:flex;align-items:center;justify-content:center">
          <video id="qr-video" playsinline muted style="width:100%;height:100%;object-fit:cover"></video>
        </div>
        <label>Enlace o ID manual / lector USB
          <input name="raw" id="qr-manual-input" placeholder="Ej. #client=... o ID del cliente">
        </label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button type="submit">Abrir ficha</button>
          <button type="button" class="s" id="qr-cancel-btn">Cerrar</button>
        </div>
      </form>
    `;

    const video = dlg.querySelector('#qr-video');
    const manualInput = dlg.querySelector('#qr-manual-input');
    const cancelBtn = dlg.querySelector('#qr-cancel-btn');
    const form = dlg.querySelector('#qr-scan-form');

    const finishWithValue = val => {
      const clientId = extractClientId(val);
      if (!clientId) {
        onToast?.('No se pudo leer un ID de cliente válido.');
        return;
      }
      cleanup();
      dlg.close();
      onDetected?.(clientId, val);
    };

    cancelBtn.onclick = () => {
      cleanup();
      dlg.close();
    };
    dlg.addEventListener('close', cleanup, { once: true });

    form.onsubmit = e => {
      e.preventDefault();
      finishWithValue(manualInput.value);
    };

    dlg.showModal();

    const supportsCamera = Boolean(navigator.mediaDevices?.getUserMedia);
    const Detector = window.BarcodeDetector;

    if (!supportsCamera) {
      onToast?.('Este navegador no expone cámara; usa el campo manual o lector.');
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      video.srcObject = stream;
      await video.play();

      if (!Detector) {
        onToast?.('Cámara activa: si no auto-lee, pega el enlace del QR abajo.');
        return;
      }

      const detector = new Detector({ formats: ['qr_code'] });
      const scanLoop = async () => {
        if (stopped) return;
        try {
          if (video.readyState >= 2) {
            const codes = await detector.detect(video);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              finishWithValue(codes[0].rawValue);
              return;
            }
          }
        } catch {
          // Seguir intentando en el siguiente frame
        }
        rafId = requestAnimationFrame(scanLoop);
      };
      rafId = requestAnimationFrame(scanLoop);
    } catch {
      onToast?.('No se pudo abrir la cámara (revisa permisos o HTTPS).');
    }
  }

  window.graceQr = {
    extractClientId,
    buildClientQrUrl,
    buildClientQrImageUrl,
    renderCleanClientQrCanvas,
    downloadClientQrPng,
    renderClientQrCardHtml,
    bindQrDownloadButtons,
    navigateToClientFromQr,
    openQrScannerModal
  };

  window.qr = window.graceQr;
})();
