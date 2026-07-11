import { describe, expect, it } from "vitest";
import { isValidProductId, parseCreateProductPayload, parseUpdateProductPayload } from "../lib/productValidation";

describe("product validation", () => {
  it("normaliza un producto válido", () => { const result = parseCreateProductPayload({ name: "  Serum  ", price: "12.345", image: "https://example.com/a.jpg" }); expect(result.ok).toBe(true); if (result.ok) expect(result.data).toMatchObject({ name: "Serum", price: 12.35 }); });
  it("rechaza nombres vacíos", () => expect(parseCreateProductPayload({ name: " " }).ok).toBe(false));
  it("no permite protocolos peligrosos", () => { const result = parseCreateProductPayload({ name: "Serum", image: "javascript:alert(1)" }); expect(result.ok && result.data.image).toBe(""); });
  it("requiere campos modificables", () => expect(parseUpdateProductPayload({ unexpected: true }).ok).toBe(false));
  it("valida IDs", () => { expect(isValidProductId("abc-123")).toBe(true); expect(isValidProductId("../x")).toBe(false); });
});
