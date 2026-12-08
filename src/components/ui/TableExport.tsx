"use client";
// Export de la liste affichée (§ 5.3) : Excel (classeur lisible par Excel et LibreOffice) et PDF (impression).
export default function TableExport({ name }: { name: string }) {
  const table = (el: HTMLElement) => el.closest(".panel")?.querySelector("table");
  function excel(e: React.MouseEvent<HTMLButtonElement>) {
    const t = table(e.currentTarget);
    if (!t) return;
    const rows = [...t.querySelectorAll("tr")].map((tr) =>
      `<tr>${[...tr.querySelectorAll("th,td")].map((c) => {
        const txt = (c.textContent ?? "").replace(/[  ]/g, " ").trim();
        const num = /^-?[\d ]+(,\d+)?( F| FC| \$| €)?$/.test(txt) ? txt.replace(/[^\d,-]/g, "").replace(",", ".") : null;
        const span = (c as HTMLTableCellElement).colSpan > 1 ? ` colspan="${(c as HTMLTableCellElement).colSpan}"` : "";
        return num != null && num !== "" ? `<td${span} x:num>${num}</td>` : `<td${span}>${txt.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</td>`;
      }).join("")}</tr>`).join("");
    const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table>${rows}</table></body></html>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + html], { type: "application/vnd.ms-excel" }));
    a.download = `${name}-${new Date().toISOString().slice(0, 10)}.xls`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <span className="flex gap-1 print:hidden">
      <button type="button" onClick={excel} className="btn btn-ghost !min-h-8 !px-2.5 text-[0.84rem]">Excel</button>
      <button type="button" onClick={() => window.print()} className="btn btn-ghost !min-h-8 !px-2.5 text-[0.84rem]">PDF</button>
    </span>
  );
}
