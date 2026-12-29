import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const flavors = [
  {
    name: "Tradicional",
    description: "Sabor clasico del cafe de la casa.",
  },
  {
    name: "Menta",
    description: "Cafe molido con sabor a menta.",
  },
  {
    name: "Limoncillo",
    description: "Cafe molido con sabor a limoncillo.",
  },
];

const presentations = [
  { name: "Bolsa grande", weightGrams: 500 },
  { name: "Bolsa mediana", weightGrams: 250 },
  { name: "Bolsa pequeña", weightGrams: 125 },
  { name: "Libra", weightGrams: 500 },
];

const catalog = [
  {
    name: "Café molido tradicional",
    description: "Café molido tradicional en bolsas de 500 g, 250 g y 125 g.",
    flavorName: "Tradicional",
    variants: [
      { presentationName: "Bolsa grande", sku: "CC-MOL-TRA-500", priceCents: 1_500_000 },
      { presentationName: "Bolsa mediana", sku: "CC-MOL-TRA-250", priceCents: 1_000_000 },
      { presentationName: "Bolsa pequeña", sku: "CC-MOL-TRA-125", priceCents: 500_000 },
    ],
  },
  {
    name: "Café molido sabor a menta",
    description: "Café molido sabor a menta en bolsas de 500 g, 250 g y 125 g.",
    flavorName: "Menta",
    variants: [
      { presentationName: "Bolsa grande", sku: "CC-MOL-MEN-500", priceCents: 2_000_000 },
      { presentationName: "Bolsa mediana", sku: "CC-MOL-MEN-250", priceCents: 1_600_000 },
      { presentationName: "Bolsa pequeña", sku: "CC-MOL-MEN-125", priceCents: 900_000 },
    ],
  },
  {
    name: "Café molido sabor a limoncillo",
    description: "Café molido sabor a limoncillo en bolsas de 500 g, 250 g y 125 g.",
    flavorName: "Limoncillo",
    variants: [
      { presentationName: "Bolsa grande", sku: "CC-MOL-LIM-500", priceCents: 2_000_000 },
      { presentationName: "Bolsa mediana", sku: "CC-MOL-LIM-250", priceCents: 1_600_000 },
      { presentationName: "Bolsa pequeña", sku: "CC-MOL-LIM-125", priceCents: 900_000 },
    ],
  },
  {
    name: "Café tostado en pepa",
    description: "Café tostado en pepa. Disponible por libra.",
    flavorName: "Tradicional",
    variants: [{ presentationName: "Libra", sku: "CC-PEP-TRA-LB", priceCents: 2_500_000 }],
  },
];

const upsertFlavor = (name: string, description: string) =>
  prisma.flavor.upsert({
    where: { name },
    update: { description, isActive: true },
    create: { name, description, isActive: true },
  });

const upsertPresentation = (name: string, weightGrams: number) =>
  prisma.presentation.upsert({
    where: { name },
    update: { weightGrams, isActive: true },
    create: { name, weightGrams, isActive: true },
  });

const upsertProduct = async (name: string, description: string) => {
  const existing = await prisma.product.findFirst({ where: { name } });

  if (existing) {
    return prisma.product.update({
      where: { id: existing.id },
      data: { description, isActive: true },
    });
  }

  return prisma.product.create({
    data: { name, description, isActive: true },
  });
};

const seedCatalog = async () => {
  const flavorIds = new Map<string, string>();
  const presentationIds = new Map<string, string>();

  for (const flavor of flavors) {
    const record = await upsertFlavor(flavor.name, flavor.description);
    flavorIds.set(record.name, record.id);
  }

  for (const presentation of presentations) {
    const record = await upsertPresentation(presentation.name, presentation.weightGrams);
    presentationIds.set(record.name, record.id);
  }

  for (const item of catalog) {
    const product = await upsertProduct(item.name, item.description);
    const flavorId = flavorIds.get(item.flavorName);

    if (!flavorId) {
      throw new Error(`No se encontro el sabor ${item.flavorName}`);
    }

    for (const variant of item.variants) {
      const presentationId = presentationIds.get(variant.presentationName);

      if (!presentationId) {
        throw new Error(`No se encontro la presentacion ${variant.presentationName}`);
      }

      await prisma.productVariant.upsert({
        where: {
          productId_flavorId_presentationId: {
            productId: product.id,
            flavorId,
            presentationId,
          },
        },
        update: {
          sku: variant.sku,
          priceCents: variant.priceCents,
          stock: null,
          isAvailable: true,
          isActive: true,
        },
        create: {
          productId: product.id,
          flavorId,
          presentationId,
          sku: variant.sku,
          priceCents: variant.priceCents,
          stock: null,
          isAvailable: true,
          isActive: true,
        },
      });
    }
  }

  console.log(`Catalogo listo: ${catalog.length} productos.`);
};

const seedAdmin = async () => {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const name = process.env.SEED_ADMIN_NAME?.trim() || "Administrador";

  if (!email || !password) {
    console.log(
      "Usuario administrador omitido: define SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD para crearlo.",
    );
    return;
  }

  if (password.length < 8) {
    throw new Error("SEED_ADMIN_PASSWORD debe tener al menos 8 caracteres.");
  }

  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 12);
  const passwordHash = await bcrypt.hash(password, rounds);

  const admin = await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, role: "ADMIN", isActive: true },
    create: { name, email, passwordHash, role: "ADMIN", isActive: true },
  });

  console.log(`Usuario administrador listo: ${admin.email}`);
};

const main = async () => {
  await seedCatalog();
  await seedAdmin();
};

main()
  .catch((error: unknown) => {
    console.error("Error al ejecutar el seed:", error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
