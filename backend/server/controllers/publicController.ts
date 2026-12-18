import { Request, Response } from 'express';
import { DashboardService } from '../services/DashboardService';
import { BeneficiaryService } from '../services/BeneficiaryService';
import { ProgramService } from '../services/ProgramService';
import { GADPlanService } from '../services/GADPlanService';
import { AccomplishmentService } from '../services/AccomplishmentService';
import { OfficeService } from '../services/OfficeService';
import { BarangayService } from '../services/BarangayService';
import { StatisticalDatasetService } from '../services/StatisticalDatasetService';
import { AuditService } from '../services/AuditService';
import { sendSuccess, sendError } from '../lib/response';
import { StatisticalPublicationStatus } from '@prisma/client';
import { FeedbackService } from '../services/FeedbackService';
import prisma from '../lib/prisma';
import { publicPopulation } from '../lib/populationRelease';
import { TALIBON_ROSTER } from '../lib/talibonRoster';
import { AppError } from '../lib/errors';

export const getPublicPopulation = async (_req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  try {
    const releases = await prisma.populationRelease.findMany({
      where: { withdrawnAt: null },
      select: { id: true, period: true, publishedAt: true, snapshot: true },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    });
    return sendSuccess(res, releases.map(publicPopulation), {
      barangays: TALIBON_ROSTER.map(({ code, name }) => ({ code, barangayName: name })),
    });
  } catch {
    return sendError(res, new AppError('Published counts are temporarily unavailable.', 503, 'DATA_UNAVAILABLE'));
  }
};

export const getPublicDashboard = async (req: Request, res: Response) => {
  try {
    const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    const stats = await DashboardService.getPublicDashboardStats(year);
    return sendSuccess(res, stats);
  } catch (error: any) {
    return sendError(res, error, error.statusCode || 500);
  }
};

export const getPublicDemographics = async (req: Request, res: Response) => {
  try {
    const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    const barangayId = req.query.barangayId as string;
    const stats = await BeneficiaryService.getDemographicsAggregates({ year, barangayId });
    return sendSuccess(res, stats);
  } catch (error: any) {
    return sendError(res, error, error.statusCode || 500);
  }
};

export const getPublicPrograms = async (req: Request, res: Response) => {
  try {
    const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    const sector = req.query.sector as string;
    const programs = await ProgramService.getPublicPrograms({ year, sector });
    return sendSuccess(res, programs);
  } catch (error: any) {
    return sendError(res, error, error.statusCode || 500);
  }
};

export const getPublicAccomplishments = async (req: Request, res: Response) => {
  try {
    const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    const quarter = req.query.quarter ? parseInt(req.query.quarter as string, 10) : undefined;
    const accomplishments = await AccomplishmentService.getPublicAccomplishments({ year, quarter });
    return sendSuccess(res, accomplishments);
  } catch (error: any) {
    return sendError(res, error, error.statusCode || 500);
  }
};

export const getPublicGADPlans = async (req: Request, res: Response) => {
  try {
    const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    const officeId = req.query.officeId as string;
    const plans = await GADPlanService.getPublicGADPlans({ year, officeId });
    return sendSuccess(res, plans);
  } catch (error: any) {
    return sendError(res, error, error.statusCode || 500);
  }
};

export const getPublicOffices = async (req: Request, res: Response) => {
  try {
    const offices = await OfficeService.getOffices(true);
    return sendSuccess(res, offices.map(({ id, code, name }) => ({ id, code, officeName: name })));
  } catch (error: any) {
    return sendError(res, error, error.statusCode || 500);
  }
};

export const getPublicBarangays = async (req: Request, res: Response) => {
  try {
    const barangays = await BarangayService.getBarangays();
    // Geographic labels must not use the generic person-name key stripped by
    // the public PII middleware. Expose only the reference fields clients need.
    return sendSuccess(res, barangays.map(b => ({ id: b.id, code: b.code, barangayName: b.name })));
  } catch (error: any) {
    return sendError(res, error, error.statusCode || 500);
  }
};

export const submitPublicFeedback = async (req: Request, res: Response) => {
  try {
    const { name, email, subject, message } = req.body;
    await FeedbackService.submit({ name, email, subject, message });
    return sendSuccess(res, { message: 'Feedback submitted successfully. Thank you for participating in Talibon GAD!' });
  } catch (error: any) {
    return sendError(res, error, error.statusCode || 500);
  }
};

export const getPublicDatasets = async (req: Request, res: Response) => {
  try {
    const { page, limit, year, sourceAgency, search } = req.query;
    const filter = {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status: StatisticalPublicationStatus.PUBLISHED,
      year: year ? Number(year) : undefined,
      sourceAgency: sourceAgency as string | undefined,
      search: search as string | undefined,
    };
    const result = await StatisticalDatasetService.listDatasets(filter);
    const datasets = result.datasets.map(d => ({
      datasetCode: d.datasetCode, title: d.name, reportingYear: d.reportingYear,
      reportingPeriod: d.reportingPeriod, geographicLevel: d.geographicLevel,
      sourceAgency: d.sourceAgency, publicationStatus: d.publicationStatus,
    }));
    return sendSuccess(res, datasets, { pagination: result.pagination });
  } catch (error: any) {
    return sendError(res, error, error.statusCode || 500);
  }
};

