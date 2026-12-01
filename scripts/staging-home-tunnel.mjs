// HST06a: proposed remote-managed tunnel configuration. No API writes or secrets.
import assert from 'node:assert/strict';

export const homeRoutes = Object.freeze({
  'staging.ovranto.com': 3002,
  'app-staging.ovranto.com': 3000,
  'coach-staging.ovranto.com': 3004,
  'admin-staging.ovranto.com': 3003,
  'api-staging.ovranto.com': 3001,
});
const socket = 'unix+tls:/run/ovranto-staging-home-edge/origin.sock';
const ca = '/etc/ovranto/staging-home-edge/origin-ca.crt';
const exact = (object, keys) => assert.deepEqual(Object.keys(object).sort(), [...keys].sort());

export function homeTunnelCandidate({ teamName, audiences }) {
  assert.equal(typeof teamName, 'string');
  assert.match(teamName, /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/);
  exact(audiences, Object.keys(homeRoutes));
  const tags = Object.values(audiences);
  assert.ok(tags.every((tag) => typeof tag === 'string' && /^[a-f0-9]{64}$/.test(tag)));
  assert.equal(new Set(tags).size, tags.length);
  return {
    ingress: [
      ...Object.keys(homeRoutes).map((hostname) => ({
        hostname,
        service: socket,
        originRequest: {
          originServerName: hostname,
          httpHostHeader: hostname,
          caPool: ca,
          noTLSVerify: false,
          access: { required: true, teamName, audTag: [audiences[hostname]] },
        },
      })),
      { service: 'http_status:404' },
    ],
  };
}

// Compare the independently collected effective configuration projection with
// the reviewed contract. No caller-supplied JSON proves the cloud state.
export function validateHomeTunnelCandidate(configuration, identity) {
  assert.deepEqual(configuration, homeTunnelCandidate(identity));
}
