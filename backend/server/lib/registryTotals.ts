import { Sex } from '@prisma/client';

// Reuse all registry groups before directory filtering, including historical IDs.
export function registryTotals(groups: { sex: Sex; _count: { id: number } }[]) {
  let totalMale = 0;
  let totalFemale = 0;
  for (const group of groups) {
    if (group.sex === Sex.MALE) totalMale += group._count.id;
    else totalFemale += group._count.id;
  }
  return { totalBeneficiaries: totalMale + totalFemale, totalMale, totalFemale };
}
