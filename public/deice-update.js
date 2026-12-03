(() => {
  const banner = document.querySelector('.deice-update');
  const message = document.getElementById('deiceUpdateText');
  const time = document.getElementById('deiceUpdateTime');
  const overview = document.getElementById('home');
  if (!banner || !message || !time || !overview) return;
  let update, expires, activeRequest;
  function render() {
    clearTimeout(expires);
    const now = Date.now();
    if (update && update.expiresAt <= now) update = undefined;
    const show = !!update && !overview.hidden;
    banner.hidden = !show;
    if (!show) {
      message.textContent = '';
      time.textContent = '';
      time.removeAttribute('datetime');
    } else {
      const when = new Date(update.publishedAt);
      if (message.textContent !== update.text) message.textContent = update.text;
      time.dateTime = when.toISOString();
      time.textContent = when.toLocaleString([], {
        month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
      });
    }
    if (update) expires = setTimeout(render, Math.max(0, update.expiresAt - now));
  }
  async function check() {
    if (document.hidden || overview.hidden || activeRequest) return;
    activeRequest = true;
    try {
      const response = await fetch('/api/deice-update', {cache: 'no-store', signal: AbortSignal.timeout(8000)});
      const data = response.status === 200 ? await response.json() : null;
      update = data && typeof data.text === 'string' &&
        Number.isFinite(data.publishedAt) && Number.isFinite(data.expiresAt) &&
        data.expiresAt > Date.now() ? data : undefined;
    } catch { update = undefined; }
    finally { activeRequest = false; render(); }
  }
  new MutationObserver(() => { render(); void check(); }).observe(overview, {attributeFilter: ['hidden']});
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
  setInterval(check, 60_000);
  void check();
})();
