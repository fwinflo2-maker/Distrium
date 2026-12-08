"use client";
/** Liste déroulante de filtre : applique le filtre dès le choix. */
export default function AutoSubmit({ name, label, value, options, allLabel }: { name: string; label: string; value: string; options: { value: string; label: string }[]; allLabel?: string }) {
  return (
    <select name={name} defaultValue={value} aria-label={label} onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="input !min-h-10 !w-auto appearance-none pr-9 text-[0.92rem] bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22><path d=%22M4 6l4 4 4-4%22 fill=%22none%22 stroke=%22%2366706b%22 stroke-width=%221.6%22/></svg>')] bg-[length:16px] bg-[right_0.7rem_center] bg-no-repeat">
      <option value="">{allLabel ?? `${label} : tous`}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
