// The live relay refuses a viewer without a join token. The console must get one from the gateway for the typed API key.
import test from 'node:test';
import assert from 'node:assert/strict';

const KEY = 'test-key';
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

// Loads the console's scripts into a stand-in page and records every request and every relay connection.
let loads = 0;
async function openPage(search, { key = '', gatewayStatus = 200 } = {}) {
  const requests = [];
  const sockets = [];
  const elements = {};
  const element = (id) => (elements[id] ??= Object.assign(new EventTarget(), {
    value: id === 'key' ? key : '', textContent: '', getContext: () => ({ drawImage() {} }),
  }));
  const document = Object.assign(new EventTarget(), { getElementById: element });
  const location = { href: `https://crest.example/console/${search}`, search };
  const replies = {
    'https://api.wave.online/v1/moq/subscribe/': (url) => ({
      relayWsUrl: url.replace('https://api.wave.online/v1/moq/', 'wss://moq.wave.online/v1/'), joinToken: 'a+token',
    }),
    '/api/v1/crest/session': () => ({ namespace: 'crest-0b9f', track: 'video', relay: 'wss://moq.wave.online' }),
  };
  Object.assign(globalThis, {
    document, location, window: globalThis,
    history: { replaceState: (_state, _title, url) => { location.href = String(url); } },
    fetch: async (url, init = {}) => {
      requests.push({ url: String(url), authorization: init.headers?.authorization });
      const reply = Object.entries(replies).find(([start]) => String(url).startsWith(start))[1];
      const status = String(url).includes('/moq/') ? gatewayStatus : 200;
      return { ok: status === 200, status, json: async () => reply(String(url)) };
    },
    WebSocket: class extends EventTarget {
      constructor(url) { super(); this.url = url; sockets.push(this); }
      send() {}
      close() { this.closed = true; }
    },
  });
  loads++;
  await import(`../console/session.js?${loads}`);
  document.dispatchEvent(new Event('DOMContentLoaded'));
  await import(`../console/moq-player.js?${loads}`);
  await settle();
  const press = async (id) => { element(id).dispatchEvent(new Event('click')); await settle(); };
  return { requests, sockets, element, location, press };
}

test('the player connects with a join token for its track', async () => {
  const page = await openPage('?ns=my-show&track=video', { key: KEY });
  assert.deepEqual(page.requests, [{ url: 'https://api.wave.online/v1/moq/subscribe/my-show/video', authorization: `Bearer ${KEY}` }]);
  assert.deepEqual(page.sockets.map((s) => s.url), ['wss://moq.wave.online/v1/subscribe/my-show/video?join=a%2Btoken']);
});

test('without a key it waits for Watch', async () => {
  const page = await openPage('?ns=my-show&track=video');
  assert.deepEqual(page.sockets.length, 0);
  page.element('key').value = KEY;
  await page.press('watch');
  assert.deepEqual(page.sockets.map((s) => s.url), ['wss://moq.wave.online/v1/subscribe/my-show/video?join=a%2Btoken']);
});

test('a session opened on the page plays there and keeps the key out of the address', async () => {
  const page = await openPage('?ns=my-show&track=video', { key: KEY });
  await page.press('open');
  assert.deepEqual(page.sockets.map((s) => [s.url, !!s.closed]), [
    ['wss://moq.wave.online/v1/subscribe/my-show/video?join=a%2Btoken', true],
    ['wss://moq.wave.online/v1/subscribe/crest-0b9f/video?join=a%2Btoken', false],
  ]);
  assert.deepEqual(page.location.href.includes('ns=crest-0b9f'), true);
  assert.deepEqual(page.location.href.includes(KEY), false);
});

test('the key never goes to another relay', async () => {
  const page = await openPage('?relay=ws://localhost:8787&ns=my-show&track=video', { key: KEY });
  assert.deepEqual(page.requests, []);
  assert.deepEqual(page.sockets.map((s) => s.url), ['ws://localhost:8787/v1/subscribe/my-show/video']);
});

test('a refused token is shown and nothing connects', async () => {
  const page = await openPage('?ns=my-show&track=video', { key: KEY, gatewayStatus: 403 });
  assert.deepEqual(page.sockets.length, 0);
  assert.deepEqual(page.element('status').textContent.includes('403'), true);
});
