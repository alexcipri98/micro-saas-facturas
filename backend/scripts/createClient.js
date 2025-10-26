import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const client = await prisma.client.create({
    data: {
      name: 'Cliente Facturas',
      email: 'facturas@inbound.facturalix.com',
      alias: 'facturas',
      domain: 'inbound.facturalix.com',
    },
  });

  console.log('✅ Client created:', client);
}

main()
  .catch((e) => console.error(e))
  .finally(async () => await prisma.$disconnect());