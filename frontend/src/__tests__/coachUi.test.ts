import { describe, expect, it } from 'vitest';
import { SAMPLE_DEBRIEF, SAMPLE_GROUP } from '../lib/sampleData';

describe('v1.3.0 Sample Data & UI Contracts', () => {
  it('provides v1.3.0 14-rung grades, HOW coaching habits, and 3-moment replay strip', () => {
    expect(SAMPLE_DEBRIEF.view.fights).toHaveLength(64);
    expect(SAMPLE_DEBRIEF.view.grade).toBe('A+');
    expect(SAMPLE_DEBRIEF.view.intermediate_grade).toBe('A-');
    expect(SAMPLE_DEBRIEF.view.meter_parity_pct).toBe(100.0);
    expect(SAMPLE_DEBRIEF.view.fix?.how).toBeTruthy();
    expect(SAMPLE_DEBRIEF.view.three_moments).toHaveLength(3);
  });

  it('includes Paladin mood and 3-player v1.3.0 podium for share cards', () => {
    expect(SAMPLE_DEBRIEF.mood.pose).toBe('paladin-cheer');
    expect(SAMPLE_GROUP.view.podium).toHaveLength(3);
    expect(SAMPLE_GROUP.view.podium[1].interrupts).toBe(12);
    expect(SAMPLE_GROUP.view.podium[1].dispels).toBe(7);
  });
});
