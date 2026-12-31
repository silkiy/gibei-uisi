import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { createServer } from 'node:net';

export function releaseApiUrl(env = process.env) {
  const raw = env.GIBEI_RELEASE_API_URL;
  assert.ok(raw, 'GIBEI_RELEASE_API_URL must be supplied by the disposable release runner');
  let url;
  try { url = new URL(raw); } catch { throw new Error('Invalid disposable 127.0.0.1 API target'); }
  assert.ok(url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port &&
    !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash,
  'Disposable API target must be an exact http://127.0.0.1 origin with a port');
  return url.origin;
}

export function assertReleaseApi(actual, env = process.env) {
  assert.equal(actual, releaseApiUrl(env), 'Fixture API must match this disposable release run');
}

export function releasePortBase(raw) {
  assert.ok(typeof raw === 'string' && /^\d{5}$/.test(raw), 'GIBEI_TEST_PORT_BASE must contain five decimal digits');
  const value = Number(raw);
  assert.ok(value >= 10000 && value <= 64000, 'GIBEI_TEST_PORT_BASE must be between 10000 and 64000');
  return value;
}

async function available(port) {
  const server = createServer();
  try {
    await new Promise((accept, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', accept);
    });
  } finally {
    if (server.listening) await new Promise((accept, reject) => server.close((error) => error ? reject(error) : accept()));
  }
}

/** Probe a bounded block; never change Windows port reservations or reuse a service. */
export async function chooseReleasePorts(raw = process.env.GIBEI_TEST_PORT_BASE) {
  const explicit = raw !== undefined;
  const first = explicit ? releasePortBase(raw) : randomInt(2000, 3900) * 10;
  for (let attempt = 0; attempt < (explicit ? 1 : 40); attempt++) {
    const base = first + attempt * 10;
    const ports = { shadow: base, api: base + 1, db: base + 2, studio: base + 3, smtp: base + 4, app: base + 5, pooler: base + 9 };
    try {
      for (const port of Object.values(ports)) await available(port);
      return ports;
    } catch (error) {
      if (!['EADDRINUSE', 'EACCES'].includes(error.code)) throw error;
      if (explicit) throw new Error('Requested disposable port block is occupied or reserved; choose another GIBEI_TEST_PORT_BASE');
    }
  }
  throw new Error('No free disposable loopback port block found');
}
