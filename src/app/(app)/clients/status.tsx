import { Pill } from "@/components/ui/list";
export const STATUS_PILL = {
  ACTIVE: <Pill tone="success">Actif</Pill>, BLOCKED: <Pill tone="danger">Bloqué</Pill>, PENDING: <Pill tone="warning">À valider</Pill>,
} as const;
