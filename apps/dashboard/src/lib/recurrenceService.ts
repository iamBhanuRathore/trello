import { api } from './api';
import type { CardRecurrenceRule, UpsertRecurrenceInput } from '@boardly/shared-types';

export const recurrenceService = {
  async getForCard(cardId: string): Promise<CardRecurrenceRule | null> {
    const res = await api.get(`/cards/${cardId}/recurrence`);
    return res.data;
  },

  async upsert(cardId: string, input: UpsertRecurrenceInput): Promise<CardRecurrenceRule> {
    const res = await api.put(`/cards/${cardId}/recurrence`, input);
    return res.data;
  },

  async triggerNow(cardId: string): Promise<{ id: string; title: string; listId: string }> {
    const res = await api.post(`/cards/${cardId}/recurrence/trigger`);
    return res.data;
  },

  async remove(cardId: string): Promise<void> {
    await api.delete(`/cards/${cardId}/recurrence`);
  },
};
