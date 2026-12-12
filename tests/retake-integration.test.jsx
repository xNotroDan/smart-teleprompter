import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import SmartTeleprompter from '../src/App';
const instances = [];
class Recognizer {
  constructor() { instances.push(this); this.start = vi.fn(); this.abort = vi.fn(); this.stop = vi.fn(); }
}
const words = 'First sentence ends. Another sentence here. Last final sentence.';
const latest = () => instances.at(-1);
const highlighted = container => [...container.querySelectorAll('[id^="word-"]')].find(el => el.style.backgroundColor && el.style.backgroundColor !== 'transparent')?.id;
function speak(rec, transcript) {
  const result = [{ transcript }]; result.isFinal = true;
  act(() => rec.onresult({ results: [result] }));
}
async function tap(key = 'r', options = {}) {
  fireEvent.keyDown(window, { key, code: 'Key' + key.toUpperCase(), ...options });
  fireEvent.keyUp(window, { key, code: 'Key' + key.toUpperCase(), ...options });
}
async function single() {
  await tap(); await act(() => new Promise(resolve => setTimeout(resolve, 310)));
}
async function setup() {
  const view = render(<SmartTeleprompter />);
  await waitFor(() => expect(view.container.querySelector('#word-5')).toBeTruthy());
  fireEvent.click(view.container.querySelector('#word-5'));
  fireEvent.click(view.getAllByLabelText('Microphone')[0]);
  await waitFor(() => expect(latest().start).toHaveBeenCalled());
  return view;
}
describe('retakes with Chrome recognition sessions', () => {
  beforeEach(() => {
    localStorage.clear(); instances.length = 0;
    localStorage.setItem('tp_settings_v1', JSON.stringify({ text: words }));
    window.SpeechRecognition = Recognizer; window.webkitSpeechRecognition = Recognizer;
  });
  afterEach(cleanup);
  it('restarts at the first word, rejects queued results, and supports repeated retakes', async () => {
    const { container } = await setup();
    const old = latest(); const queued = old.onresult; const oldEnd = old.onend;
    await single();
    expect(highlighted(container)).toBe('word-3');
    expect(old.abort).toHaveBeenCalled(); expect(old.onresult).toBeNull();
    const fresh = latest(); expect(fresh).not.toBe(old);
    await waitFor(() => expect(fresh.start).toHaveBeenCalled());
    const result = [{ transcript: 'Last final sentence' }]; result.isFinal = true;
    act(() => { queued({ results: [result] }); oldEnd(); });
    expect(latest()).toBe(fresh); expect(highlighted(container)).toBe('word-3');
    speak(fresh, 'Another'); expect(highlighted(container)).toBe('word-3');
    speak(fresh, 'sentence'); expect(highlighted(container)).toBe('word-4');
    await single(); expect(highlighted(container)).toBe('word-3');
    const second = latest(); speak(second, 'Another sentence');
    expect(highlighted(container)).toBe('word-4');
    await single(); expect(highlighted(container)).toBe('word-3');
  });
  it('uses the position at pedal-down even if pending speech advances during the gesture window', async () => {
    const { container } = await setup();
    await tap();
    speak(latest(), 'Last final');
    expect(highlighted(container)).toBe('word-7');
    await act(() => new Promise(resolve => setTimeout(resolve, 310)));
    expect(highlighted(container)).toBe('word-3');
  });
  it('double tap goes to the previous sentence without firing a single retake', async () => {
    const { container } = await setup();
    const count = instances.length;
    await tap(); await tap();
    await act(() => new Promise(resolve => setTimeout(resolve, 310)));
    expect(highlighted(container)).toBe('word-0'); expect(instances).toHaveLength(count + 1);
    speak(latest(), 'First'); expect(highlighted(container)).toBe('word-0');
  });
  it('hold resets once, suppresses repeats and keeps the microphone enabled', async () => {
    const { container } = await setup(); const count = instances.length;
    fireEvent.keyDown(window, { key: 'r', code: 'KeyR' });
    fireEvent.keyDown(window, { key: 'r', code: 'KeyR', repeat: true });
    await act(() => new Promise(resolve => setTimeout(resolve, 740)));
    fireEvent.keyUp(window, { key: 'r', code: 'KeyR' });
    expect(highlighted(container)).toBe('word-0'); expect(instances).toHaveLength(count + 1);
    speak(latest(), 'First sentence'); expect(highlighted(container)).toBe('word-1');
  });
  it('alternative reset preserves voice tracking; toolbar reset invalidates old results', async () => {
    const view = await setup(); await tap('r', { shiftKey: true });
    expect(highlighted(view.container)).toBe('word-0');
    const queued = latest().onresult;
    fireEvent.click(view.getAllByLabelText('Reset')[0]);
    const result = [{ transcript: 'Last final sentence' }]; result.isFinal = true;
    act(() => queued({ results: [result] }));
    expect(highlighted(view.container)).toBeUndefined();
  });
  it('click positioning also clears recognition buffers and matches the clicked word inclusively', async () => {
    const { container } = await setup(); const old = latest();
    fireEvent.click(container.querySelector('#word-3'));
    expect(latest()).not.toBe(old); expect(old.abort).toHaveBeenCalled();
    speak(latest(), 'Another'); expect(highlighted(container)).toBe('word-3');
  });
  it('retake shortcuts do not fire when editing; existing H ignores auto-repeat', async () => {
    const view = await setup();
    fireEvent.keyDown(window, { key: 'h', repeat: true });
    expect(highlighted(view.container)).toBe('word-5');
    fireEvent.keyDown(window, { key: 's' });
    const editor = view.getByRole('textbox');
    fireEvent.keyDown(editor, { key: 'r' }); fireEvent.keyUp(editor, { key: 'r' });
    await act(() => new Promise(resolve => setTimeout(resolve, 310)));
    expect(highlighted(view.container)).toBe('word-5');
  });
  it('preserves existing keyboard toggles and native arrow scrolling', async () => {
    const view = await setup();
    fireEvent.keyDown(window, { key: 'h' }); expect(highlighted(view.container)).toBeUndefined();
    fireEvent.keyDown(window, { key: 'h' }); expect(highlighted(view.container)).toBe('word-5');
    fireEvent.keyDown(window, { key: 'm' });
    expect(view.container.querySelector('#word-0').closest('[style*="scaleX"]')).toHaveStyle({ transform: 'scaleX(-1)' });
    fireEvent.keyDown(window, { key: 'e' }); expect(view.getByRole('heading', { name: 'Settings', exact: true })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' }); expect(view.queryByRole('heading', { name: 'Settings', exact: true })).toBeNull();
    fireEvent.keyDown(window, { key: 's' }); expect(view.getByRole('textbox')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' }); expect(view.queryByRole('textbox')).toBeNull();
    fireEvent.keyDown(window, { key: '?' }); expect(view.getByRole('heading', { name: /Keyboard Shortcuts/ })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' }); expect(view.queryByRole('heading', { name: /Keyboard Shortcuts/ })).toBeNull();
    const auto = view.getAllByLabelText('Auto Scroll')[0]; const paused = auto.style.background;
    fireEvent.keyDown(window, { key: 'p' }); expect(auto.style.background).not.toBe(paused);
    fireEvent.keyDown(window, { key: 'p' }); expect(auto.style.background).toBe(paused);
    const mic = view.getAllByLabelText('Microphone')[0]; const off = mic.style.background;
    fireEvent.keyDown(window, { key: 'v' }); expect(mic.style.background).not.toBe(off);
    fireEvent.keyDown(window, { key: 'v', repeat: true }); expect(mic.style.background).not.toBe(off);
    fireEvent.keyDown(window, { key: 'v' }); expect(mic.style.background).toBe(off);
    for (const key of ['ArrowUp', 'ArrowDown']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      fireEvent(window, event); expect(event.defaultPrevented).toBe(false);
    }
  });
  it('persists configured keys across remounts', async () => {
    let view = render(<SmartTeleprompter />);
    fireEvent.click(view.getAllByLabelText('Keyboard Shortcuts')[0]);
    fireEvent.keyDown(view.getByLabelText('Retake Sentence key'), { key: 'x' });
    expect(JSON.parse(localStorage.getItem('tp_retake_shortcuts_v1')).retake.key).toBe('x');
    view.unmount(); view = render(<SmartTeleprompter />);
    fireEvent.click(view.container.querySelector('#word-5'));
    await tap('x'); expect(highlighted(view.container)).toBe('word-3');
  });
});
