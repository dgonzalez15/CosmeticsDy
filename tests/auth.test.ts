import { describe, expect, it } from "vitest";
import { scryptSync } from "node:crypto";
import { verifyPassword } from "../lib/auth";

describe("admin password", () => {
  it("verifica hashes scrypt y rechaza claves incorrectas", () => { const salt = "00112233445566778899aabbccddeeff"; const encoded = `scrypt:${salt}:${scryptSync("correct horse battery staple", salt, 64).toString("hex")}`; expect(verifyPassword("correct horse battery staple", encoded)).toBe(true); expect(verifyPassword("incorrecta", encoded)).toBe(false); });
});
