import { currentDirectory } from '../lib/talibonRoster';
import { publicAccomplishment, publicProgram } from '../lib/publicGad';
import prisma, { isDatabaseConnected } from '../lib/prisma';
import { Sex, Role, type Prisma } from '@prisma/client';
import { AppError } from '../lib/errors';
import { requireReadScope } from '../lib/readScope';

async function budgetSummary(programs: Prisma.ProgramWhereInput, accomplishments: Prisma.GADAccomplishmentWhereInput) {
  const [planned, actual] = await Promise.all([
    prisma.program.aggregate({ where: programs, _count: true, _sum: { budgetTarget: true } }),
    prisma.gADAccomplishment.aggregate({ where: accomplishments, _sum: { actualBudgetUsed: true } }),
  ]);
  const totalBudgetAllocated = Number(planned._sum.budgetTarget ?? 0);
  const totalBudgetUsed = Number(actual._sum.actualBudgetUsed ?? 0);
  const rate = totalBudgetAllocated > 0 ? (totalBudgetUsed / totalBudgetAllocated) * 100 : 0;
  return {
    totalPrograms: planned._count, totalBudgetAllocated, totalBudgetUsed,
    budgetUtilizationRate: Math.round(rate * 100) / 100,
  };
}

// Reuse all registry groups before directory filtering, including historical IDs.
function registryTotals(groups: { sex: Sex; _count: { id: number } }[]) {
  let totalMale = 0;
  let totalFemale = 0;
  for (const group of groups) {
    if (group.sex === Sex.MALE) totalMale += group._count.id;
    else totalFemale += group._count.id;
  }
  return { totalBeneficiaries: totalMale + totalFemale, totalMale, totalFemale };
}

export class DashboardService {
  /** Registry records across all years. Never blend these with source-series totals. */
  public static async registryByBarangay(actor: { id: string; role: Role; officeId: string | null; barangayId: string | null }, children: boolean) {
    if (!actor.officeId) throw new AppError('An assigned office is required', 403, 'OFFICE_REQUIRED');
    const barangayId = actor.barangayId ?? undefined;
    const grouped = prisma.beneficiary.groupBy({
      by: ['barangayId', 'sex'],
      where: { officeId: actor.officeId, barangayId, isArchived: false, ...(children ? { age: { gte: 0, lt: 18 } } : {}) },
      _count: { id: true },
    });
    const [places, counts] = await prisma.$transaction([
      prisma.barangay.findMany({ where: { id: barangayId }, select: { id: true, name: true, code: true }, orderBy: { name: 'asc' } }),
      grouped,
    ], { isolationLevel: 'RepeatableRead' });
    const totals = new Map<string, { male: number; female: number }>();
    for (const row of counts) {
      const current = totals.get(row.barangayId) ?? { male: 0, female: 0 };
      current[row.sex === Sex.MALE ? 'male' : 'female'] += row._count.id;
      totals.set(row.barangayId, current);
    }
    return currentDirectory(places, b => totals.has(b.id)).map(({ id, name }) => {
      const counts = totals.get(id);
      return { barangayId: id, name, male: counts?.male ?? null, female: counts?.female ?? null,
        total: counts ? counts.male + counts.female : null };
    });
  }

  /**
   * Public dashboard statistics (strictly aggregated, zero PII)
   */
  public static async getPublicDashboardStats(year?: number) {
    const currentYear = year || new Date().getFullYear();

    if (!isDatabaseConnected()) {
      throw new AppError('Dashboard data unavailable', 503, 'DATA_UNAVAILABLE');
    }

    try {
      const [
        budget,
        bySectorData,
        byBarangayData,
        barangays,
      ] = await Promise.all([
        budgetSummary({ ...publicProgram, fiscalYear: currentYear }, { ...publicAccomplishment, fiscalYear: currentYear }),
        prisma.beneficiary.groupBy({
          by: ['sector'],
          where: { isArchived: false },
          _count: { id: true },
        }),
        prisma.beneficiary.groupBy({
          by: ['barangayId', 'sex'],
          where: { isArchived: false },
          _count: { id: true },
        }),
        prisma.barangay.findMany({ select: { id: true, name: true, code: true } }),
      ]);

      const totals = registryTotals(byBarangayData);

      const brgyMap = new Map(barangays.map((b) => [b.id, b.name]));
      const byBarangayMap: Record<string, { barangay: string; male: number; female: number; total: number }> = {};

      currentDirectory(barangays).forEach((b) => {
        byBarangayMap[b.id] = { barangay: b.name, male: 0, female: 0, total: 0 };
      });

      byBarangayData.forEach((item) => {
        if (!byBarangayMap[item.barangayId]) {
          byBarangayMap[item.barangayId] = {
            barangay: brgyMap.get(item.barangayId) || 'Unknown',
            male: 0,
            female: 0,
            total: 0,
          };
        }
        if (item.sex === Sex.MALE) {
          byBarangayMap[item.barangayId].male += item._count.id;
        } else {
          byBarangayMap[item.barangayId].female += item._count.id;
        }
        byBarangayMap[item.barangayId].total += item._count.id;
      });

      return {
        summary: {
          ...totals,
          femalePercentage: totals.totalBeneficiaries > 0 ? (totals.totalFemale / totals.totalBeneficiaries) * 100 : 0,
          ...budget,
          fiscalYear: currentYear,
        },
        bySector: bySectorData.map((s) => ({ sector: s.sector, count: s._count.id })),
        byBarangay: Object.values(byBarangayMap),
      };
    } catch {
      throw new AppError('Dashboard data unavailable', 503, 'DATA_UNAVAILABLE');
    }
  }

  /**
   * Admin dashboard statistics with workflow metrics and audit log overview
   */
  public static async getAdminDashboardStats(
    year?: number,
    actorUser?: { id: string; role: Role; officeId: string | null; barangayId?: string | null }
  ) {
    const currentYear = year || new Date().getFullYear();

    const officeId = requireReadScope(actorUser);
    if (!isDatabaseConnected()) {
      throw new AppError('Dashboard data unavailable', 503, 'DATA_UNAVAILABLE');
    }
    const barangayId = officeId ? actorUser?.barangayId : null;
    const beneficiaryWhere = { isArchived: false, ...(barangayId ? { barangayId } : {}), ...(officeId ? { officeId } : {}) };
    const accomplishmentWhere = { fiscalYear: currentYear, ...(officeId ? { OR: [
      { program: { officeId } },
      { gadPlanItem: { gadPlan: { officeId } } },
    ] } : {}) };

    const programWhere: any = { fiscalYear: currentYear };
    const planWhere: any = { fiscalYear: currentYear };

    if (officeId) {
      programWhere.officeId = officeId;
      planWhere.officeId = officeId;
    }

    try {
      const [
        budget,
        gadPlansByStatusData,
        recentBeneficiaries,
        recentAuditLogs,
        bySectorData,
        byBarangayData,
        barangays,
      ] = await Promise.all([
        budgetSummary(programWhere, accomplishmentWhere),
        prisma.gADPlan.groupBy({
          by: ['status'],
          where: planWhere,
          _count: { id: true },
        }),
        prisma.beneficiary.findMany({
          where: beneficiaryWhere,
          include: { barangay: true, office: true },
          take: 8,
          orderBy: { createdAt: 'desc' },
        }),
        actorUser && [Role.ADMIN, Role.SUPER_ADMIN].includes(actorUser.role as any) ? prisma.auditLog.findMany({
          take: 8,
          orderBy: { createdAt: 'desc' },
          include: { user: { select: { fullName: true, role: true } } },
        }) : Promise.resolve([]),
        prisma.beneficiary.groupBy({
          by: ['sector'],
          where: beneficiaryWhere,
          _count: { id: true },
        }),
        prisma.beneficiary.groupBy({
          by: ['barangayId', 'sex'],
          where: beneficiaryWhere,
          _count: { id: true },
        }),
        prisma.barangay.findMany({ where: barangayId ? { id: barangayId } : {}, select: { id: true, name: true, code: true } }),
      ]);

      const gadPlansByStatus: Record<string, number> = {
        DRAFT: 0,
        SUBMITTED: 0,
        APPROVED: 0,
        REVISED: 0,
      };
      gadPlansByStatusData.forEach((item) => {
        gadPlansByStatus[item.status] = item._count.id;
      });

      const brgyMap = new Map(barangays.map((b) => [b.id, b.name]));
      const byBarangayMap: Record<string, { barangay: string; male: number; female: number; total: number }> = {};

      currentDirectory(barangays).forEach((b) => {
        byBarangayMap[b.id] = { barangay: b.name, male: 0, female: 0, total: 0 };
      });

      byBarangayData.forEach((item) => {
        if (!byBarangayMap[item.barangayId]) {
          byBarangayMap[item.barangayId] = {
            barangay: brgyMap.get(item.barangayId) || 'Unknown',
            male: 0,
            female: 0,
            total: 0,
          };
        }
        if (item.sex === Sex.MALE) {
          byBarangayMap[item.barangayId].male += item._count.id;
        } else {
          byBarangayMap[item.barangayId].female += item._count.id;
        }
        byBarangayMap[item.barangayId].total += item._count.id;
      });

      return {
        summary: {
          ...registryTotals(byBarangayData),
          ...budget,
          fiscalYear: currentYear,
        },
        gadPlansByStatus,
        bySector: bySectorData.map((s) => ({ sector: s.sector, count: s._count.id })),
        byBarangay: Object.values(byBarangayMap),
        recentBeneficiaries: recentBeneficiaries.map((b) => ({
          ...b,
          barangay: b.barangay.name,
          office: b.office?.code || b.office?.name || '',
          dateEncoded: b.createdAt,
        })),
        recentAuditLogs: recentAuditLogs.map((log) => ({
          id: log.id,
          action: log.action,
          entityType: log.entityType,
          user: log.user?.fullName || 'System',
          createdAt: log.createdAt,
        })),
      };
    } catch {
      throw new AppError('Dashboard data unavailable', 503, 'DATA_UNAVAILABLE');
    }
  }
}
