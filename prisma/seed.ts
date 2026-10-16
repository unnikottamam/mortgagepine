import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

// Seeds a demo tenant whose IDs match the dev session in src/lib/session.ts,
// so the local dashboard shows real data and acme.localhost:3000 resolves.
async function main() {
  const org = await db.organization.upsert({
    where: { id: "dev-org" },
    update: {},
    create: { id: "dev-org", name: "Acme Mortgage", slug: "acme" },
  });

  await db.user.upsert({
    where: { id: "dev-user" },
    update: {},
    create: {
      id: "dev-user",
      email: "owner@acme.test",
      name: "Demo Owner",
      role: "OWNER",
      organizationId: org.id,
    },
  });

  const contact = await db.contact.upsert({
    where: { id: "dev-contact" },
    update: {},
    create: {
      id: "dev-contact",
      firstName: "Jordan",
      lastName: "Rivera",
      email: "jordan@example.com",
      phone: "555-0100",
      organizationId: org.id,
      ownerId: "dev-user",
    },
  });

  await db.deal.upsert({
    where: { id: "dev-deal" },
    update: {},
    create: {
      id: "dev-deal",
      organizationId: org.id,
      contactId: contact.id,
      stage: "PRE_APPROVAL",
      loanAmount: "420000",
      product: "30yr Fixed",
    },
  });

  await db.lead.upsert({
    where: { id: "dev-lead" },
    update: {},
    create: {
      id: "dev-lead",
      organizationId: org.id,
      name: "Sam Taylor",
      email: "sam@example.com",
      source: "website",
      status: "NEW",
    },
  });

  await db.task.upsert({
    where: { id: "dev-task" },
    update: {},
    create: {
      id: "dev-task",
      organizationId: org.id,
      contactId: contact.id,
      title: "Follow up with Jordan about rate lock",
      assigneeId: "dev-user",
    },
  });

  console.log("Seeded demo tenant 'Acme Mortgage' (acme.localhost:3000).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
