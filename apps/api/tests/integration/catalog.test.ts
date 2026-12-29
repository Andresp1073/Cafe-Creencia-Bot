import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { prisma } from "../../src/lib/prisma.js";
import { authHeadersFor, createTestUser, resetDatabase } from "../helpers/db.js";

const app = createApp();

const seedCatalog = async () => {
  const product = await prisma.product.create({
    data: { name: "Cafe de origen", description: "Grano tostado" },
  });
  const flavor = await prisma.flavor.create({ data: { name: "Clasico" } });
  const presentation = await prisma.presentation.create({
    data: { name: "250 g", weightGrams: 250 },
  });
  const variant = await prisma.productVariant.create({
    data: {
      productId: product.id,
      flavorId: flavor.id,
      presentationId: presentation.id,
      priceCents: 1850,
      stock: 10,
    },
  });

  return { product, flavor, presentation, variant };
};

describe("catalogo publico", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("lista solo productos activos con variantes comercializables", async () => {
    const { product } = await seedCatalog();

    const inactiveProduct = await prisma.product.create({
      data: { name: "Producto inactivo", isActive: false },
    });
    const flavor = await prisma.flavor.create({ data: { name: "Temporal" } });
    const presentation = await prisma.presentation.create({
      data: { name: "1 kg", weightGrams: 1000 },
    });
    await prisma.productVariant.create({
      data: {
        productId: inactiveProduct.id,
        flavorId: flavor.id,
        presentationId: presentation.id,
        priceCents: 5000,
      },
    });

    const response = await request(app).get("/api/v1/catalog/products");

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(product.id);
    expect(response.body.data[0].variants).toHaveLength(1);
  });

  it("oculta productos sin variantes disponibles", async () => {
    const { variant } = await seedCatalog();
    await prisma.productVariant.update({
      where: { id: variant.id },
      data: { isAvailable: false },
    });

    const response = await request(app).get("/api/v1/catalog/products");
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(0);
  });

  it("devuelve el detalle publico y responde 404 para inactivos", async () => {
    const { product } = await seedCatalog();

    const detail = await request(app).get(`/api/v1/catalog/products/${product.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.id).toBe(product.id);

    await prisma.product.update({ where: { id: product.id }, data: { isActive: false } });
    const hidden = await request(app).get(`/api/v1/catalog/products/${product.id}`);
    expect(hidden.status).toBe(404);
  });

  it("filtra variantes por producto", async () => {
    const { product, variant } = await seedCatalog();

    const response = await request(app).get(`/api/v1/catalog/variants?productId=${product.id}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(variant.id);
    expect(response.body.data[0].flavor.name).toBe("Clasico");
  });

  it("lista sabores y presentaciones activas", async () => {
    await seedCatalog();
    await prisma.flavor.create({ data: { name: "Oculto", isActive: false } });

    const flavors = await request(app).get("/api/v1/catalog/flavors");
    const presentations = await request(app).get("/api/v1/catalog/presentations");

    expect(flavors.status).toBe(200);
    expect(flavors.body.data).toHaveLength(1);
    expect(presentations.status).toBe(200);
    expect(presentations.body.data).toHaveLength(1);
  });

  it("requiere autenticacion para las rutas administrativas", async () => {
    const response = await request(app).get("/api/v1/admin/products");
    expect(response.status).toBe(401);
  });

  it("permite a STAFF crear productos y valida la entrada", async () => {
    const { user } = await createTestUser({ role: "STAFF" });
    const authorization = await authHeadersFor(user);

    const created = await request(app)
      .post("/api/v1/admin/products")
      .set(authorization)
      .send({ name: "Nuevo producto", description: "Descripcion" });

    expect(created.status).toBe(201);
    expect(created.body.data.name).toBe("Nuevo producto");

    const invalid = await request(app)
      .post("/api/v1/admin/products")
      .set(authorization)
      .send({ name: "a" });

    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });
});
