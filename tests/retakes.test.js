import { describe, it, expect, vi, afterEach } from 'vitest';
import { splitWords } from '../src/words';
import { sentenceStarts, sentenceTarget, createGestureController, DEFAULT_SHORTCUTS, validShortcuts } from '../src/retakes';

describe('sentence boundaries in renderer word coordinates', () => {
  it.each([
    ['One two. Three four! Last question?', [0, 2, 4]],
    ['Dr. Smith paid 3.14 pounds. Next sentence.', [0, 5]],
    ['Mr. Jones met Prof. Smith. Then left.', [0, 5]],
    ['J. R. Smith speaks. Next.', [0, 4]],
    ['Use e.g. a tripod. Now film.', [0, 4]],
    ['He said “Go now!” Then stopped.', [0, 4]],
    ['Wait... Then speak. Final words', [0, 1, 3]],
    ['No punctuation\n\nNew paragraph\nLast line', [0, 2, 4]],
    ['', []],
    ['  \n\n', []],
    ['Only one sentence', [0]],
  ])('%s', (text, starts) => expect(sentenceStarts(text)).toEqual(starts));
  it('uses the same CJK segmentation as display', () => {
    const first = '今日はいい天気ですね。';
    expect(sentenceStarts(first + '二行目です。', 'ja-JP')).toEqual([0, splitWords(first).words.length]);
  });
  it('clamps before start, after end and previous at first sentence', () => {
    const starts = [0, 3, 7];
    expect(sentenceTarget(starts, -1)).toBe(0);
    expect(sentenceTarget(starts, 5)).toBe(3);
    expect(sentenceTarget(starts, 3)).toBe(3);
    expect(sentenceTarget(starts, 99)).toBe(7);
    expect(sentenceTarget(starts, 99, true)).toBe(3);
    expect(sentenceTarget(starts, 0, true)).toBe(0);
    expect(sentenceTarget([], 0)).toBe(-1);
  });
});

describe('physical key gestures', () => {
  afterEach(() => vi.useRealTimers());
  const event = (extra = {}) => ({ key: 'r', code: 'KeyR', preventDefault: vi.fn(), ...extra });
  function setup() {
    vi.useFakeTimers();
    const fire = vi.fn();
    const controller = createGestureController(() => DEFAULT_SHORTCUTS, fire);
    const tap = () => { controller.keydown(event()); controller.keyup(event()); };
    return { fire, controller, tap };
  }
  it('waits for the double tap window before a single retake', () => {
    const { fire, tap } = setup(); tap();
    vi.advanceTimersByTime(279); expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(fire.mock.calls).toEqual([['retake']]);
  });
  it('double tap triggers previous only', () => {
    const { fire, tap } = setup(); tap(); vi.advanceTimersByTime(100); tap();
    vi.runAllTimers(); expect(fire.mock.calls).toEqual([['previous']]);
  });
  it('hold and repeated keydowns trigger reset once without taps', () => {
    const { fire, controller } = setup(); controller.keydown(event());
    for (let i = 0; i < 20; i++) controller.keydown(event({ repeat: true }));
    vi.advanceTimersByTime(900); controller.keyup(event()); vi.runAllTimers();
    expect(fire.mock.calls).toEqual([['reset']]);
  });
  it('second tap held down cancels the first single tap', () => {
    const { fire, controller, tap } = setup(); tap(); vi.advanceTimersByTime(100);
    controller.keydown(event()); vi.advanceTimersByTime(700); controller.keyup(event());
    vi.runAllTimers(); expect(fire.mock.calls).toEqual([['reset']]);
  });
  it('alternative reset works with a short press', () => {
    const { fire, controller } = setup(); controller.keydown(event({ shiftKey: true }));
    controller.keyup(event({ shiftKey: true })); expect(fire).toHaveBeenCalledWith('resetAlternative');
  });
  it('blur or focus into an editor cancels pending gestures', () => {
    const { fire, controller, tap } = setup(); tap(); controller.cancel(); vi.runAllTimers();
    controller.keydown(event()); controller.keydown(event({ target: { closest: () => ({}) } }));
    vi.runAllTimers(); expect(fire).not.toHaveBeenCalled();
  });
  it('leaves arrows and upstream shortcuts untouched', () => {
    const { controller } = setup();
    for (const key of ['ArrowUp', 'ArrowDown', 'v', 'p', '?']) {
      const e = event({ key }); expect(controller.keydown(e)).toBe(false);
      expect(e.preventDefault).not.toHaveBeenCalled();
    }
  });
  it('supports configurable scroll shortcuts while keeping default arrows native', () => {
    vi.useFakeTimers(); const fire = vi.fn();
    const bindings = { ...DEFAULT_SHORTCUTS, scrollUp: { key: 'u', gesture: 'tap' } };
    const controller = createGestureController(() => bindings, fire);
    expect(controller.keydown(event({ key: 'ArrowDown' }))).toBe(false);
    controller.keydown(event({ key: 'u', code: 'KeyU' }));
    controller.keyup(event({ key: 'u', code: 'KeyU' }));
    expect(fire.mock.calls).toEqual([['scrollUp']]);
  });
  it('validates persisted settings and collisions', () => {
    expect(validShortcuts(DEFAULT_SHORTCUTS)).toBe(true);
    expect(validShortcuts(null)).toBe(false);
    expect(validShortcuts({ ...DEFAULT_SHORTCUTS, previous: DEFAULT_SHORTCUTS.retake })).toBe(false);
    expect(validShortcuts({ ...DEFAULT_SHORTCUTS, retake: { key: 'v', gesture: 'tap' } })).toBe(false);
  });
});
