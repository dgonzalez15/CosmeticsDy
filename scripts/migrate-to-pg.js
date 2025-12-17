#!/usr/bin/env node
// Script to migrate products from data/products.json to Postgres
const fs = require('fs');
const path = require('path');
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
async function main() {
  const dataPath = path.join(__dirname, '..', 'data', 'products.json');
  if (!fs.existsSync(dataPath)) {
    console.error('No products.json found to migrate');
    process.exit(1);
  }
  const products = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  for (const p of products) {
    await pool.query(
      `INSERT INTO products (id, name, description, price, category, image)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, price = EXCLUDED.price, category = EXCLUDED.category, image = EXCLUDED.image`,
      [p.id, p.name, p.description || '', p.price || 0, p.category || '', p.image || '']
    );
    console.log('Migrated', p.id);
  }
  console.log('Migration complete');
  await pool.end();
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
