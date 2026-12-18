import api from './axios';
import {
  PublicDashboardData,
  PublicDemographicsData,
  PublicProgram,
  PublicAccomplishment,
  PublicGADPlan,
  PublicOffice,
  PublicBarangay,
  PublicFeedbackPayload,
} from '../types/public.types';

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  timestamp?: string;
  error?: {
    message: string;
    code?: string;
    details?: any;
  };
}

export type PopulationRelease = {
  releaseId: string;
  period: string;
  publishedAt: string;
  rows: { code: string; barangayName: string; male: number; female: number }[];
};

export const publicApi = {
  async getPopulation(signal: AbortSignal): Promise<PopulationRelease[]> {
    const response = await api.get<ApiResponse<PopulationRelease[]>>('/public/population', { signal });
    const releases = response.data.data;
    if (!Array.isArray(releases) || releases.some(report =>
      !report.releaseId || !report.period || !Number.isFinite(Date.parse(report.publishedAt)) ||
      !Array.isArray(report.rows) || report.rows.length !== 25 || new Set(report.rows.map(row => row.code)).size !== 25 ||
      report.rows.some(row => !row.code || !row.barangayName || !Number.isSafeInteger(row.male) || row.male < 0 ||
        !Number.isSafeInteger(row.female) || row.female < 0)
    )) throw new Error('Incomplete population report');
    return releases;
  },

  /**
   * Fetch executive public dashboard metrics (summary, sector, barangay)
   */
  async getDashboard(year?: number): Promise<PublicDashboardData> {
    const params = year ? { year } : {};
    const res = await api.get<ApiResponse<PublicDashboardData>>('/public/dashboard', { params });
    return res.data.data;
  },

  /**
   * Fetch aggregated demographic metrics (zero PII)
   */
  async getDemographics(params?: { year?: number; barangayId?: string }): Promise<PublicDemographicsData> {
    const res = await api.get<ApiResponse<PublicDemographicsData>>('/public/demographics', { params });
    return res.data.data;
  },

  /**
   * Fetch public GAD programs (ACTIVE or COMPLETED)
   */
  async getPrograms(params?: { year?: number; sector?: string }): Promise<PublicProgram[]> {
    const res = await api.get<ApiResponse<PublicProgram[]>>('/public/programs', { params });
    return res.data.data;
  },

  /**
   * Fetch public GAD accomplishments feed
   */
  async getAccomplishments(params?: { year?: number; quarter?: number }): Promise<PublicAccomplishment[]> {
    const res = await api.get<ApiResponse<PublicAccomplishment[]>>('/public/accomplishments', { params });
    return res.data.data;
  },

  /**
   * Fetch public approved GAD plans with line items
   */
  async getGADPlans(params?: { year?: number; officeId?: string }): Promise<PublicGADPlan[]> {
    const res = await api.get<ApiResponse<PublicGADPlan[]>>('/public/gad-plans', { params });
    return res.data.data;
  },

  /**
   * Fetch list of municipal offices for filtering
   */
  async getOffices(): Promise<PublicOffice[]> {
    const res = await api.get<ApiResponse<(PublicOffice & { officeName?: string })[]>>('/public/offices');
    return res.data.data.map(row => ({ ...row, name: row.officeName ?? row.name }));
  },

  /**
   * Fetch list of 25 barangays for filtering
   */
  async getBarangays(): Promise<PublicBarangay[]> {
    const res = await api.get<ApiResponse<(PublicBarangay & { barangayName?: string })[]>>('/public/barangays');
    return res.data.data.map(row => ({ ...row, name: row.barangayName ?? row.name }));
  },

  /**
   * Submit citizen GAD inquiry or feedback
   */
  async submitFeedback(payload: PublicFeedbackPayload): Promise<{ message: string }> {
    const res = await api.post<ApiResponse<{ message: string }>>('/public/feedback', payload);
    return res.data.data;
  },
};
