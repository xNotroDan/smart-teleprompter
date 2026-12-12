import { splitWords } from './words';

// Return display-word indices, using exactly the renderer's tokenization.
// Every authored line is a paragraph in the existing renderer.
export function sentenceStarts(text, locale = 'en-US') {
  const starts = [];
  let wordOffset = 0;
  let segmenter;
  try { segmenter = new Intl.Segmenter(locale, { granularity: 'sentence' }); }
  catch { segmenter = new Intl.Segmenter('en', { granularity: 'sentence' }); }
  for (const line of String(text || '').split(/\r?\n/)) {
    const words = splitWords(line).words;
    const offsets = [];
    let cursor = 0;
    for (const word of words) {
      const index = line.indexOf(word, cursor);
      offsets.push(index);
      cursor = index + word.length;
    }
    for (const { index } of segmenter.segment(line)) {
      const before = line.slice(0, index).trimEnd();
      // ICU deliberately keeps sentence rules general. Suppress common titles,
      // initials and abbreviations used in filming scripts (decimals stay intact).
      if (index && /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e)|\b[A-Z]|\b(?:[A-Za-z]\.)+[A-Za-z])\.$/iu.test(before)) continue;
      let first = offsets.findIndex((offset, i) => offset + words[i].length > index);
      while (first >= 0 && first < words.length && !/[\p{L}\p{N}]/u.test(words[first])) first++;
      if (first >= 0 && first < words.length) starts.push(wordOffset + first);
    }
    wordOffset += words.length;
  }
  return [...new Set(starts)];
}

export function sentenceTarget(starts, position, previous = false) {
  if (!starts.length) return -1;
  let sentence = starts.findLastIndex(start => start <= Math.max(0, position));
  sentence = Math.max(0, sentence - (previous ? 1 : 0));
  return starts[sentence];
}

export const DEFAULT_SHORTCUTS = {
  scrollUp: { key: 'ArrowUp', gesture: 'tap' },
  scrollDown: { key: 'ArrowDown', gesture: 'tap' },
  retake: { key: 'r', gesture: 'tap' },
  previous: { key: 'r', gesture: 'double' },
  reset: { key: 'r', gesture: 'hold' },
  resetAlternative: { key: 'Shift+r', gesture: 'tap' },
};
export const SHORTCUT_LABELS = {
  scrollUp: 'Scroll up', scrollDown: 'Scroll down',
  retake: 'Retake Sentence', previous: 'Previous Sentence',
  reset: 'Reset entire script', resetAlternative: 'Reset entire script (alternative)',
};
export function keyChord(event) {
  return `${event.ctrlKey ? 'Ctrl+' : ''}${event.altKey ? 'Alt+' : ''}${event.metaKey ? 'Meta+' : ''}${event.shiftKey ? 'Shift+' : ''}${event.key.length === 1 ? event.key.toLowerCase() : event.key}`;
}
export function isEditing(event) {
  return event.isComposing || !!event.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]');
}
export function validShortcuts(value) {
  if (!value || Object.keys(DEFAULT_SHORTCUTS).some(action =>
    !value[action] || !['tap', 'double', 'hold'].includes(value[action].gesture) ||
    !/^(?:(?:Ctrl|Alt|Meta|Shift)\+)*(?:[a-z0-9]|ArrowUp|ArrowDown|F(?:[2-9]|1[0-2]))$/.test(value[action].key) ||
    /^(?:Shift\+)?[vphlsebfm?]$/.test(value[action].key))) return false;
  const bindings = Object.values(value).map(v => `${v.key}:${v.gesture}`);
  return new Set(bindings).size === bindings.length;
}

// A physical press owns exactly one gesture. Repeats are ignored, and blur,
// editor focus, shortcut changes and unmount cancel all pending work.
export function createGestureController(getBindings, fire, { doubleMs = 280, holdMs = 700, capture } = {}) {
  let down = null, pending = null, tapTimer, holdTimer, snapshot;
  const cancel = () => {
    clearTimeout(tapTimer); clearTimeout(holdTimer);
    down = pending = null;
  };
  const bindingsFor = key => {
    const entries = Object.entries(getBindings()).filter(([, b]) => b.key === key);
    // Preserve native arrow scrolling (including repeat) for the defaults.
    if (entries.length === 1) {
      const [action, binding] = entries[0];
      if ((action === 'scrollUp' || action === 'scrollDown') &&
          binding.key === DEFAULT_SHORTCUTS[action].key && binding.gesture === 'tap') return [];
    }
    return entries;
  };
  const trigger = (key, gesture) => {
    const entry = bindingsFor(key).find(([, b]) => b.gesture === gesture);
    if (entry) { if (capture) fire(entry[0], snapshot); else fire(entry[0]); }
  };
  return {
    cancel,
    keydown(event) {
      if (isEditing(event)) { cancel(); return false; }
      const key = keyChord(event);
      const bindings = bindingsFor(key);
      if (!bindings.length) return false;
      event.preventDefault();
      if (event.repeat || down) return true;
      const second = pending === key;
      if (pending && !second) { trigger(pending, 'tap'); pending = null; }
      clearTimeout(tapTimer);
      if (!second && capture) snapshot = capture();
      down = { key, second, held: false, code: event.code || event.key.toLowerCase() };
      if (bindings.some(([, b]) => b.gesture === 'hold')) {
        holdTimer = setTimeout(() => {
          down.held = true; pending = null;
          trigger(key, 'hold');
        }, holdMs);
      }
      return true;
    },
    keyup(event) {
      if (!down || down.code !== (event.code || event.key.toLowerCase())) return false;
      event.preventDefault();
      clearTimeout(holdTimer);
      const press = down;
      down = null;
      if (isEditing(event)) { cancel(); return true; }
      if (press.held) return true;
      if (press.second) { pending = null; trigger(press.key, 'double'); }
      else if (bindingsFor(press.key).some(([, b]) => b.gesture === 'double')) {
        pending = press.key;
        tapTimer = setTimeout(() => { pending = null; trigger(press.key, 'tap'); }, doubleMs);
      } else trigger(press.key, 'tap');
      return true;
    },
  };
}
