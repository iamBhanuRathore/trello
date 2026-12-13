export type AiCopilotMode = 'llm' | 'heuristic';

export type AiConfiguredProvider = 'auto' | 'gemini' | 'openai' | 'heuristic';

export interface AiCopilotStatus {
  configuredProvider: AiConfiguredProvider;
  effectiveMode: AiCopilotMode;
  model: string;
}

export interface TaskSummaryProgress {
  subtasksDone: number;
  subtasksTotal: number;
  checklistDone: number;
  checklistTotal: number;
  commentsCount: number;
  gitLinksCount: number;
}

export interface TaskSummaryResult {
  cardId: string;
  key: string | null;
  title: string;
  headline: string;
  overview: string;
  highlights: string[];
  openActionItems: string[];
  risks: string[];
  progress: TaskSummaryProgress;
  mode: AiCopilotMode;
  model: string;
  fallbackReason?: string;
  generatedAt: string;
}

export type VelocityTrendDirection = 'accelerating' | 'steady' | 'slowing' | 'insufficient_data';

export type SprintTrajectoryStatus = 'on_track' | 'at_risk' | 'ahead' | 'no_active_sprint';

export interface SprintVelocityForecastBand {
  conservativePoints: number;
  expectedPoints: number;
  optimisticPoints: number;
}

export interface ActiveSprintForecastAssessment {
  sprintId: string;
  sprintName: string;
  trajectory: SprintTrajectoryStatus;
  completionRatePercent: number;
  elapsedPercent: number;
  remainingPoints: number;
  daysRemaining: number;
}

export interface VelocityForecastResult {
  projectId: string;
  projectName: string;
  sampleSprints: number;
  historicalAveragePoints: number;
  weightedAveragePoints: number;
  trendSlopePerSprint: number;
  trendDirection: VelocityTrendDirection;
  nextSprintForecast: SprintVelocityForecastBand;
  recommendedCommitmentPoints: number;
  targetBacklogPoints: number;
  estimatedSprintsToClearTarget: number | null;
  activeSprintAssessment: ActiveSprintForecastAssessment | null;
  narrative: string;
  risks: string[];
  recommendations: string[];
  mode: AiCopilotMode;
  model: string;
  fallbackReason?: string;
  generatedAt: string;
}

export type PrDescriptionTone = 'concise' | 'detailed';

export interface PrDescriptionResult {
  cardId: string;
  key: string | null;
  title: string;
  markdown: string;
  checklist: string[];
  linkedRefs: string[];
  mode: AiCopilotMode;
  model: string;
  fallbackReason?: string;
  generatedAt: string;
}
