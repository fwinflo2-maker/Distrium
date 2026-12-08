"use client";
import { useActionState } from "react";
import { Submit } from "@/components/ui/form";
import type { FormState } from "@/lib/forms";
import { saveCategory } from "../actions";

type Row = { id: string; name: string; active: boolean; articles: number };

function RowForm({ row, canEdit }: { row?: Row; canEdit: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(saveCategory, {});
  const err = state.fieldErrors?.name ?? state.error;
  return (
    <form action={action} className="flex flex-wrap items-center gap-3 px-5 py-3">
      {row && <input type="hidden" name="id" value={row.id} />}
      <input name="name" defaultValue={state.values?.name ?? row?.name ?? ""} key={row?.name} aria-label="Nom de la catégorie" aria-invalid={!!err}
        placeholder={row ? undefined : "Nouvelle catégorie, ex. Bière"} disabled={!canEdit} className="input !min-h-10 max-w-xs flex-1" />
      {row ? (
        <label className="flex min-h-10 items-center gap-2 text-[0.92rem] text-ink-2">
          <input type="checkbox" name="active" defaultChecked={row.active} disabled={!canEdit} className="h-5 w-5 accent-[#155238]" /> Active
        </label>
      ) : <input type="hidden" name="active" value="on" />}
      {row && <span className="num text-[0.88rem] text-ink-3">{row.articles} article{row.articles > 1 ? "s" : ""}</span>}
      {canEdit && <Submit label={row ? "Enregistrer" : "Ajouter"} className={`btn ${row ? "btn-secondary" : "btn-primary"} !min-h-10 ml-auto`} />}
      {err && <p role="alert" className="w-full text-[0.86rem] font-medium text-danger">{err}</p>}
      {state.ok && !row && <p role="status" className="w-full text-[0.86rem] text-success">{state.ok}</p>}
    </form>
  );
}

export default function CategoryRows({ rows, canEdit }: { rows: Row[]; canEdit: boolean }) {
  return (
    <div className="panel max-w-3xl divide-y divide-line">
      {canEdit && <div className="bg-layer-2/60"><RowForm canEdit key={rows.length} /></div>}
      {rows.map((r) => <RowForm key={r.id} row={r} canEdit={canEdit} />)}
      {rows.length === 0 && <p className="px-5 py-10 text-center text-ink-3">Aucune catégorie. Ajoutez-en une ci-dessus.</p>}
    </div>
  );
}
