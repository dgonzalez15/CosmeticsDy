import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
export default defineConfig([...nextVitals, ...nextTypescript, globalIgnores([".next/**", "cdk.out/**", "public/inventory/assets/**", "docs/legacy/**", "server.js", "scripts/migrate-to-pg.js"])]);
