import { promises as fs } from "fs";
import path from "path";

export type Product = {
  id: string;
  name: string;
  description?: string;
  price?: number;
  category?: string;
  image?: string;
};

type ProductInput = Omit<Product, "id">;

const dataDir = path.join(process.cwd(), "data");
const dataFile = path.join(dataDir, "products.json");

let pgPool: import("pg").Pool | null = null;

function isDatabaseEnabled() {
  return Boolean(process.env.DATABASE_URL);
}

async function getPgPool() {
  if (pgPool) return pgPool;
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) return null;

  const { Pool } = await import("pg");

  const needsSsl =
    process.env.PGSSL === "true" ||
    /railway\.app|neon\.tech|supabase\.co|render\.com/i.test(dbUrl);

  pgPool = new Pool(
    needsSsl
      ? { connectionString: dbUrl, ssl: { rejectUnauthorized: false } }
      : { connectionString: dbUrl }
  );

  return pgPool;
}

async function readProductsFromDb(): Promise<Product[]> {
  const pool = await getPgPool();
  if (!pool) return [];
  const res = await pool.query(
    "SELECT id, name, description, price, category, image FROM products ORDER BY name"
  );
  return res.rows as Product[];
}

async function getProductFromDb(id: string): Promise<Product | null> {
  const pool = await getPgPool();
  if (!pool) return null;
  const res = await pool.query(
    "SELECT id, name, description, price, category, image FROM products WHERE id = $1",
    [id]
  );
  return (res.rows[0] as Product | undefined) ?? null;
}

async function createProductInDb(product: Product): Promise<Product> {
  const pool = await getPgPool();
  if (!pool) return product;

  await pool.query(
    "INSERT INTO products (id, name, description, price, category, image) VALUES ($1,$2,$3,$4,$5,$6)",
    [
      product.id,
      product.name,
      product.description || "",
      typeof product.price === "number" ? product.price : 0,
      product.category || "",
      product.image || "",
    ]
  );

  return product;
}

async function updateProductInDb(id: string, patch: Partial<ProductInput>): Promise<Product | null> {
  const existing = await getProductFromDb(id);
  if (!existing) return null;

  const updated: Product = {
    ...existing,
    ...patch,
    id,
  };

  const pool = await getPgPool();
  if (!pool) return updated;

  await pool.query(
    "UPDATE products SET name = $2, description = $3, price = $4, category = $5, image = $6 WHERE id = $1",
    [
      id,
      updated.name,
      updated.description || "",
      typeof updated.price === "number" ? updated.price : 0,
      updated.category || "",
      updated.image || "",
    ]
  );

  return updated;
}

async function deleteProductFromDb(id: string): Promise<boolean> {
  const pool = await getPgPool();
  if (!pool) return false;
  const res = await pool.query("DELETE FROM products WHERE id = $1", [id]);
  return (res.rowCount ?? 0) > 0;
}

async function ensureDataFile() {
  await fs.mkdir(dataDir, { recursive: true });
  try {
    await fs.access(dataFile);
  } catch {
    await fs.writeFile(dataFile, "[]", "utf8");
  }
}

async function readProductsFromFile(): Promise<Product[]> {
  await ensureDataFile();
  const raw = await fs.readFile(dataFile, "utf8");
  try {
    const json = JSON.parse(raw);
    return Array.isArray(json) ? (json as Product[]) : [];
  } catch {
    return [];
  }
}

async function writeProductsToFile(products: Product[]): Promise<void> {
  await ensureDataFile();
  await fs.writeFile(dataFile, JSON.stringify(products, null, 2), "utf8");
}

export async function readProducts(): Promise<Product[]> {
  if (isDatabaseEnabled()) {
    try {
      return await readProductsFromDb();
    } catch {
      return await readProductsFromFile();
    }
  }

  return await readProductsFromFile();
}

export async function writeProducts(products: Product[]): Promise<void> {
  if (isDatabaseEnabled()) {
    try {
      const pool = await getPgPool();
      if (!pool) {
        await writeProductsToFile(products);
        return;
      }

      await pool.query("BEGIN");
      for (const p of products) {
        await pool.query(
          `INSERT INTO products (id, name, description, price, category, image)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, price = EXCLUDED.price, category = EXCLUDED.category, image = EXCLUDED.image`,
          [p.id, p.name, p.description || "", p.price || 0, p.category || "", p.image || ""]
        );
      }

      const ids = products.map((p) => p.id);
      if (ids.length === 0) {
        await pool.query("DELETE FROM products");
      } else {
        await pool.query("DELETE FROM products WHERE NOT (id = ANY($1))", [ids]);
      }

      await pool.query("COMMIT");
      return;
    } catch {
      try {
        await fs.writeFile(dataFile, JSON.stringify(products, null, 2), "utf8");
        return;
      } catch {
        // If both fail, throw original error to the caller
      }
    }
  }

  await writeProductsToFile(products);
}

export async function getProduct(id: string): Promise<Product | null> {
  if (isDatabaseEnabled()) {
    try {
      return await getProductFromDb(id);
    } catch {
      const products = await readProductsFromFile();
      return products.find((p) => p.id === id) ?? null;
    }
  }

  const products = await readProductsFromFile();
  return products.find((p) => p.id === id) ?? null;
}

export async function createProduct(input: ProductInput): Promise<Product> {
  const product: Product = {
    id: generateId(),
    name: input.name,
    description: input.description || "",
    price: typeof input.price === "number" ? input.price : 0,
    category: input.category || "",
    image: input.image || "",
  };

  if (isDatabaseEnabled()) {
    try {
      return await createProductInDb(product);
    } catch {
      const products = await readProductsFromFile();
      products.push(product);
      await writeProductsToFile(products);
      return product;
    }
  }

  const products = await readProductsFromFile();
  products.push(product);
  await writeProductsToFile(products);
  return product;
}

export async function updateProduct(id: string, patch: Partial<ProductInput>): Promise<Product | null> {
  if (isDatabaseEnabled()) {
    try {
      return await updateProductInDb(id, patch);
    } catch {
      const products = await readProductsFromFile();
      const index = products.findIndex((p) => p.id === id);
      if (index === -1) return null;
      const updated: Product = { ...products[index], ...patch, id };
      products[index] = updated;
      await writeProductsToFile(products);
      return updated;
    }
  }

  const products = await readProductsFromFile();
  const index = products.findIndex((p) => p.id === id);
  if (index === -1) return null;
  const updated: Product = { ...products[index], ...patch, id };
  products[index] = updated;
  await writeProductsToFile(products);
  return updated;
}

export async function deleteProduct(id: string): Promise<boolean> {
  if (isDatabaseEnabled()) {
    try {
      return await deleteProductFromDb(id);
    } catch {
      const products = await readProductsFromFile();
      const next = products.filter((p) => p.id !== id);
      const deleted = next.length !== products.length;
      if (deleted) await writeProductsToFile(next);
      return deleted;
    }
  }

  const products = await readProductsFromFile();
  const next = products.filter((p) => p.id !== id);
  const deleted = next.length !== products.length;
  if (deleted) await writeProductsToFile(next);
  return deleted;
}

export function generateId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
