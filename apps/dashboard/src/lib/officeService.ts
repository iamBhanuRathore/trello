import type {
  OfficeDesk,
  OfficeLayoutData,
  OfficeOccupant,
  OfficeZone,
} from '@boardly/shared-types';
import { api } from './api';

export interface OfficeStateResponse {
  layout: OfficeLayoutData;
  occupants: OfficeOccupant[];
}

export const officeService = {
  getState: async (): Promise<OfficeStateResponse> => {
    const res = await api.get<OfficeStateResponse>('/office/state');
    return res.data;
  },

  saveLayout: async (payload: {
    zones: OfficeZone[];
    desks: OfficeDesk[];
  }): Promise<OfficeLayoutData> => {
    const res = await api.put<OfficeLayoutData>('/office/layout', payload);
    return res.data;
  },

  resetLayout: async (): Promise<OfficeLayoutData> => {
    const res = await api.delete<OfficeLayoutData>('/office/layout');
    return res.data;
  },
};
