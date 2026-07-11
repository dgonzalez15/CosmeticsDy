import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

const prisma = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
const productName = `Producto E2E ${suffix}`;
let productId = "";
let orderId = "";

async function csrf(page: Page) {
  const cookie = (await page.context().cookies()).find((item) => item.name === "dy_csrf");
  if (!cookie) throw new Error("No se recibió la cookie CSRF administrativa");
  return cookie.value;
}

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Correo").fill(process.env.ADMIN_EMAIL || "admin@example.com");
  await page.getByLabel("Contraseña").fill(process.env.ADMIN_BOOTSTRAP_PASSWORD || "DyCosmetic2026!");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Gestión de productos" })).toBeVisible();
}

test.describe.serial("flujo comercial completo", () => {
  test.afterAll(async () => {
    if (orderId) {
      await prisma.paymentEvent.deleteMany({ where: { payment: { orderId } } });
      await prisma.paymentReceipt.deleteMany({ where: { payment: { orderId } } });
      await prisma.payment.deleteMany({ where: { orderId } });
      await prisma.shippingQuote.deleteMany({ where: { orderId } });
      await prisma.address.deleteMany({ where: { orderId } });
      await prisma.orderItem.deleteMany({ where: { orderId } });
      await prisma.order.deleteMany({ where: { id: orderId } });
    }
    if (productId) {
      await prisma.inventoryMovement.deleteMany({ where: { productId } });
      await prisma.cartItem.deleteMany({ where: { productId } });
      await prisma.productImage.deleteMany({ where: { productId } });
      await prisma.inventoryBalance.deleteMany({ where: { productId } });
      await prisma.product.deleteMany({ where: { id: productId } });
    }
    await prisma.$disconnect();
  });

  test("compra, cotización, comprobante y entrega", async ({ page }) => {
    await login(page);
    const token = await csrf(page);
    const created = await page.request.post("/api/products", {
      headers: { "x-csrf-token": token },
      data: { name: productName, description: "Producto temporal para validar el flujo automatizado", price: 19.95, category: "Pruebas E2E", image: "/images/product-serum.svg", stock: 8, active: true },
    });
    expect(created.status()).toBe(201);
    const product = await created.json(); productId = product.id;

    await page.goto("/catalog");
    await page.getByPlaceholder("Buscar productos…").fill(productName);
    const card = page.locator(".product-card").filter({ hasText: productName });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Agregar al carrito" }).click();
    await expect(card.getByRole("button", { name: /Agregado/ })).toBeVisible();

    await page.goto("/cart");
    await expect(page.getByRole("heading", { name: productName })).toBeVisible();
    await page.getByRole("link", { name: "Continuar con el pedido" }).click();
    await page.getByLabel("Nombre completo").fill("Cliente Prueba E2E");
    await page.getByLabel("Correo electrónico").fill(`cliente-${suffix}@example.com`);
    await page.getByLabel("Teléfono").fill("0999999999");
    await page.getByLabel("Provincia").fill("Pichincha");
    await page.getByLabel("Ciudad").fill("Quito");
    await page.getByLabel("Dirección").fill("Calle de Prueba 123 y Automatización");
    await page.getByRole("button", { name: "Solicitar cotización de envío" }).click();
    await expect(page).toHaveURL(/\/order\//);
    orderId = new URL(page.url()).pathname.split("/").pop() || "";
    await expect(page.getByText("Cotizando el envío", { exact: true }).first()).toBeVisible();

    await page.goto("/admin/orders");
    await page.getByPlaceholder("Pedido, cliente, correo o teléfono").fill(`cliente-${suffix}@example.com`);
    const orderCard = page.locator(".admin-order-card").filter({ hasText: "Cliente Prueba E2E" });
    await expect(orderCard).toBeVisible();
    await orderCard.getByLabel("Envío USD").fill("3.50");
    await orderCard.getByRole("button", { name: "Confirmar envío" }).click();
    await expect(orderCard.getByText("Esperando transferencia", { exact: true })).toBeVisible();

    await page.goto(`/order/${orderId}`);
    await expect(page.getByText("Esperando transferencia", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Ver instrucciones de transferencia" }).click();
    await expect(page.getByText(/Después de transferir/)).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles({
      name: "comprobante.png",
      mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
    });
    await page.getByRole("button", { name: "Enviar comprobante" }).click();
    await expect(page.getByText(/Comprobante recibido/)).toBeVisible();

    await page.goto("/admin/orders");
    await page.getByPlaceholder("Pedido, cliente, correo o teléfono").fill(`cliente-${suffix}@example.com`);
    const reviewCard = page.locator(".admin-order-card").filter({ hasText: "Cliente Prueba E2E" });
    await expect(reviewCard.getByRole("link", { name: "Ver comprobante" })).toBeVisible();
    await reviewCard.getByRole("button", { name: "Aprobar transferencia" }).click();
    await expect(reviewCard.getByText("Pagado", { exact: true })).toBeVisible();
    await reviewCard.getByRole("button", { name: "Preparar pedido" }).click();
    await expect(reviewCard.getByText("Preparando", { exact: true })).toBeVisible();
    await reviewCard.getByRole("button", { name: "Marcar como enviado" }).click();
    await expect(reviewCard.getByText("Enviado", { exact: true })).toBeVisible();
    await reviewCard.getByRole("button", { name: "Marcar como entregado" }).click();
    await expect(reviewCard.getByText("Entregado", { exact: true })).toBeVisible();

    await page.goto(`/order/${orderId}`);
    await expect(page.getByText("Pedido entregado", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Pedido entregado. Gracias por comprar en DyCosmetic.")).toBeVisible();
  });
});
