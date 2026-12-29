const KEY = 'ledger.pendingSplit';

function linkedDate() {
  const date = new URLSearchParams(window.location.search).get('split');
  return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
}

// Google sign-in returns to /ledger without the query string.
export function rememberSplitLink() {
  try {
    const date = linkedDate();
    if (date) sessionStorage.setItem(KEY, date + '/' + Date.now());
    else sessionStorage.removeItem(KEY);
  } catch { /* Storage is optional. */ }
}

export function splitDate() {
  const date = linkedDate();
  if (date) return date;
  try {
    const [saved, time] = (sessionStorage.getItem(KEY) ?? '').split('/');
    if (/^\d{4}-\d{2}-\d{2}$/.test(saved) && Date.now() - Number(time) < 600000) return saved;
  } catch { /* Storage is optional. */ }
  return undefined;
}

export function clearSplitLink() {
  try { sessionStorage.removeItem(KEY); } catch { /* Storage is optional. */ }
  const url = new URL(window.location.href);
  if (!url.searchParams.has('split')) return;
  url.searchParams.delete('split');
  window.history.replaceState(window.history.state, '', url);
}
