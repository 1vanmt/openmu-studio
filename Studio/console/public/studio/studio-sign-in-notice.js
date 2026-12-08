// Studio sign-in uses its own page; OpenMU can be connected inline or from its page.
export function studioSignInNotice(status, hostname, t, port = globalThis.studioOpenMu?.port ?? 8090) {
  if (status !== 401 && status !== 428) return '';
  const openMu = status === 428;
  const host = hostname === 'localhost' ? 'localhost' : '127.0.0.1';
  const url = openMu ? 'http://' + host + ':' + port + '/login?returnUrl=servers' : '/studio/';
  const title = openMu ? t('Conecta tu sesión de OpenMU', 'Connect your OpenMU session') : t('Inicia sesión en Studio', 'Sign in to Studio');
  const instructions = openMu
    ? t('Entra como Administrator en la otra pestaña. Luego vuelve aquí y pulsa Comprobar acceso.', 'Sign in as Administrator in the other tab. Then return here and select Check access.')
    : t('Entra en la otra pestaña. Luego vuelve aquí y pulsa Comprobar acceso.', 'Sign in in the other tab. Then return here and select Check access.');
  const label = openMu ? t('Entrar en OpenMU', 'Sign in to OpenMU') : t('Entrar en Studio', 'Sign in to Studio');
  const help = openMu ? '<small>' + t('Si el formulario se queda cargando, abre Studio y OpenMU en el mismo navegador de escritorio, por ejemplo Edge.', 'If the form stays on the loading screen, open Studio and OpenMU in the same desktop browser, such as Edge.') + '</small>' : '';
  if (openMu) {
    // Sign in to OpenMU without leaving Studio; the separate page stays as a fallback (e.g. two-factor users).
    return '<section class="studio-sign-in-notice studio-openmu-sign-in" aria-labelledby="studio-sign-in-title">'
      + '<div aria-live="polite"><h2 id="studio-sign-in-title">' + title + '</h2><p>' + t('Escribe tu usuario Administrator de OpenMU. Studio lo usa una vez para abrir la sesión y no lo guarda.', 'Enter your OpenMU Administrator user. Studio uses it once to open the session and does not store it.') + '</p>'
      + '<form class="studio-openmu-form" data-openmu-sign-in><label>' + t('Usuario', 'User') + '<input name="username" autocomplete="username" required maxlength="100"></label>'
      + '<label>' + t('Contraseña', 'Password') + '<input name="password" type="password" autocomplete="current-password" required maxlength="512"></label>'
      + '<button class="button primary" type="submit">' + t('Conectar OpenMU', 'Connect OpenMU') + '</button></form>'
      + '<p class="studio-openmu-result" role="status" data-openmu-result></p></div>'
      + '<div class="studio-sign-in-actions"><a class="button" href="' + url + '" target="_blank" rel="noopener">' + t('Usar la página de OpenMU', 'Use the OpenMU page') + ' ↗</a>'
      + '<button class="button" type="button" data-studio-recheck>' + t('Comprobar acceso', 'Check access') + '</button></div></section>';
  }
  return '<section class="studio-sign-in-notice" aria-labelledby="studio-sign-in-title">'
    + '<div aria-live="polite"><h2 id="studio-sign-in-title">' + title + '</h2><p>' + instructions + '</p>' + help + '</div>'
    + '<div class="studio-sign-in-actions"><a class="button primary" href="' + url + '" target="_blank" rel="noopener">' + label + ' ↗</a>'
    + '<button class="button" type="button" data-studio-recheck>' + t('Comprobar acceso', 'Check access') + '</button></div></section>';
}

// One document-level handler serves every page that shows the notice. On success it presses the
// notice's own "Check access" button, so each page re-reads with the new session as it already does.
if (typeof document !== 'undefined' && !globalThis.__studioOpenMuSignIn) {
  globalThis.__studioOpenMuSignIn = true;
  document.addEventListener('submit', async event => {
    const form = event.target.closest?.('[data-openmu-sign-in]');
    if (!form) return;
    event.preventDefault();
    const notice = form.closest('.studio-sign-in-notice'), result = notice?.querySelector('[data-openmu-result]'), button = form.querySelector('button[type=submit]');
    const english = document.documentElement.lang === 'en';
    if (button) button.disabled = true;
    if (result) result.textContent = english ? 'Connecting…' : 'Conectando…';
    let askCode = false;
    try {
      const code = form.elements.code?.value.trim();
      const request = {username: form.elements.username.value, password: form.elements.password.value, ...(code ? {code, recovery: form.elements.recovery?.checked === true} : {})};
      const response = await fetch('/api/openmu-sign-in', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(request)});
      const body = await response.json().catch(() => ({}));
      if (response.status === 401 && body.code === 'sessionEnded') { location.assign('/studio/'); return; }
      if (!response.ok) {
        askCode = body.status === 'twoFactorCode' || body.status === 'twoFactorInvalid';
        if (askCode) addSecondFactorFields(form, english);
        if (result) result.textContent = secondFactorText(body.status, english) ?? body.error ?? (english ? 'OpenMU did not accept the sign-in.' : 'OpenMU no aceptó el acceso.');
        return;
      }
      if (result) result.textContent = english ? 'OpenMU connected.' : 'OpenMU conectado.';
      if (notice.closest('.studio-openmu-card')) openMuConnected();
      else { openMuState.connected = true; hideOpenMuCard(); notice.querySelector('[data-studio-recheck]')?.click(); }
    } catch {
      if (result) result.textContent = english ? 'Studio did not answer. Try again.' : 'Studio no respondió. Vuelve a intentar.';
    } finally {
      // The password waits only while OpenMU asks for the second factor of the same sign-in.
      if (!askCode) { form.elements.password.value = ''; form.querySelector('[data-second-factor]')?.remove(); }
      else if (form.elements.code) { form.elements.code.value = ''; form.elements.code.focus(); }
      if (button) button.disabled = false;
    }
  });
}
function secondFactorText(status, english) {
  if (status === 'twoFactorCode') return english ? 'Enter the code from your authenticator app (or a recovery code).' : 'Escribe el código de tu app de autenticación (o un código de recuperación).';
  if (status === 'twoFactorInvalid') return english ? 'OpenMU did not accept that code. Enter the current code from your authenticator app.' : 'OpenMU no aceptó ese código. Escribe el código actual de tu app de autenticación.';
  if (status === 'twoFactorSetup') return english ? 'OpenMU requires two-factor authentication and your user has not set it up yet: set it up on the OpenMU page.' : 'OpenMU exige doble factor y tu usuario todavía no lo tiene: configúralo desde la página de OpenMU.';
  return null;
}
function addSecondFactorFields(form, english) {
  if (form.querySelector('[data-second-factor]')) return;
  const fields = document.createElement('div');
  fields.dataset.secondFactor = '';
  fields.innerHTML = '<label>' + (english ? 'Two-factor code' : 'Código de doble factor') + '<input name="code" autocomplete="one-time-code" required maxlength="40"></label>'
    + '<label class="studio-openmu-check"><input name="recovery" type="checkbox"> ' + (english ? 'Use a recovery code' : 'Usar un código de recuperación') + '</label>';
  form.querySelector('button[type=submit]')?.before(fields);
}

// One OpenMU prompt for the whole app. Each page re-renders its own area, so the card lives on
// <body>, outside it, and stays while the admin works. Links that would send the admin to the
// OpenMU sign-in page open this card instead, and actions that need OpenMU ask before the form.
const openMuState = globalThis.studioOpenMu ??= {connected: null, port: 8090, prompt() {}};
let openMuCard = null, openMuWatching = false;
const cardText = (es, en) => document.documentElement.lang === 'en' ? en : es;
function hideOpenMuCard() { openMuCard?.remove(); openMuCard = null; }
function showOpenMuCard({expanded = true, focus = false, reason = ''} = {}) {
  if (typeof document === 'undefined' || !document.body) return;
  if (!openMuCard) {
    openMuCard = document.createElement('aside');
    openMuCard.className = 'studio-openmu-card';
    document.body.append(openMuCard);
  }
  openMuCard.setAttribute('aria-label', cardText('Sesión de OpenMU', 'OpenMU session'));
  openMuCard.dataset.expanded = String(expanded);
  openMuCard.innerHTML = expanded
    ? '<button type="button" class="studio-openmu-card-close" data-openmu-card-collapse aria-label="' + cardText('Más tarde', 'Later') + '" title="' + cardText('Más tarde', 'Later') + '">×</button>'
      + (reason ? '<p class="studio-openmu-card-reason" role="alert">' + reason.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) + '</p>' : '')
      + studioSignInNotice(428, location.hostname, cardText, openMuState.port)
    : '<button type="button" class="studio-openmu-pill" data-openmu-card-expand><span aria-hidden="true"></span>' + cardText('OpenMU sin conectar · Conectar', 'OpenMU not connected · Connect') + '</button>';
  if (focus) openMuCard.querySelector('input[name=username]')?.focus();
}
openMuState.prompt = reason => showOpenMuCard({focus: true, reason: typeof reason === 'string' ? reason : ''});

/** Asks Studio once per page load whether the OpenMU Administrator session is open. */
export function watchOpenMuSession(port = 8090) {
  if (Number.isInteger(port) && port > 0 && port < 65536) openMuState.port = port;
  if (typeof document === 'undefined' || openMuWatching) return;
  openMuWatching = true;
  // A small pill first, so the card never covers the page; it opens when the admin needs OpenMU.
  // After a local sign-in without OpenMU, the card opens once with the reason (e.g. an old password in state/local.json).
  let notice = '';
  try { notice = sessionStorage.getItem('studioOpenMuNotice') ?? ''; sessionStorage.removeItem('studioOpenMuNotice'); } catch {}
  checkOpenMu().then(connected => { if (connected === false) showOpenMuCard(notice ? {reason: notice} : {expanded: false}); });
}
async function checkOpenMu() {
  try {
    const response = await fetch('/api/openmu-status', {cache: 'no-store'});
    const body = response.ok ? await response.json() : null;
    openMuState.connected = typeof body?.connected === 'boolean' ? body.connected : null;
  } catch { openMuState.connected = null; }
  return openMuState.connected;
}
function openMuConnected() {
  openMuState.connected = true;
  hideOpenMuCard();
  document.dispatchEvent(new CustomEvent('studio-openmu-connected'));
  // Let the page read again with the new session: its own "Check access" buttons when it has them,
  // otherwise a reload when the page is still showing an OpenMU sign-in prompt.
  const rechecks = [...document.querySelectorAll('[data-studio-recheck]')];
  if (rechecks.length) { for (const button of rechecks) button.click(); return; }
  if ([...document.querySelectorAll('a[href]')].some(isOpenMuSignInLink)) location.reload();
}
function isOpenMuSignInLink(link) {
  try { const url = new URL(link.href); return url.port === String(openMuState.port) && url.pathname === '/login' && ['127.0.0.1', 'localhost'].includes(url.hostname); }
  catch { return false; }
}
if (typeof document !== 'undefined' && !globalThis.__studioOpenMuCard) {
  globalThis.__studioOpenMuCard = true;
  document.addEventListener('click', async event => {
    const target = event.target;
    if (target.closest?.('[data-openmu-card-collapse]')) { showOpenMuCard({expanded: false}); return; }
    if (target.closest?.('[data-openmu-card-expand]')) { showOpenMuCard({focus: true}); return; }
    const recheck = target.closest?.('.studio-openmu-card [data-studio-recheck]');
    if (recheck) {
      recheck.disabled = true;
      if (await checkOpenMu()) openMuConnected();
      else if (openMuCard) { recheck.disabled = false; const result = openMuCard.querySelector('[data-openmu-result]'); if (result) result.textContent = cardText('OpenMU todavía no ve tu sesión.', 'OpenMU does not see your session yet.'); }
      return;
    }
    // Links to the OpenMU sign-in page open the card instead, so the admin never leaves Studio.
    const link = target.closest?.('a[href]');
    // Only when OpenMU is known to be disconnected, and never for "open in a new tab" clicks.
    if (link && openMuState.connected === false && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && isOpenMuSignInLink(link) && !link.closest('.studio-openmu-card')) { event.preventDefault(); showOpenMuCard({focus: true}); }
  }, true);
}
