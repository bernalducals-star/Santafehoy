/* Shared install and footer behavior; no tracking, no push notifications. */
(() => {
  'use strict';
  function updateYear() {
    const year = new Intl.DateTimeFormat('es-AR', { year:'numeric', timeZone:'America/Argentina/Buenos_Aires' }).format(new Date());
    document.querySelectorAll('[data-sfh-year]').forEach(el => { el.textContent = year; });
  }
  updateYear();
  window.addEventListener('pageshow', updateYear);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updateYear(); });
  if (document.querySelector('[data-sfh-year]')) window.setInterval(updateYear, 60000);

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // The regular website stays fully usable if installation isn't supported.
    });
  }
  const button = document.getElementById('sfh-install-button');
  const help = document.getElementById('sfh-install-help');
  if (!button || !help) return;
  const media = window.matchMedia('(display-mode: standalone)');
  let deferred = null;
  let installed = false;
  function sync() {
    const inApp = installed || media.matches || navigator.standalone === true;
    button.hidden = inApp;
    if (inApp) {
      help.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferred = event;
    sync();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    sync();
  });
  if (media.addEventListener) media.addEventListener('change', sync);
  else if (media.addListener) media.addListener(sync);
  function showHelp() {
    help.hidden = !help.hidden;
    button.setAttribute('aria-expanded', String(!help.hidden));
  }
  button.addEventListener('click', async () => {
    if (!deferred) return showHelp();
    const prompt = deferred;
    deferred = null;
    button.disabled = true;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice && choice.outcome === 'accepted') { installed = true; sync(); }
    } catch { showHelp(); }
    finally { button.disabled = false; }
  });
  sync();
})();
