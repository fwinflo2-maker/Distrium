// Pont sécurisé entre l'interface (lien de référence) et la coquille.
const { contextBridge, ipcRenderer } = require("electron");

const isSplash = process.argv.includes("--distrium-splash");

if (isSplash) {
  contextBridge.exposeInMainWorld("splash", {
    onProgress: (cb) => ipcRenderer.on("splash:progress", (_e, p) => cb(p)),
    ready: () => ipcRenderer.send("splash:ready"),
  });
} else {
  contextBridge.exposeInMainWorld("distrium", {
    isDesktop: true,
    info: () => ipcRenderer.invoke("app:info"),
    retry: () => ipcRenderer.invoke("app:retry"),
    printers: () => ipcRenderer.invoke("print:list"),
    /** Impression silencieuse : { html, format: "80mm" | "A4" | "A5", printer?, copies? } */
    print: (job) => ipcRenderer.invoke("print:html", job),
  });

  // Bandeau « Connexion perdue » posé par-dessus la page SANS la recharger :
  // la vente en cours de saisie reste intacte (critère A21).
  window.addEventListener("DOMContentLoaded", () => {
    if (location.protocol === "file:") return;
    let overlay = null, timer = null, seconds = 10;

    const show = () => {
      if (overlay) return;
      overlay = document.createElement("div");
      overlay.setAttribute("role", "alert");
      overlay.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;display:flex;align-items:center;gap:14px;padding:14px 18px;border-radius:16px;background:#17201c;color:#fff;font:500 15px 'Geist Variable','Geist','Segoe UI',sans-serif;box-shadow:0 12px 30px -10px rgba(0,0,0,.5)";
      overlay.innerHTML = '<span style="width:8px;height:8px;border-radius:50%;background:#f97066"></span><span id="dst-msg"></span><button id="dst-retry" style="border:0;border-radius:8px;min-height:40px;padding:0 14px;background:#155238;color:#fff;font-weight:600;cursor:pointer">Réessayer</button>';
      document.body.appendChild(overlay);
      overlay.querySelector("#dst-retry").addEventListener("click", check);
      seconds = 10;
      tick();
      timer = setInterval(tick, 1000);
    };
    const hide = () => {
      clearInterval(timer);
      overlay?.remove();
      overlay = null;
    };
    const tick = () => {
      const m = overlay?.querySelector("#dst-msg");
      if (m) m.textContent = `Connexion perdue, nouvelle tentative dans ${seconds} s. Votre saisie est conservée.`;
      if (--seconds < 0) { seconds = 10; check(); }
    };
    const check = async () => ((await ipcRenderer.invoke("app:health")) ? hide() : show());

    window.addEventListener("offline", show);
    window.addEventListener("online", check);
    // veille légère : détecte aussi un serveur injoignable avec une connexion locale active
    setInterval(() => { if (!overlay) check(); }, 30000);
  });
}
