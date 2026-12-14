import type {
  CustomFieldDefinition,
  CustomFieldOption,
  CustomFieldType,
  CustomFieldValue,
} from '@boardly/shared-types';
import { api } from './api';

export interface CreateCustomFieldPayload {
  name: string;
  type: CustomFieldType;
  scope?: 'board' | 'org';
  showOnCard?: boolean;
  options?: Array<{ id?: string; label: string; color?: string }>;
}

export interface UpdateCustomFieldPayload {
  name?: string;
  showOnCard?: boolean;
  position?: number;
  options?: Array<Partial<CustomFieldOption> & { label: string }>;
}

export const customFieldsService = {
  async listForBoard(boardId: string): Promise<CustomFieldDefinition[]> {
    const res = await api.get(`/boards/${boardId}/custom-fields`);
    return res.data;
  },

  async create(boardId: string, payload: CreateCustomFieldPayload): Promise<CustomFieldDefinition> {
    const res = await api.post(`/boards/${boardId}/custom-fields`, payload);
    return res.data;
  },

  async update(fieldId: string, payload: UpdateCustomFieldPayload): Promise<CustomFieldDefinition> {
    const res = await api.patch(`/custom-fields/${fieldId}`, payload);
    return res.data;
  },

  async remove(fieldId: string): Promise<{ success: boolean }> {
    const res = await api.delete(`/custom-fields/${fieldId}`);
    return res.data;
  },

  async setCardValues(
    cardId: string,
    values: Record<string, CustomFieldValue>
  ): Promise<{
    customFields: Record<string, CustomFieldValue>;
    customFieldDefinitions: CustomFieldDefinition[];
  }> {
    const res = await api.patch(`/cards/${cardId}/custom-fields`, { values });
    return res.data;
  },
};
