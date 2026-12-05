(() => {
  'use strict';
  const platforms = ['android', 'iphone'];
  const button = document.getElementById('install-button');
  const hint = document.getElementById('prompt-help');
  const status = document.getElementById('install-status');
  const ios = /iPhone|iPod|iPad/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  let availablePrompt;
  function choose() {
    const hash = location.hash.slice(1);
    const selected = platforms.includes(hash) ? hash : ios ? 'iphone' : 'android';
    for (const platform of platforms) {
      document.getElementById(platform).hidden = platform !== selected;
      const link = document.getElementById('pick-' + platform);
      if (platform === selected) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }
  function announce(message) {
    status.textContent = message;
    status.hidden = !message;
  }
  function updatePrompt() {
    button.hidden = hint.hidden = ios || installed || !availablePrompt;
  }
  choose();
  if (installed) announce('You’re already using The Frocast as a web app.');
  window.addEventListener('hashchange', choose);
  for (const platform of platforms) {
    document.getElementById('pick-' + platform).addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      history.replaceState(null, '', '#' + platform);
      choose();
    });
  }
  window.addEventListener('beforeinstallprompt', event => {
    if (ios || installed || typeof event.prompt !== 'function') return;
    event.preventDefault();
    availablePrompt = event;
    updatePrompt();
  });
  button.addEventListener('click', async () => {
    if (!availablePrompt || installed) return;
    const prompt = availablePrompt;
    availablePrompt = undefined;
    button.disabled = true;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice?.outcome === 'accepted' && !installed) {
        announce('Install confirmed. Look for The Frocast on your Home Screen.');
      }
    } catch {
      announce('The install prompt didn’t open. You can still use Chrome’s menu below.');
    } finally {
      button.disabled = false;
      updatePrompt();
    }
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    availablePrompt = undefined;
    updatePrompt();
    announce('The Frocast was installed. Find it on your Home Screen.');
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
