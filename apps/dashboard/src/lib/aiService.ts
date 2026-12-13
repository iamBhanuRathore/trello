import type {
  AiCopilotStatus,
  PrDescriptionResult,
  PrDescriptionTone,
  TaskSummaryResult,
  VelocityForecastResult,
} from '@boardly/shared-types';
import { api } from './api';
export { formatTaskSummaryComment } from './aiFormatters';

export const aiService = {
  getStatus: async (): Promise<AiCopilotStatus> => {
    const res = await api.get<AiCopilotStatus>('/ai/status');
    return res.data;
  },

  summarizeCard: async (cardId: string): Promise<TaskSummaryResult> => {
    const res = await api.post<TaskSummaryResult>(`/ai/cards/${cardId}/summarize`);
    return res.data;
  },

  generatePrDescription: async (
    cardId: string,
    options?: { baseBranch?: string; tone?: PrDescriptionTone }
  ): Promise<PrDescriptionResult> => {
    const res = await api.post<PrDescriptionResult>(
      `/ai/cards/${cardId}/pr-description`,
      options ?? {}
    );
    return res.data;
  },

  forecastProjectVelocity: async (
    projectId: string,
    targetBacklogPoints?: number
  ): Promise<VelocityForecastResult> => {
    const body =
      targetBacklogPoints !== undefined && Number.isFinite(targetBacklogPoints)
        ? { targetBacklogPoints }
        : {};
    const res = await api.post<VelocityForecastResult>(
      `/ai/projects/${projectId}/velocity-forecast`,
      body
    );
    return res.data;
  },
};
