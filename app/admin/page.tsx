/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import AdminNav from "../../components/AdminNav";

type Product = {
  id: string;
  name: string;
  description?: string;
  price?: number;
  category?: string;
  image?: string;
  stock: number;
  onHand: number;
  reserved: number;
  active: boolean;
};
type ProductDraft = { name: string; description: string; price: number; category: string; image: string; onHand: number; reserved: number; active: boolean };

function csrfToken() { return decodeURIComponent(document.cookie.split("; ").find((item) => item.startsWith("dy_csrf="))?.split("=").slice(1).join("=") || ""); }

export default function AdminPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState<ProductDraft>({
    name: "",
    description: "",
    price: 0,
    category: "",
    image: "",
    onHand: 0,
    reserved: 0,
    active: true,
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [editingId, setEditingId] = useState<string | null>(null);

  const resetDraft = () => {
    setDraft({ name: "", description: "", price: 0, category: "", image: "", onHand: 0, reserved: 0, active: true });
    setEditingId(null);
  };

  const loadProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/products?includeInactive=true", { cache: "no-store" });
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
    fetch("/api/admin/session").then((response) => response.ok ? loadProducts() : router.replace("/admin/login"));
  }, [router]);

  const categories = useMemo(() => [...new Set(products.map((product) => product.category).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "es")), [products]);
  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((product) => (!term || `${product.name} ${product.category || ""}`.toLowerCase().includes(term)) && (statusFilter === "ALL" || (statusFilter === "ACTIVE" ? product.active : !product.active)));
  }, [products, search, statusFilter]);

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
      stock: Math.max(0, Math.trunc(Number(draft.onHand) || 0)),
      active: draft.active,
    };

    try {
      const isEditing = Boolean(editingId);
      const res = await fetch(isEditing ? `/api/products/${editingId}` : "/api/products", {
        method: isEditing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken(),
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        setError(
          "La sesión expiró. Inicia sesión nuevamente."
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
      onHand: product.onHand || 0,
      reserved: product.reserved || 0,
      active: product.active,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onToggleVisibility = async (product: Product) => {
    const ok = confirm(`¿${product.active ? "Ocultar" : "Publicar"} "${product.name}"?`);
    if (!ok) return;

    setError(null);
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken() },
        body: JSON.stringify({ active: !product.active }),
      });

      if (res.status === 401) {
        setError(
          "La sesión expiró. Inicia sesión nuevamente."
        );
        return;
      }

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`No se pudo cambiar la visibilidad (${res.status}): ${text || ""}`);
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
        <div className="container"><AdminNav /></div>
        <div className="container section-header">
          <p className="eyebrow">Admin</p>
          <h1>Gestión de productos</h1>
          <p className="muted">
            Administra el catálogo, inventario y pedidos desde una sesión segura.
          </p>
          <div className="actions">
            <Link className="btn btn-primary" href="/catalog">
              Ver catálogo público
            </Link>
            <Link className="btn btn-ghost" href="/inventory">
              Ir a inventario
            </Link>
            <Link className="btn btn-ghost" href="/admin/orders">Ver pedidos</Link>
          </div>
        </div>

        <div className="container admin-grid">
          <section className="card admin-panel">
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
                  list="product-categories"
                  value={draft.category}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, category: e.target.value }))
                  }
                  placeholder="Ej: Serum"
                />
                <datalist id="product-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist>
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
              <label className="field">
                <span>Existencia física</span>
                <input value={String(draft.onHand)} onChange={(e) => setDraft((prev) => ({ ...prev, onHand: Number(e.target.value) }))} type="number" min={draft.reserved} step={1} />
                {draft.reserved > 0 ? <small>{draft.reserved} unidades están reservadas y no pueden retirarse.</small> : null}
              </label>
              <label className="checkbox"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft((previous) => ({ ...previous, active: event.target.checked }))} /><span>Visible en el catálogo</span></label>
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

              <div className="admin-product-preview"><span>Vista previa</span>{draft.image ? <img src={draft.image} alt="Vista previa del producto" onError={(event) => { event.currentTarget.style.visibility = "hidden"; }} onLoad={(event) => { event.currentTarget.style.visibility = "visible"; }} /> : <div>Sin imagen</div>}<strong>{draft.name || "Nombre del producto"}</strong><small>{new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(Number(draft.price) || 0)}</small></div>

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
              <div><h2>Productos</h2><p className="muted">{products.filter((product) => product.active).length} activos · {products.filter((product) => product.stock <= 3).length} con stock bajo</p></div>
              <button className="btn btn-ghost" type="button" onClick={loadProducts}>
                Actualizar
              </button>
            </div>
            <div className="admin-product-tools"><label className="field"><span>Buscar</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre o categoría" /></label><label className="field"><span>Visibilidad</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="ALL">Todos</option><option value="ACTIVE">Activos</option><option value="INACTIVE">Inactivos</option></select></label></div>

            {loading ? <p className="muted">Cargando productos…</p> : null}
            {!loading && products.length === 0 ? (
              <p className="muted">Aún no hay productos registrados.</p>
            ) : null}

            <div className="admin-list">
              {visibleProducts.map((p) => (
                <article key={p.id} className={`admin-item ${p.active ? "" : "is-inactive"}`}>
                  <div className="admin-item-copy">
                    <h3>{p.name}</h3>
                    <p className="muted">
                      {(p.category || "Sin categoría")}
                      {typeof p.price === "number" ? ` · $${p.price}` : ""}
                    </p>
                    <div className="admin-product-badges"><span className={p.active ? "status-badge status-paid" : "status-badge status-cancelled"}>{p.active ? "Activo" : "Oculto"}</span><span className={p.stock <= 3 ? "status-badge" : "status-badge status-paid"}>{p.stock} disponibles</span>{p.reserved > 0 ? <span className="status-badge">{p.reserved} reservados</span> : null}</div>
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
                      onClick={() => onToggleVisibility(p)}
                    >
                      {p.active ? "Ocultar" : "Publicar"}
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
