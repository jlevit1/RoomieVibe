// Lets a page that sends the user to the wallet (boost, deposit, rent bill) bring them back after the top-up.
// The return target travels to /wallet as router state, then waits in sessionStorage while the tab is on VNPay.
const KEY = 'topupReturn';

function safePath(path) {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') ? path : null;
}

/** Router state for <Link to="/wallet" state={...}>: where to come back to, the button text, the amount still missing. */
export function walletState(returnTo, label, missingAmount) {
  return { returnTo, returnLabel: label, missingAmount };
}

/** The return target passed to the wallet page, or null when the wallet was opened directly. */
export function readReturn(state) {
  const to = safePath(state?.returnTo);
  return to ? { to, label: state.returnLabel } : null;
}

export function rememberReturn(target) {
  try {
    if (target) sessionStorage.setItem(KEY, JSON.stringify(target));
    else sessionStorage.removeItem(KEY);
  } catch {
    // storage blocked: the result page just offers the wallet link
  }
}

export function savedReturn() {
  try {
    const target = JSON.parse(sessionStorage.getItem(KEY));
    return target && safePath(target.to) ? target : null;
  } catch {
    return null;
  }
}
