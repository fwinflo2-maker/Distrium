import { describe, expect, it } from "vitest";
import { contactLinks, whatsappDigits } from "./contact";

describe("coordonnées publiques", () => {
  it("exige un numéro avec indicatif pays", () => {
    expect(whatsappDigits("+242 06 000 00 00")).toBe("242060000000");
    expect(whatsappDigits("00242 06-000-00-00")).toBe("242060000000");
    expect(whatsappDigits("06 000 00 00")).toBe("");
    expect(whatsappDigits("+242 abc")).toBe("");
  });
  it("choisit WhatsApp, puis l'e-mail, puis rien", () => {
    expect(contactLinks({ contactWhatsapp: "+242060000000", contactEmail: "a@b.cg" }).demo).toContain("wa.me/242060000000");
    expect(contactLinks({ contactEmail: "a@b.cg" }).demo).toContain("mailto:a@b.cg");
    expect(contactLinks({}).demo).toBeNull();
  });
});
