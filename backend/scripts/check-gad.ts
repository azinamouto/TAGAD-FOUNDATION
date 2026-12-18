// Aggregate diagnostics only. No credentials, beneficiary records or user identities.
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { TALIBON_ROSTER, rosterName, currentDirectory } from '../server/lib/talibonRoster';

const db = new PrismaClient();
try {
  const result = await db.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const directory = await tx.barangay.findMany({
      select: { name: true, code: true, provisionalReference: { select: { isActive: true, isSynthetic: true } } },
    });
    const matches = (name: string) => directory.filter(b => rosterName(b.name) === rosterName(name));
    const missing = TALIBON_ROSTER.filter(r => matches(r.name).length !== 1).map(r => r.name);
    const extra = currentDirectory(directory).filter(b => !TALIBON_ROSTER.some(r => rosterName(r.name) === rosterName(b.name)));
    const approved = TALIBON_ROSTER.filter(r => matches(r.name).some(b => b.code === r.code &&
      b.provisionalReference?.isActive && !b.provisionalReference.isSynthetic));
    return {
      directoryRows: directory.length, missingOrAmbiguousNames: missing, unmatchedNames: extra.map(b => b.name),
      activeMatchingReferences: approved.length, expected: TALIBON_ROSTER.length,
      activeOffices: await tx.office.count({ where: { isActive: true } }),
      sourceSeries: await tx.provisionalGadSeries.count(), countRows: await tx.provisionalGadEntry.count(),
      programs: await tx.program.count(), plans: await tx.gADPlan.count(),
      plansWithoutBudgetBase: await tx.gADPlan.count({ where: { totalBudget: { lte: 0 } } }),
      accomplishments: await tx.gADAccomplishment.count(),
    };
  }, { isolationLevel: 'RepeatableRead', timeout: 30000 });
  console.log(JSON.stringify(result, null, 2));
  if (result.activeMatchingReferences !== result.expected || result.unmatchedNames.length ||
      result.missingOrAmbiguousNames.length || !result.activeOffices || !result.sourceSeries) {
    console.error('Municipal intake setup incomplete. Review the roster, evidence, owning office and source series.');
    process.exitCode = 1;
  }
} catch (error: any) {
  console.error('GAD readiness check failed', error.code || error.name);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
