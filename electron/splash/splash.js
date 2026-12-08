// Écran de démarrage : reçoit la progression du processus principal.
const bar = document.getElementById("bar");
const status = document.getElementById("status");
window.splash?.ready();
window.splash?.onProgress(({ value, text }) => {
  bar.style.transform = `scaleX(${value})`;
  if (text) status.textContent = text;
});
