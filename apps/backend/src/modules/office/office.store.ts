import type { OfficeOccupant, OfficeWorkStatus } from '@boardly/shared-types';

interface InternalOrgOffice {
  organizationId: string;
  occupants: Map<string, OfficeOccupant>;
  socketsByUser: Map<string, Set<object>>;
}

function socketKey(socket: object): object {
  const maybe = socket as { data?: object };
  return maybe?.data && typeof maybe.data === 'object' ? maybe.data : socket;
}

class OfficeRoomRegistry {
  private orgs = new Map<string, InternalOrgOffice>();
  private socketOrgs = new WeakMap<object, Set<string>>();

  private ensureOrg(organizationId: string): InternalOrgOffice {
    let org = this.orgs.get(organizationId);
    if (!org) {
      org = {
        organizationId,
        occupants: new Map(),
        socketsByUser: new Map(),
      };
      this.orgs.set(organizationId, org);
    }
    return org;
  }

  joinOffice(organizationId: string, occupant: OfficeOccupant, socket: object): OfficeOccupant[] {
    const org = this.ensureOrg(organizationId);
    const existing = org.occupants.get(occupant.userId);
    org.occupants.set(
      occupant.userId,
      existing ? { ...existing, ...occupant, updatedAt: Date.now() } : occupant
    );

    const conn = socketKey(socket);
    let userSockets = org.socketsByUser.get(occupant.userId);
    if (!userSockets) {
      userSockets = new Set();
      org.socketsByUser.set(occupant.userId, userSockets);
    }
    userSockets.add(conn);

    let joinedOrgs = this.socketOrgs.get(conn);
    if (!joinedOrgs) {
      joinedOrgs = new Set();
      this.socketOrgs.set(conn, joinedOrgs);
    }
    joinedOrgs.add(organizationId);

    return this.listOccupants(organizationId);
  }

  moveOccupant(
    organizationId: string,
    userId: string,
    patch: { x: number; y: number; deskId: string | null; zoneId: string | null }
  ): { ok: boolean; reason?: string; occupants: OfficeOccupant[] } {
    const org = this.orgs.get(organizationId);
    if (!org) return { ok: false, reason: 'Not in office', occupants: [] };
    const existing = org.occupants.get(userId);
    if (!existing)
      return { ok: false, reason: 'Not in office', occupants: this.listOccupants(organizationId) };

    if (patch.deskId) {
      for (const other of org.occupants.values()) {
        if (other.userId !== userId && other.deskId === patch.deskId) {
          return {
            ok: false,
            reason: 'Desk is currently occupied',
            occupants: this.listOccupants(organizationId),
          };
        }
      }
    }

    org.occupants.set(userId, {
      ...existing,
      x: patch.x,
      y: patch.y,
      deskId: patch.deskId,
      zoneId: patch.zoneId,
      updatedAt: Date.now(),
    });
    return { ok: true, occupants: this.listOccupants(organizationId) };
  }

  updateStatus(
    organizationId: string,
    userId: string,
    status: OfficeWorkStatus,
    customNote?: string
  ): OfficeOccupant[] {
    const org = this.orgs.get(organizationId);
    if (!org) return [];
    const existing = org.occupants.get(userId);
    if (!existing) return this.listOccupants(organizationId);

    org.occupants.set(userId, {
      ...existing,
      status,
      customNote: customNote !== undefined ? customNote.slice(0, 80) : existing.customNote,
      updatedAt: Date.now(),
    });
    return this.listOccupants(organizationId);
  }

  leaveOffice(organizationId: string, userId: string, socket: object): OfficeOccupant[] {
    const org = this.orgs.get(organizationId);
    if (!org) return [];
    const conn = socketKey(socket);
    const userSockets = org.socketsByUser.get(userId);
    userSockets?.delete(conn);
    this.socketOrgs.get(conn)?.delete(organizationId);

    if (!userSockets || userSockets.size === 0) {
      org.socketsByUser.delete(userId);
      org.occupants.delete(userId);
    }

    if (org.occupants.size === 0) {
      this.orgs.delete(organizationId);
      return [];
    }
    return this.listOccupants(organizationId);
  }

  leaveAllForSocket(
    socket: object,
    userId: string
  ): { organizationId: string; occupants: OfficeOccupant[] }[] {
    const conn = socketKey(socket);
    const orgIds = this.socketOrgs.get(conn);
    if (!orgIds || orgIds.size === 0) return [];
    const out: { organizationId: string; occupants: OfficeOccupant[] }[] = [];
    for (const orgId of Array.from(orgIds)) {
      const occupants = this.leaveOffice(orgId, userId, conn);
      out.push({ organizationId: orgId, occupants });
    }
    return out;
  }

  getOccupant(organizationId: string, userId: string): OfficeOccupant | null {
    return this.orgs.get(organizationId)?.occupants.get(userId) ?? null;
  }

  hasOccupant(organizationId: string, userId: string): boolean {
    return this.orgs.get(organizationId)?.occupants.has(userId) ?? false;
  }

  listOccupants(organizationId: string): OfficeOccupant[] {
    const org = this.orgs.get(organizationId);
    if (!org) return [];
    return Array.from(org.occupants.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  resetForTests(): void {
    this.orgs.clear();
    this.socketOrgs = new WeakMap<object, Set<string>>();
  }
}

export const officeStore = new OfficeRoomRegistry();
