// Both sign-ins use the existing local authentication pages in a separate tab.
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
  return '<section class="studio-sign-in-notice" aria-labelledby="studio-sign-in-title">'
    + '<div aria-live="polite"><h2 id="studio-sign-in-title">' + title + '</h2><p>' + instructions + '</p>' + help + '</div>'
    + '<div class="studio-sign-in-actions"><a class="button primary" href="' + url + '" target="_blank" rel="noopener">' + label + ' ↗</a>'
    + '<button class="button" type="button" data-studio-recheck>' + t('Comprobar acceso', 'Check access') + '</button></div></section>';
}
