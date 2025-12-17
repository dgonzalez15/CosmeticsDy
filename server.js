/*
 * Minimal REST API server for the catalog application.
 *
 * This server provides CRUD operations for a product catalog and
 * serves a small frontend from the `public` directory. It relies
 * exclusively on built‑in Node.js modules to remain self‑contained
 * and avoid external dependencies, which makes it easy to run
 * anywhere. Products are persisted to a JSON file in the data
 * directory so that changes survive server restarts.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
// Optional Postgres support
let pgPool = null;
// Railway provides DATABASE_URL automatically when you add Postgres plugin
const dbUrl = process.env.DATABASE_URL;
if (dbUrl && dbUrl.includes('railway.app')) {
  try {
    const { Pool } = require('pg');
    pgPool = new Pool({ 
      connectionString: dbUrl,
      ssl: { rejectUnauthorized: false } // Required for Railway Postgres
    });
    console.log('Postgres pool initialized with Railway database');
  } catch (e) {
    console.warn('pg not available or failed to initialize, falling back to file storage');
    pgPool = null;
  }
} else if (dbUrl) {
  try {
    const { Pool } = require('pg');
    pgPool = new Pool({ connectionString: dbUrl });
    console.log('Postgres pool initialized');
  } catch (e) {
    console.warn('pg not available or failed to initialize, falling back to file storage');
    pgPool = null;
  }
}

// Paths for public assets and data storage
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_FILE = path.join(__dirname, 'data', 'products.json');

// Ensure the data directory exists
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

// Create empty products.json if it doesn't exist (for fallback when no Postgres)
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, '[]', 'utf8');
}

/**
 * Read all products from the JSON data file or Postgres.
 * If Postgres fails, falls back to file storage.
 * @returns {Promise<Array>} products
 */
function readProducts() {
  // If pgPool is configured, try to read from Postgres
  if (pgPool) {
    return pgPool
      .query('SELECT id, name, description, price, category, image FROM products ORDER BY name')
      .then((res) => {
        console.log(`Loaded ${res.rows.length} products from Postgres`);
        return res.rows;
      })
      .catch((err) => {
        console.error('Error reading products from postgres:', err);
        console.log('Falling back to file storage...');
        // Fallback to file storage
        return readProductsFromFile();
      });
  }
  return readProductsFromFile();
}

function readProductsFromFile() {
  return new Promise((resolve) => {
    fs.readFile(DATA_FILE, 'utf8', (err, data) => {
      if (err) {
        console.log('No products file found, returning empty array');
        resolve([]);
        return;
      }
      try {
        const json = JSON.parse(data);
        resolve(Array.isArray(json) ? json : []);
      } catch (e) {
        resolve([]);
      }
    });
  });
}

/**
 * Persist the provided products array to disk.
 * @param {Array} products
 * @returns {Promise<void>}
 */
function writeProducts(products) {
  // If pgPool is configured, try to write to Postgres
  if (pgPool) {
    // Upsert each product into Postgres. This is a simple implementation and not optimized for bulk.
    const promises = products.map((p) => {
      return pgPool.query(
        `INSERT INTO products (id, name, description, price, category, image)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, price = EXCLUDED.price, category = EXCLUDED.category, image = EXCLUDED.image`,
        [p.id, p.name, p.description || '', p.price || 0, p.category || '', p.image || '']
      );
    });
    return Promise.all(promises)
      .then(() => {
        console.log(`Saved ${products.length} products to Postgres`);
      })
      .catch((err) => {
        console.error('Error writing products to postgres:', err);
        console.log('Falling back to file storage...');
        // Fallback to file storage
        return writeProductsToFile(products);
      });
  }
  return writeProductsToFile(products);
}

function writeProductsToFile(products) {
  return new Promise((resolve, reject) => {
    fs.writeFile(DATA_FILE, JSON.stringify(products, null, 2), 'utf8', (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

/**
 * Delete a product from storage by ID.
 * @param {string} id
 * @returns {Promise<boolean>} true if deleted, false if not found
 */
function deleteProduct(id) {
  // If pgPool is configured, delete from Postgres
  if (pgPool) {
    return pgPool
      .query('DELETE FROM products WHERE id = $1', [id])
      .then((res) => {
        const deleted = res.rowCount > 0;
        console.log(deleted ? `Deleted product ${id} from Postgres` : `Product ${id} not found in Postgres`);
        return deleted;
      })
      .catch((err) => {
        console.error('Error deleting product from postgres:', err);
        console.log('Falling back to file storage...');
        // Fallback to file storage
        return deleteProductFromFile(id);
      });
  }
  return deleteProductFromFile(id);
}

function deleteProductFromFile(id) {
  return readProductsFromFile().then((products) => {
    const newProducts = products.filter((p) => p.id !== id);
    const deleted = newProducts.length < products.length;
    if (deleted) {
      return writeProductsToFile(newProducts).then(() => true);
    }
    return false;
  });
}

/**
 * Generate a very simple unique identifier. This is not a RFC4122 UUID,
 * but it produces sufficiently unique identifiers for demonstration
 * purposes. It combines the current timestamp with a random suffix.
 * @returns {string}
 */
function generateId() {
  return (
    Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 10)
  );
}

/**
 * Check HTTP Basic Authentication credentials against environment variables.
 * @param {http.IncomingMessage} req
 * @returns {boolean}
 */
function checkAuth(req) {
  const adminUser = process.env.ADMIN_USERNAME || 'admin';
  const adminPass = process.env.ADMIN_PASSWORD || 'admin123';
  
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Basic ')) {
    return false;
  }
  
  const base64Credentials = authHeader.split(' ')[1];
  const credentials = Buffer.from(base64Credentials, 'base64').toString('ascii');
  const [username, password] = credentials.split(':');
  
  return username === adminUser && password === adminPass;
}

/**
 * Send 401 Unauthorized response with Basic Auth challenge.
 * @param {http.ServerResponse} res
 */
function requireAuth(res) {
  res.writeHead(401, {
    'WWW-Authenticate': 'Basic realm="Admin Area"',
    'Content-Type': 'text/plain'
  });
  res.end('Autenticación requerida');
}

/**
 * Send a JSON response with the specified status code and body.
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {Object} body
 */
function sendJson(res, statusCode, body) {
  const data = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(data);
}

/**
 * Handle incoming API requests for the product catalog. Supports
 * GET, POST, PUT and DELETE methods on the `/api/products` endpoint.
 *
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 */
async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathParts = url.pathname.split('/').filter(Boolean);
  if (pathParts[0] !== 'api' || pathParts[1] !== 'products') {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  // Preflight CORS request
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return;
  }

  // Require authentication for POST, PUT, DELETE
  if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
    if (!checkAuth(req)) {
      requireAuth(res);
      return;
    }
  }

  // Parse request body if present
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });
  req.on('end', async () => {
    // Extract product ID from URL if provided (e.g. /api/products/123)
    const id = pathParts.length > 2 ? pathParts[2] : null;
    // Parse JSON body if available
    let data;
    if (body) {
      try {
        data = JSON.parse(body);
      } catch (e) {
        sendJson(res, 400, { error: 'Invalid JSON in request body' });
        return;
      }
    }
    // Load existing products
    const products = await readProducts();
    switch (req.method) {
      case 'GET':
        // Return all products or a single product by ID
        if (id) {
          const product = products.find((p) => p.id === id);
          if (!product) {
            sendJson(res, 404, { error: 'Product not found' });
            return;
          }
          sendJson(res, 200, product);
        } else {
          sendJson(res, 200, products);
        }
        break;
      case 'POST':
        // Create a new product
        if (!data || typeof data.name !== 'string') {
          sendJson(res, 400, { error: 'Missing required fields' });
          return;
        }
        const newProduct = {
          id: generateId(),
          name: data.name,
          description: data.description || '',
          price: typeof data.price === 'number' ? data.price : 0,
          category: data.category || '',
          image: data.image || ''
        };
        products.push(newProduct);
        await writeProducts(products);
        sendJson(res, 201, newProduct);
        break;
      case 'PUT':
        // Update an existing product
        if (!id) {
          sendJson(res, 400, { error: 'Product ID required' });
          return;
        }
        const idx = products.findIndex((p) => p.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Product not found' });
          return;
        }
        // Only update provided fields
        const existing = products[idx];
        const updated = {
          ...existing,
          ...data,
          id: existing.id // maintain the original ID
        };
        products[idx] = updated;
        await writeProducts(products);
        sendJson(res, 200, updated);
        break;
      case 'DELETE':
        // Delete a product
        if (!id) {
          sendJson(res, 400, { error: 'Product ID required' });
          return;
        }
        const deleted = await deleteProduct(id);
        if (!deleted) {
          sendJson(res, 404, { error: 'Product not found' });
          return;
        }
        sendJson(res, 204, {});
        break;
      default:
        sendJson(res, 405, { error: 'Method not allowed' });
    }
  });
}

/**
 * Serve static files from the public directory. If the file is not
 * found, return `false` so that the caller knows to handle the request
 * differently.
 *
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @returns {boolean} whether a file was served
 */
function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let filePath = path.join(PUBLIC_DIR, decodeURIComponent(url.pathname));
  // Prevent directory traversal attacks
  if (!filePath.startsWith(PUBLIC_DIR)) return false;
  // If the path is a directory, append index.html
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon'
    };
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    try {
      const content = fs.readFileSync(filePath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache'
      });
      res.end(content);
      return true;
    } catch (e) {
      return false;
    }
  }
  return false;
}

// Create the HTTP server
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  
  // Proxy to Python backend for inventory API
  if (url.pathname.startsWith('/inventory-api/')) {
    const PYTHON_BACKEND = process.env.PYTHON_BACKEND_URL || 'http://localhost:8000';
    const targetPath = url.pathname.replace('/inventory-api', '');
    const targetUrl = `${PYTHON_BACKEND}${targetPath}${url.search}`;
    
    const proxyReq = http.request(targetUrl, {
      method: req.method,
      headers: req.headers
    }, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });
    
    proxyReq.on('error', (err) => {
      console.error('Proxy error:', err);
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end('Backend no disponible');
    });
    
    req.pipe(proxyReq);
    return;
  }
  
  // Route API requests
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res);
    return;
  }
  // Serve the public catalog at root or /catalog
  if (url.pathname === '/' || url.pathname === '/catalog') {
    const catalogPath = path.join(PUBLIC_DIR, 'catalog.html');
    if (fs.existsSync(catalogPath)) {
      const content = fs.readFileSync(catalogPath);
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(content);
      return;
    }
  }
  // Serve the admin page at /admin (protected)
  if (url.pathname === '/admin') {
    if (!checkAuth(req)) {
      requireAuth(res);
      return;
    }
    const adminPath = path.join(PUBLIC_DIR, 'index.html');
    const content = fs.readFileSync(adminPath);
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(content);
    return;
  }
  
  // Serve the inventory app at /inventory (protected)
  if (url.pathname === '/inventory' || url.pathname === '/inventory/') {
    if (!checkAuth(req)) {
      requireAuth(res);
      return;
    }
    const inventoryPath = path.join(PUBLIC_DIR, 'inventory', 'index.html');
    if (fs.existsSync(inventoryPath)) {
      const content = fs.readFileSync(inventoryPath);
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(content);
      return;
    }
  }
  // Serve a dynamic product page when the path matches /product/:id
  if (url.pathname.startsWith('/product/')) {
    const id = url.pathname.split('/')[2];
    // Load product data and generate HTML
    readProducts().then((products) => {
      const product = products.find((p) => p.id === id);
      if (!product) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Producto no encontrado');
        return;
      }
      const html = renderProductPage(product);
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
    });
    return;
  }
  // Otherwise try to serve a static file
  const served = serveStatic(req, res);
  if (!served) {
    // Fallback to index.html for unknown paths (SPA routing)
    const indexPath = path.join(PUBLIC_DIR, 'index.html');
    const content = fs.readFileSync(indexPath);
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(content);
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});

/**
 * Generate a styled HTML page to display a single product. The layout is
 * inspired by the Canva catalog pages: a pastel gradient background with
 * the product image on the left and details on the right, plus a price
 * badge. Inline CSS is used to keep the function self‑contained. Adjust
 * the styling here to match your desired aesthetic.
 *
 * @param {Object} product
 * @returns {string} HTML
 */
function renderProductPage(product) {
  const priceText = product.price != null ? `$${parseFloat(product.price).toFixed(2)}` : '';
  const imageTag = product.image
    ? `<img src="${product.image}" alt="${product.name}" class="product-img" />`
    : '';
  return `<!DOCTYPE html>
  <html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${product.name}</title>
    <style>
      body {
        margin: 0;
        font-family: 'Georgia', serif;
        color: #2c3e50;
        /* Pastel sky gradient */
        background: linear-gradient(180deg, #f7e6f9 0%, #e6f0fb 50%, #fef6f8 100%);
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 100vh;
      }
      .card {
        background: rgba(255,255,255,0.9);
        border-radius: 16px;
        padding: 40px;
        display: flex;
        max-width: 900px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.1);
      }
      .product-img {
        width: 280px;
        height: 280px;
        object-fit: contain;
        border-radius: 12px;
        margin-right: 40px;
        box-shadow: 0 2px 6px rgba(0,0,0,0.1);
      }
      .details {
        flex: 1;
        display: flex;
        flex-direction: column;
      }
      .title {
        font-size: 32px;
        font-weight: bold;
        margin-bottom: 10px;
      }
      .subtitle {
        font-size: 24px;
        font-style: italic;
        margin-bottom: 20px;
      }
      .description {
        font-size: 18px;
        line-height: 1.5;
        margin-bottom: 30px;
      }
      .price-badge {
        align-self: flex-start;
        background: #b299e2;
        color: white;
        border-radius: 50%;
        padding: 20px 30px;
        font-size: 20px;
        font-weight: bold;
      }
      a.back-link {
        display: inline-block;
        margin-top: 40px;
        font-size: 16px;
        color: #3498db;
        text-decoration: none;
      }
    </style>
  </head>
  <body>
    <div class="card">
      ${imageTag}
      <div class="details">
        <div class="title">${product.name}</div>
        <div class="subtitle">${product.category}</div>
        <div class="description">${product.description || ''}</div>
        <div class="price-badge">${priceText}</div>
        <a href="/" class="back-link">← Volver al catálogo</a>
      </div>
    </div>
  </body>
  </html>`;
}