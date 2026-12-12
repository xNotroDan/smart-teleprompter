import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { it, expect, vi } from 'vitest';

function worker() {
  const handlers = {};
  const cache = { addAll: vi.fn(async () => {}), put: vi.fn(async () => {}) };
  const caches = { open: vi.fn(async () => cache), keys: vi.fn(async () => ['tp-cache-old', 'unrelated-cache']), delete: vi.fn(async () => true), match: vi.fn(async () => undefined) };
  const self = { location: { origin: 'https://test.example' }, addEventListener: (name, handler) => { handlers[name] = handler; }, skipWaiting: vi.fn(), clients: { claim: vi.fn() } };
  const fetch = vi.fn(async () => ({ ok: true, clone: () => 'copy' }));
  vm.runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, fetch, URL });
  return { handlers, caches, cache, self, fetch };
}
it('installs a shell and removes only obsolete teleprompter caches', async () => {
  const w = worker();
  let completion;
  w.handlers.install({ waitUntil: promise => { completion = promise; } });
  await completion;
  expect(w.cache.addAll).toHaveBeenCalled();
  w.handlers.activate({ waitUntil: promise => { completion = promise; } });
  await completion;
  expect(w.caches.delete.mock.calls).toEqual([['tp-cache-old']]);
  expect(w.self.clients.claim).toHaveBeenCalled();
});
it('revalidates HTML online and falls back offline', async () => {
  const w = worker(); let response;
  const event = { request: { url: 'https://test.example/app', method: 'GET', mode: 'navigate' }, respondWith: promise => { response = promise; }, waitUntil: promise => promise };
  w.handlers.fetch(event); await response;
  expect(w.fetch).toHaveBeenCalledWith(event.request, { cache: 'no-cache' });
  w.fetch.mockRejectedValue(new Error('offline')); w.caches.match.mockResolvedValue('cached HTML');
  w.handlers.fetch(event); expect(await response).toBe('cached HTML');
});
it('does not intercept API or external requests', () => {
  const w = worker(); const respondWith = vi.fn();
  for (const url of ['https://test.example/api/share', 'https://external.example/app']) w.handlers.fetch({ request: { method: 'GET', url }, respondWith });
  expect(respondWith).not.toHaveBeenCalled();
});
it('does not cache failed asset responses', async () => {
  const w = worker(); w.fetch.mockResolvedValue({ ok: false, clone: () => 'error' });
  let response;
  w.handlers.fetch({ request: { url: 'https://test.example/assets/app-hash.js', method: 'GET' }, respondWith: promise => { response = promise; }, waitUntil: promise => promise });
  await response; expect(w.cache.put).not.toHaveBeenCalled();
});
