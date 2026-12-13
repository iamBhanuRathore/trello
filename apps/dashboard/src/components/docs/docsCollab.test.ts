import { describe, it, expect } from 'bun:test';
import { colorForUserId, DOC_CURSOR_PALETTE } from '@boardly/shared-types';
import { SLASH_COMMANDS } from './SlashCommandMenu';

describe('Collaborative docs helpers', () => {
  it('assigns deterministic cursor palette colors per userId', () => {
    const c1 = colorForUserId('user-alex-123');
    const c2 = colorForUserId('user-alex-123');
    expect(c1).toBe(c2);
    expect((DOC_CURSOR_PALETTE as readonly string[]).includes(c1)).toBe(true);
    expect(/^#[0-9a-fA-F]{6}$/.test(c1)).toBe(true);
  });

  it('includes all four dynamic embeddable blocks in slash commands', () => {
    const ids = SLASH_COMMANDS.map((c) => c.id);
    expect(ids).toContain('cardEmbed');
    expect(ids).toContain('boardEmbed');
    expect(ids).toContain('diagramEmbed');
    expect(ids).toContain('codeRunnerEmbed');
  });
});
