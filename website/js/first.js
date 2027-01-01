/* Runs before anything is drawn, so the page has its right shape from the first moment. */
(function () {
  var c = navigator.connection || {};
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "calm": the visitor asked for less movement, or has a very slow or expensive connection, or a very small phone
  var calm = still || c.saveData === true || /(^|-)2g$/.test(c.effectiveType || '') || navigator.deviceMemory < 1.5;
  document.documentElement.className = calm ? 'js calm' : 'js';

  // On the test website (stage.motoverify.in): say so in the tab, and ask Google to leave the page out
  if (/^stage\./.test(location.hostname)) {
    document.title = 'STAGE | ' + document.title;
    var out = document.createElement('meta');
    out.name = 'robots';
    out.content = 'noindex';
    document.head.appendChild(out);
  }

  // Should a part of the page not arrive or not work, the page takes its plain form: everything stands still
  // and can be read, and the form offers WhatsApp. The start page has four parts, the page for used cars two, a guide one (data-parts).
  var need = Number(document.documentElement.getAttribute('data-parts') || 4);
  window.addEventListener('load', function () {
    if (need && (!window.MV || window.MV.parts !== need)) document.documentElement.className = '';
  });
})();
