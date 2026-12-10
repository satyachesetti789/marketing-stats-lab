// @vitest-environment jsdom
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { HeroDemo } from '../components/HeroDemo';
import { PersonDot } from '../components/kit';
import { AbTestLab } from '../components/labs/AbTestLab';
import { AdMemoryLab } from '../components/labs/AdMemoryLab';
import { IncrementalityLab } from '../components/labs/IncrementalityLab';
import { ReachLab } from '../components/labs/ReachLab';
import { ROADMAP_PHASES } from '../data/roadmap';

const noop = () => {};

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = '';
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('StrictMode double-invocation regressions', () => {
  it('HeroDemo advances exactly one 4-per-arm batch per interval tick', () => {
    vi.useFakeTimers();
    render(
      <StrictMode>
        <HeroDemo />
      </StrictMode>
    );
    expect(screen.getByText('0 visitors')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(90);
    });
    // Previously nested setConvA/setConvB inside setN updater double-counted sign-ups under StrictMode.
    expect(screen.getByText('8 visitors')).toBeTruthy();
    const signUpLabels = screen.getAllByText(/sign-ups ·/);
    for (const el of signUpLabels) {
      const n = Number(el.textContent!.split(' ')[0].replace(/,/g, ''));
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(4);
    }
  });

  it('AbTestLab adds each scheduled batch once and keeps planning readout seed-invariant', () => {
    vi.useFakeTimers();
    render(
      <StrictMode>
        <AbTestLab onComplete={noop} />
      </StrictMode>
    );
    // Pre-data: no fake n=10 p-value.
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    const planningBefore = screen.getByLabelText('Design planning at target sample size').textContent;
    expect(planningBefore).toContain('Power to detect true gap');

    fireEvent.click(screen.getByRole('button', { name: /Run test/i }));
    act(() => {
      vi.advanceTimersByTime(45);
    });
    // Default target = 500 -> batch = ceil(500/120) = 5 visitors per arm (not 10).
    const perArm = screen.getAllByText(/sign-ups out of 5 visitors/);
    expect(perArm).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Reset and draw a fresh sample' }));
    const planningAfter = screen.getByLabelText('Design planning at target sample size').textContent;
    expect(planningAfter).toBe(planningBefore);
  });

  it('AbTestLab switches CI level with alpha and reports A/A design power = alpha', () => {
    render(<AbTestLab onComplete={noop} />);
    fireEvent.click(screen.getByRole('button', { name: /1% · 99% CI/ }));
    const planning = screen.getByLabelText('Design planning at target sample size').textContent;
    expect(planning).toContain('Power to detect true gap');

    fireEvent.click(screen.getByRole('button', { name: 'Make identical' }));
    const aaPlan = screen.getByLabelText('Design planning at target sample size');
    expect(within(aaPlan).getByText('1.0%')).toBeTruthy();
    expect(within(aaPlan).getByText('No true gap')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Run 100 identical tests/i }));
    expect(document.body.textContent).toMatch(/of 100 identical tests produced a "significant winner"/);
  });

  it('ReachLab serves one impression per +1 click under StrictMode, resets, and replays', () => {
    render(
      <StrictMode>
        <ReachLab onComplete={noop} />
      </StrictMode>
    );
    const plusOne = screen.getByRole('button', { name: '+1' });
    fireEvent.click(plusOne);
    fireEvent.click(plusOne);
    const counter = () =>
      Array.from(document.querySelectorAll('div')).find(
        (el) => el.children.length === 3 && /attempted · .* placed · .* unplaced/.test(el.textContent ?? '')
      )!.textContent!;
    const reachTile = () => screen.getByText('Reach').parentElement!.querySelector('.font-display')!.textContent;
    const histLabel = () => document.querySelector('[aria-label^="Exposure counts 0 to 8+:"]')!.getAttribute('aria-label');

    expect(counter()).toBe('2 attempted · 2 placed · 0 unplaced');

    const capSwitch = screen.getByRole('switch');
    expect(capSwitch.getAttribute('aria-checked')).toBe('false');

    // Five uncapped draws on this audience: record reach & exposure histogram.
    for (let i = 0; i < 3; i++) fireEvent.click(plusOne);
    expect(counter()).toBe('5 attempted · 5 placed · 0 unplaced');
    const reachFirst = reachTile();
    const histFirst = histLabel();

    // Replay same audience reproduces the exact same 5-draw trajectory.
    fireEvent.click(screen.getByRole('button', { name: /Replay same audience/i }));
    expect(counter()).toBe('0 attempted · 0 placed · 0 unplaced');
    for (let i = 0; i < 5; i++) fireEvent.click(plusOne);
    expect(counter()).toBe('5 attempted · 5 placed · 0 unplaced');
    expect(reachTile()).toBe(reachFirst);
    expect(histLabel()).toBe(histFirst);

    // Cap switch exposes switch semantics and tracks capped attempts.
    fireEvent.click(capSwitch);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    for (let i = 0; i < 3; i++) fireEvent.click(plusOne);
    expect(counter()).toMatch(/^8 attempted · \d+ placed · \d+ unplaced$/);

    // New audience clears all counters (and reseeds weights + attempt stream).
    fireEvent.click(screen.getByRole('button', { name: /New audience/i }));
    expect(counter()).toBe('0 attempted · 0 placed · 0 unplaced');
  });
});

describe('Lab 02 / Lab 04 math & keyboard behavior', () => {
  it('AdMemoryLab shows equal $160k plans, supports keyboard week edits, and handles weekly=8', () => {
    render(<AdMemoryLab onComplete={noop} />);
    expect(document.body.textContent).toContain('Same $160k budget (32 × $5k)');
    expect(document.body.textContent).not.toContain('$240k');

    const week1 = screen.getByRole('button', { name: /^Week 1: \$10k spend/ });
    fireEvent.keyDown(week1, { key: 'Enter' });
    expect(screen.getByRole('button', { name: /^Week 1: \$15k spend/ })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('button', { name: /^Week 1: \$15k spend/ }), { key: 'Delete' });
    expect(screen.getByRole('button', { name: /^Week 1: \$10k spend/ })).toBeTruthy();

    const explorer = screen.getByRole('slider', { name: 'Spend this week' });
    fireEvent.change(explorer, { target: { value: '8' } });
    expect(screen.getByText(/At the \$40k chart edge/)).toBeTruthy();
    // Increment bars must never exceed 100% of the peak increment.
    const bars = Array.from(document.querySelectorAll('[title^="Unit "] > div:nth-child(2)')) as HTMLElement[];
    expect(bars.length).toBe(8);
    for (const bar of bars) {
      expect(parseFloat(bar.style.height)).toBeLessThanOrEqual(36.001);
    }
  });

  it('IncrementalityLab separates baseline vs caused shares and applies 60% margin break-even', () => {
    render(
      <StrictMode>
        <IncrementalityLab onComplete={noop} />
      </StrictMode>
    );
    expect((screen.getByLabelText('Gross margin') as HTMLInputElement).value).toBe('60');
    expect(screen.getAllByText(/1\.67×/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Break-even iROAS = 1 \/ 0\.60/)).toBeTruthy();

    const allPer10 = screen.getAllByText(/^≈\d+ of 10$/);
    expect(allPer10).toHaveLength(2);
    const values = allPer10.map((el) => Number(el.textContent!.match(/\d+/)![0]));
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(10);
    }
    // Default seed has 0 <= holdout <= reported, so baseline + caused partition 10.
    expect(values[0] + values[1]).toBe(10);

    fireEvent.click(screen.getByRole('button', { name: /Under the hood/ }));
    const liveLine = () => document.body.textContent!.match(/Live: exposed ([\s\S]+)/)?.[1];
    const before = liveLine();
    expect(before).toContain('95% Newcombe CI [');
    fireEvent.click(screen.getByRole('button', { name: /Re-run test/i }));
    const after = liveLine();
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);

    fireEvent.change(screen.getByLabelText('Gross margin'), { target: { value: '100' } });
    expect(screen.getAllByText(/revenue payback equals contribution payback|revenue payback: every incremental dollar is contribution/i).length).toBeGreaterThan(0);
  });
});

describe('shared accessibility & storage hygiene', () => {
  it('PersonDot instances never duplicate SVG clipPath ids', () => {
    const { container } = render(
      <>
        <PersonDot />
        <PersonDot mark="check" />
        <PersonDot intent />
      </>
    );
    const ids = Array.from(container.querySelectorAll('clipPath')).map((el) => el.id);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(id).toMatch(/^pd-clip-/);
  });

  it('Predict and UnderTheHood expose pressed / expanded state', () => {
    render(<AbTestLab onComplete={noop} />);
    const predictBtn = screen.getByRole('button', { name: 'About half the time' });
    expect(predictBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(predictBtn);
    expect(predictBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('group', { name: /20% better than A\. At 500 visitors per version/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Well-powered' }));
    expect(screen.getByRole('group', { name: /25% better than A\. At 5,000 visitors per version/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'About half the time' }).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Identical versions' }));
    expect(screen.getByRole('group', { name: /same rate\. At 2,000 visitors per version, how often will the test declare a winner anyway\?/ })).toBeTruthy();

    const hood = screen.getByRole('button', { name: /Under the hood/ });
    expect(hood.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(hood);
    expect(hood.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(hood.getAttribute('aria-controls')!)).toBeTruthy();
  });

  it('App ignores corrupt, duplicate, and unknown stored lab IDs', () => {
    window.localStorage.setItem('signallab_labs_v2', JSON.stringify(['ab', 'ab', 'made-up', 9, null]));
    window.localStorage.setItem('signallab_topics_v2', '{broken');
    render(<App />);
    const totalTopics = ROADMAP_PHASES.reduce((sum, ph) => sum + ph.topics.length, 0);
    expect(document.body.textContent).toContain(`1 of 4 labs completed · 0 of ${totalTopics} syllabus topics ticked`);
  });
});
