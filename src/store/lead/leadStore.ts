import { createSessionStore as create } from "@/lib/sessionStores";
import {
  getLeadById as getLeadByIdApi,
  getLeads as getLeadsApi,
} from "@/services/lead/leadServices";
import { showApiErrorToast } from "@/lib/apiToast";
import { parseLeadsListResponse } from "@/lib/parseLeadsListResponse";
import type { GetLeadByIdResponse, GetLeadsQuery, LeadApiModel } from "@/types";

function leadFromByIdData(
  data: NonNullable<GetLeadByIdResponse["data"]>,
): LeadApiModel | null {
  if ("lead" in data && data.lead) return data.lead;
  return data as LeadApiModel;
}

let listRequest = 0;
let detailRequest = 0;

interface LeadStoreState {
  leads: LeadApiModel[];
  selectedLead: LeadApiModel | null;
  page: number;
  limit: number;
  total: number;
  isFetching: boolean;
  isFetchingDetail: boolean;
  /** True when the last list fetch failed (vs. genuinely returning no rows). */
  loadError: boolean;
  fetchLeads: (query?: GetLeadsQuery) => Promise<void>;
  setPage: (page: number) => void;
  fetchLeadById: (leadId: number | string) => Promise<LeadApiModel>;
  clearSelectedLead: () => void;
}

export const useLeadStore = create<LeadStoreState>((set, get) => ({
  leads: [],
  selectedLead: null,
  page: 1,
  limit: 20,
  total: 0,
  isFetching: false,
  isFetchingDetail: false,
  loadError: false,

  setPage: (page) => set({ page }),

  fetchLeads: async (query = {}) => {
    const request = ++listRequest;
    const { page: currentPage, limit: currentLimit } = get();
    const page = query.page ?? currentPage;
    const limit = query.limit ?? currentLimit;
    set({ isFetching: true, loadError: false });
    try {
      const response = await getLeadsApi({
        ...query,
        page,
        limit,
      });
      if (request !== listRequest) return;
      if (!response.success) {
        showApiErrorToast(response);
        set({ loadError: true });
        return;
      }
      const parsed = parseLeadsListResponse(response, page, limit);
      if (!parsed) {
        showApiErrorToast(response);
        set({ loadError: true });
        return;
      }
      set({
        leads: parsed.leads,
        page: parsed.page,
        limit: parsed.limit,
        total: parsed.total,
        loadError: false,
      });
    } catch (error) {
      // Keep whatever leads were already loaded; just flag the failure.
      if (request === listRequest) {
        showApiErrorToast(error);
        set({ loadError: true });
      }
    } finally {
      if (request === listRequest) set({ isFetching: false });
    }
  },

  fetchLeadById: async (leadId) => {
    const request = ++detailRequest;
    set({ isFetchingDetail: true });
    try {
      const response = await getLeadByIdApi(leadId);
      const lead = response.data ? leadFromByIdData(response.data) : null;
      if (!response.success || !lead) {
        showApiErrorToast(response);
        return Promise.reject(response);
      }
      if (request === detailRequest) set({ selectedLead: lead });
      return lead;
    } finally {
      if (request === detailRequest) set({ isFetchingDetail: false });
    }
  },

  clearSelectedLead: () => { ++detailRequest; set({ selectedLead: null, isFetchingDetail: false }); },
}));
