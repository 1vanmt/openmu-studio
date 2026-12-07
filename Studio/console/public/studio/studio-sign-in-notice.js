// Studio sign-in uses its own page; OpenMU can be connected inline or from its page.
export function studioSignInNotice(status, hostname, t) {
  if (status !== 401 && status !== 428) return '';
  const openMu = status === 428;
  const host = hostname === 'localhost' ? 'localhost' : '127.0.0.1';
  const url = openMu ? 'http://' + host + ':8090/login?returnUrl=servers' : '/studio/';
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
    try {
      const response = await fetch('/api/openmu-sign-in', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({username: form.elements.username.value, password: form.elements.password.value})});
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { if (result) result.textContent = body.error ?? (english ? 'OpenMU did not accept the sign-in.' : 'OpenMU no aceptó el acceso.'); return; }
      if (result) result.textContent = english ? 'OpenMU connected.' : 'OpenMU conectado.';
      notice.querySelector('[data-studio-recheck]')?.click();
    } catch {
      if (result) result.textContent = english ? 'Studio did not answer. Try again.' : 'Studio no respondió. Vuelve a intentar.';
    } finally {
      form.elements.password.value = '';
      if (button) button.disabled = false;
    }
  });
}
