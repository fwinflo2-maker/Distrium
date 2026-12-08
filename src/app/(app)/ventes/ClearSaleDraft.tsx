"use client";
import { useEffect } from "react";
import { clearSaleDrafts } from "./saleDraft";

/** Posé sur les écrans qui suivent un enregistrement : la copie locale n'a plus lieu d'être. */
export default function ClearSaleDraft() {
  useEffect(clearSaleDrafts, []);
  return null;
}
