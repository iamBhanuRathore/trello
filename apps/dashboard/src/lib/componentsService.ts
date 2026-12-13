import { api } from './api';

export interface BoardComponent {
  id: string;
  organizationId: string;
  boardId: string;
  name: string;
  description?: string | null;
  leadUserId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentRule {
  id: string;
  organizationId: string;
  projectId?: string | null;
  boardId?: string | null;
  componentId?: string | null;
  defaultRoleId?: string | null;
  defaultUserId?: string | null;
  updatedAt: string;
}

export interface AssignmentPolicy {
  allowUnassigned: boolean;
  defaultAssigneeStrategy: 'lead' | 'unassigned';
  defaultAssigneeId: string | null;
}

export interface MemberTeamRole {
  id: string;
  roleId: string;
  roleName: string;
  description?: string | null;
  createdAt: string;
}

export const componentsService = {
  async listBoardComponents(boardId: string): Promise<BoardComponent[]> {
    const res = await api.get<BoardComponent[]>('/components', { params: { boardId } });
    return res.data;
  },

  async createComponent(payload: {
    boardId: string;
    name: string;
    description?: string;
    leadUserId?: string;
  }): Promise<BoardComponent> {
    const res = await api.post<BoardComponent>('/components', payload);
    return res.data;
  },

  async updateComponent(
    id: string,
    payload: { name?: string; description?: string | null; leadUserId?: string | null }
  ): Promise<BoardComponent> {
    const res = await api.patch<BoardComponent>(`/components/${id}`, payload);
    return res.data;
  },

  async deleteComponent(id: string): Promise<void> {
    await api.delete(`/components/${id}`);
  },

  async listCardComponents(cardId: string): Promise<BoardComponent[]> {
    const res = await api.get<BoardComponent[]>(`/components/cards/${cardId}`);
    return res.data;
  },

  async attachCardComponent(cardId: string, componentId: string): Promise<void> {
    await api.post(`/components/cards/${cardId}`, { componentId });
  },

  async detachCardComponent(cardId: string, componentId: string): Promise<void> {
    await api.delete(`/components/cards/${cardId}/${componentId}`);
  },

  async listAssignmentRules(): Promise<AssignmentRule[]> {
    const res = await api.get<AssignmentRule[]>('/components/assignment-rules');
    return res.data;
  },

  async upsertAssignmentRule(payload: {
    projectId?: string;
    boardId?: string;
    componentId?: string;
    defaultRoleId?: string;
    defaultUserId?: string;
  }): Promise<AssignmentRule> {
    const res = await api.put<AssignmentRule>('/components/assignment-rules', payload);
    return res.data;
  },

  async deleteAssignmentRule(id: string): Promise<void> {
    await api.delete(`/components/assignment-rules/${id}`);
  },

  async getAssignmentPolicy(): Promise<AssignmentPolicy> {
    const res = await api.get<AssignmentPolicy>('/components/assignment-policy');
    return res.data;
  },

  async updateAssignmentPolicy(payload: Partial<AssignmentPolicy>): Promise<AssignmentPolicy> {
    const res = await api.patch<AssignmentPolicy>('/components/assignment-policy', payload);
    return res.data;
  },

  async listMemberTeamRoles(userId: string): Promise<MemberTeamRole[]> {
    const res = await api.get<MemberTeamRole[]>(`/roles/members/${userId}`);
    return res.data;
  },

  async assignMemberTeamRole(userId: string, roleId: string): Promise<void> {
    await api.post(`/roles/members/${userId}`, { roleId });
  },

  async removeMemberTeamRole(userId: string, roleId: string): Promise<void> {
    await api.delete(`/roles/members/${userId}/${roleId}`);
  },
};
