// Frontend logic for the product catalog app.

const API_BASE = '/api/products';

// Elements
const productForm = document.getElementById('product-form');
const productList = document.getElementById('product-list');
const formTitle = document.getElementById('form-title');
const cancelBtn = document.getElementById('cancel-btn');

// Load products on page load
document.addEventListener('DOMContentLoaded', loadProducts);

/**
 * Fetch all products from the server and render them in the table.
 */
async function loadProducts() {
  try {
    const res = await fetch(API_BASE);
    const products = await res.json();
    renderProducts(products);
  } catch (err) {
    console.error('Error loading products:', err);
  }
}

/**
 * Render the given list of products into the table body.
 * @param {Array} products
 */
function renderProducts(products) {
  productList.innerHTML = '';
  products.forEach((product) => {
    const tr = document.createElement('tr');
    // Image cell
    const imgTd = document.createElement('td');
    imgTd.classList.add('image-cell');
    if (product.image) {
      const img = document.createElement('img');
      img.src = product.image;
      img.alt = product.name;
      imgTd.appendChild(img);
    }
    // Name cell
    const nameTd = document.createElement('td');
    nameTd.textContent = product.name;
    // Category cell
    const categoryTd = document.createElement('td');
    categoryTd.textContent = product.category;
    // Price cell
    const priceTd = document.createElement('td');
    priceTd.textContent = product.price != null ? `$${parseFloat(product.price).toFixed(2)}` : '';
    // Actions cell
    const actionsTd = document.createElement('td');
    actionsTd.classList.add('row-actions');
    // View button
    const viewBtn = document.createElement('button');
    viewBtn.classList.add('view');
    viewBtn.textContent = 'Ver';
    viewBtn.addEventListener('click', () => {
      window.open(`/product/${product.id}`, '_blank');
    });
    actionsTd.appendChild(viewBtn);
    // Edit button
    const editBtn = document.createElement('button');
    editBtn.classList.add('edit');
    editBtn.textContent = 'Editar';
    editBtn.addEventListener('click', () => editProduct(product));
    actionsTd.appendChild(editBtn);
    // Delete button
    const deleteBtn = document.createElement('button');
    deleteBtn.classList.add('delete');
    deleteBtn.textContent = 'Eliminar';
    deleteBtn.addEventListener('click', () => deleteProduct(product.id));
    actionsTd.appendChild(deleteBtn);
    // Assemble row
    tr.appendChild(imgTd);
    tr.appendChild(nameTd);
    tr.appendChild(categoryTd);
    tr.appendChild(priceTd);
    tr.appendChild(actionsTd);
    productList.appendChild(tr);
  });
}

/**
 * Handle form submission to create or update a product.
 * @param {Event} event
 */
productForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = document.getElementById('product-id').value;
  const name = document.getElementById('name').value.trim();
  const description = document.getElementById('description').value.trim();
  const price = parseFloat(document.getElementById('price').value);
  const category = document.getElementById('category').value.trim();
  const image = document.getElementById('image').value.trim();
  const payload = { name, description, price, category, image };
  try {
    if (id) {
      // Update existing product
      const res = await fetch(`${API_BASE}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include' // Include auth credentials
      });
      if (!res.ok) throw new Error('No se pudo actualizar');
    } else {
      // Create new product
      const res = await fetch(API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include' // Include auth credentials
      });
      if (!res.ok) throw new Error('No se pudo crear');
    }
    clearForm();
    await loadProducts();
  } catch (err) {
    console.error(err);
    alert('Ocurrió un error al guardar el producto');
  }
});

/**
 * Populate the form with the selected product's details to edit it.
 * @param {Object} product
 */
function editProduct(product) {
  formTitle.textContent = 'Editar producto';
  document.getElementById('product-id').value = product.id;
  document.getElementById('name').value = product.name;
  document.getElementById('description').value = product.description;
  document.getElementById('price').value = product.price;
  document.getElementById('category').value = product.category;
  document.getElementById('image').value = product.image;
  // Scroll to form
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Delete a product by its ID.
 * @param {string} id
 */
async function deleteProduct(id) {
  if (!confirm('¿Estás seguro de que deseas eliminar este producto?')) return;
  try {
    const res = await fetch(`${API_BASE}/${id}`, { 
      method: 'DELETE',
      credentials: 'include' // Include auth credentials
    });
    if (!res.ok && res.status !== 204) throw new Error('Error al eliminar');
    await loadProducts();
  } catch (err) {
    console.error(err);
    alert('No se pudo eliminar el producto');
  }
}

/**
 * Clear the form and reset to the add state.
 */
function clearForm() {
  formTitle.textContent = 'Agregar producto';
  document.getElementById('product-id').value = '';
  productForm.reset();
}

// Cancel button resets the form
cancelBtn.addEventListener('click', clearForm);