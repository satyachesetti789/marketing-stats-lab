import { describe, expect, it } from 'vitest';
import { parseStoredIds, parseRouteHash, toggleId } from '../utils/progress';
import { ROADMAP_PHASES, type LabId } from '../data/roadmap';

const LAB_IDS = new Set<string>(['ab', 'mmm', 'reach', 'incrementality']);
const TOPIC_IDS = new Set(ROADMAP_PHASES.flatMap((p) => p.topics.map((t) => t.id)));

describe('stored progress sanitization', () => {
  it('drops unknown IDs, non-strings, and duplicates', () => {
    const raw = JSON.stringify(['ab', 'ab', 'evil-id', 7, null, 'reach', '__proto__']);
    expect(parseStoredIds(raw, LAB_IDS)).toEqual(['ab', 'reach']);
  });

  it('handles corrupt JSON, wrong shapes, and null gracefully', () => {
    expect(parseStoredIds('{not json', LAB_IDS)).toEqual([]);
    expect(parseStoredIds('{"ab":true}', LAB_IDS)).toEqual([]);
    expect(parseStoredIds(null, LAB_IDS)).toEqual([]);
  });

  it('validates every roadmap topic link and ID', () => {
    const validLabs = new Set<LabId>(['ab', 'mmm', 'reach', 'incrementality']);
    const ids = ROADMAP_PHASES.flatMap((p) => p.topics.map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const phase of ROADMAP_PHASES) {
      for (const topic of phase.topics) {
        expect(TOPIC_IDS.has(topic.id)).toBe(true);
        if (topic.labLink) expect(validLabs.has(topic.labLink.id)).toBe(true);
      }
    }
  });

  it('toggles only known IDs', () => {
    expect(toggleId(['ab'], 'mmm', LAB_IDS)).toEqual(['ab', 'mmm']);
    expect(toggleId(['ab', 'mmm'], 'ab', LAB_IDS)).toEqual(['mmm']);
    expect(toggleId(['ab'], 'unknown', LAB_IDS)).toEqual(['ab']);
  });
});

describe('hash route parsing', () => {
  it('accepts bare and slash-prefixed hashes and falls back to home on unknown slugs', () => {
    expect(parseRouteHash('')).toBe('home');
    expect(parseRouteHash('#')).toBe('home');
    expect(parseRouteHash('#ab')).toBe('ab');
    expect(parseRouteHash('#/mmm')).toBe('mmm');
    expect(parseRouteHash('#/roadmap/')).toBe('roadmap');
    expect(parseRouteHash('#%72each')).toBe('reach');
    expect(parseRouteHash('#syllabus')).toBe('home');
    expect(parseRouteHash('#%E0%A4%A')).toBe('home');
    expect(parseRouteHash('#__proto__')).toBe('home');
  });
});
