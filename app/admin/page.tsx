"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";

type Product = {
  id: string;
  name: string;
  description?: string;
  price?: number;
  category?: string;
  image?: string;
};

type AdminCredentials = {
  username: string;
  password: string;
};

function toBasicAuthHeader(credentials: AdminCredentials | null) {
  if (!credentials?.username || !credentials?.password) return undefined;
  const token = btoa(`${credentials.username}:${credentials.password}`);
  return `Basic ${token}`;
}

export default function AdminPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [credentials, setCredentials] = useState<AdminCredentials>({
    username: "admin",
    password: "admin123",
  });
  const [useAuthForWrites, setUseAuthForWrites] = useState(true);

  const authHeader = useMemo(
    () => (useAuthForWrites ? toBasicAuthHeader(credentials) : undefined),
    [credentials, useAuthForWrites]
  );

  const [draft, setDraft] = useState<Omit<Product, "id">>({
    name: "",
    description: "",
    price: 0,
    category: "",
    image: "",
  });

  const [editingId, setEditingId] = useState<string | null>(null);

  const resetDraft = () => {
    setDraft({ name: "", description: "", price: 0, category: "", image: "" });
    setEditingId(null);
  };

  const loadProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/products", { cache: "no-store" });
      if (!res.ok) throw new Error(`Error al cargar productos (${res.status})`);
      const data = (await res.json()) as Product[];
      setProducts(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!draft.name.trim()) {
      setError("El nombre del producto es obligatorio.");
      return;
    }

    const payload = {
      name: draft.name.trim(),
      description: draft.description?.trim() || "",
      price: Number(draft.price) || 0,
      category: draft.category?.trim() || "",
      image: draft.image?.trim() || "",
    };

    try {
      const isEditing = Boolean(editingId);
      const res = await fetch(isEditing ? `/api/products/${editingId}` : "/api/products", {
        method: isEditing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        setError(
          "No autorizado (401). Revisa usuario/clave del admin o desactiva auth si tu API no lo requiere."
        );
        return;
      }

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`No se pudo guardar (${res.status}): ${text || ""}`);
      }

      resetDraft();
      await loadProducts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    }
  };

  const onEdit = (product: Product) => {
    setEditingId(product.id);
    setDraft({
      name: product.name || "",
      description: product.description || "",
      price: product.price || 0,
      category: product.category || "",
      image: product.image || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onDelete = async (product: Product) => {
    const ok = confirm(`¿Eliminar "${product.name}"?`);
    if (!ok) return;

    setError(null);
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "DELETE",
        headers: {
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
      });

      if (res.status === 401) {
        setError(
          "No autorizado (401). Revisa usuario/clave del admin o desactiva auth si tu API no lo requiere."
        );
        return;
      }

      if (!res.ok && res.status !== 204) {
        const text = await res.text();
        throw new Error(`No se pudo eliminar (${res.status}): ${text || ""}`);
      }

      await loadProducts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    }
  };

  return (
    <>
      <Navbar />
      <main className="section">
        <div className="container section-header">
          <p className="eyebrow">Admin</p>
          <h1>Gestión de productos</h1>
          <p className="muted">
            Administra el catálogo legacy (API de productos) desde una interfaz moderna.
          </p>
          <div className="actions">
            <Link className="btn btn-primary" href="/catalog">
              Ver catálogo público
            </Link>
            <Link className="btn btn-ghost" href="/inventory">
              Ir a inventario
            </Link>
          </div>
        </div>

        <div className="container admin-grid">
          <section className="card admin-panel">
            <h2>Credenciales (para crear/editar/eliminar)</h2>
            <p className="muted">
              El API legacy exige Basic Auth para POST/PUT/DELETE. GET es público.
            </p>

            <div className="admin-auth">
              <label className="field">
                <span>Usuario</span>
                <input
                  value={credentials.username}
                  onChange={(e) =>
                    setCredentials((prev) => ({ ...prev, username: e.target.value }))
                  }
                  placeholder="admin"
                  autoComplete="username"
                />
              </label>
              <label className="field">
                <span>Clave</span>
                <input
                  value={credentials.password}
                  onChange={(e) =>
                    setCredentials((prev) => ({ ...prev, password: e.target.value }))
                  }
                  placeholder="admin123"
                  type="password"
                  autoComplete="current-password"
                />
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={useAuthForWrites}
                  onChange={(e) => setUseAuthForWrites(e.target.checked)}
                />
                <span>Usar auth para cambios</span>
              </label>
            </div>

            <div className="divider" />

            <h2>{editingId ? "Editar producto" : "Nuevo producto"}</h2>
            <form onSubmit={onSubmit} className="admin-form">
              <label className="field">
                <span>Nombre</span>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Ej: Radiant Glow Serum"
                />
              </label>
              <label className="field">
                <span>Categoría</span>
                <input
                  value={draft.category}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, category: e.target.value }))
                  }
                  placeholder="Ej: Serum"
                />
              </label>
              <label className="field">
                <span>Precio</span>
                <input
                  value={String(draft.price ?? 0)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, price: Number(e.target.value) }))
                  }
                  type="number"
                  min={0}
                  step={0.01}
                  placeholder="0"
                />
              </label>
              <label className="field field-wide">
                <span>Imagen (URL o ruta)</span>
                <input
                  value={draft.image}
                  onChange={(e) => setDraft((prev) => ({ ...prev, image: e.target.value }))}
                  placeholder="Ej: /images/product-serum.svg"
                />
              </label>
              <label className="field field-wide">
                <span>Descripción</span>
                <textarea
                  value={draft.description}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Descripción breve del producto"
                  rows={3}
                />
              </label>

              {error ? <p className="admin-error">{error}</p> : null}

              <div className="actions">
                <button className="btn btn-primary" type="submit">
                  {editingId ? "Guardar cambios" : "Crear producto"}
                </button>
                <button className="btn btn-ghost" type="button" onClick={resetDraft}>
                  Cancelar
                </button>
              </div>
            </form>
          </section>

          <section className="card admin-panel">
            <div className="admin-list-header">
              <h2>Productos</h2>
              <button className="btn btn-ghost" type="button" onClick={loadProducts}>
                Actualizar
              </button>
            </div>

            {loading ? <p className="muted">Cargando productos…</p> : null}
            {!loading && products.length === 0 ? (
              <p className="muted">Aún no hay productos registrados.</p>
            ) : null}

            <div className="admin-list">
              {products.map((p) => (
                <article key={p.id} className="admin-item">
                  <div className="admin-item-copy">
                    <h3>{p.name}</h3>
                    <p className="muted">
                      {(p.category || "Sin categoría")}
                      {typeof p.price === "number" ? ` · $${p.price}` : ""}
                    </p>
                    {p.description ? <p className="muted">{p.description}</p> : null}
                    {p.image ? (
                      <div className="admin-image">
                        <a
                          className="admin-image-link"
                          href={p.image}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Ver imagen
                        </a>
                        <img
                          className="admin-image-preview"
                          src={p.image}
                          alt={p.name}
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="admin-item-actions">
                    <button className="btn btn-ghost" type="button" onClick={() => onEdit(p)}>
                      Editar
                    </button>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      onClick={() => onDelete(p)}
                    >
                      Eliminar
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
