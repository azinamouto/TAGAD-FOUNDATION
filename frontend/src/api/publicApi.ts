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

export type PublicPlace = { code: string; barangayName: string };
export type PopulationRelease = {
  releaseId: string;
  period: string;
  publishedAt: string;
  rows: (PublicPlace & { male: number | null; female: number | null })[];
};

export const publicApi = {
  async getPopulation(signal: AbortSignal) {
    const response = await api.get<ApiResponse<PopulationRelease[]> & { meta?: { barangays?: PublicPlace[] } }>('/public/population', { signal });
    const releases = response.data.data;
    if (!Array.isArray(releases) || releases.some(report =>
      !report.releaseId || !report.period || !Number.isFinite(Date.parse(report.publishedAt)) ||
      !Array.isArray(report.rows) || report.rows.length !== 25 || new Set(report.rows.map(row => row.code)).size !== 25 ||
      !report.rows.some(row => row.male !== null) ||
      report.rows.some(row => !row.code || !row.barangayName ||
        !((row.male === null && row.female === null) ||
          (Number.isSafeInteger(row.male) && row.male! >= 0 && Number.isSafeInteger(row.female) && row.female! >= 0)))
    )) throw new Error('Invalid population report');
    const directory: PublicPlace[] = response.data.meta?.barangays ?? [];
    if (!Array.isArray(directory) || directory.some(place => !place.code || !place.barangayName)) {
      throw new Error('Invalid barangay list');
    }
    return { releases, directory };
  },

  /**
   * Fetch executive public dashboard metrics (summary, sector, barangay)
   */
  async getDashboard(year?: number, signal?: AbortSignal): Promise<PublicDashboardData> {
    const params = year ? { year } : {};
    const res = await api.get<ApiResponse<PublicDashboardData>>('/public/dashboard', { params, signal });
    return res.data.data;
  },

  /**
   * Fetch aggregated demographic metrics (zero PII)
   */
  async getDemographics(params?: { year?: number; barangayId?: string }, signal?: AbortSignal): Promise<PublicDemographicsData> {
    const res = await api.get<ApiResponse<PublicDemographicsData>>('/public/demographics', { params, signal });
    return res.data.data;
  },

  /**
   * Fetch public GAD programs (ACTIVE or COMPLETED)
   */
  async getPrograms(params?: { year?: number; sector?: string }, signal?: AbortSignal): Promise<PublicProgram[]> {
    const res = await api.get<ApiResponse<PublicProgram[]>>('/public/programs', { params, signal });
    return res.data.data;
  },

  /**
   * Fetch public GAD accomplishments feed
   */
  async getAccomplishments(params?: { year?: number; quarter?: number }, signal?: AbortSignal): Promise<PublicAccomplishment[]> {
    const res = await api.get<ApiResponse<PublicAccomplishment[]>>('/public/accomplishments', { params, signal });
    return res.data.data;
  },

  /**
   * Fetch public approved GAD plans with line items
   */
  async getGADPlans(params?: { year?: number; officeId?: string }, signal?: AbortSignal): Promise<PublicGADPlan[]> {
    const res = await api.get<ApiResponse<PublicGADPlan[]>>('/public/gad-plans', { params, signal });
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
