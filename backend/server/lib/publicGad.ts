import type { Prisma } from '@prisma/client';

// Keep the public dashboard and detail feeds on the same set of records.
export const publicProgram: Prisma.ProgramWhereInput = { status: { in: ['ACTIVE', 'COMPLETED'] } };
export const publicAccomplishment: Prisma.GADAccomplishmentWhereInput = {
  AND: [
    { OR: [{ programId: null }, { program: publicProgram }] },
    { OR: [{ gadPlanItemId: null }, { gadPlanItem: { gadPlan: { status: 'APPROVED' } } }] },
    { OR: [{ programId: { not: null } }, { gadPlanItemId: { not: null } }] },
  ],
};
