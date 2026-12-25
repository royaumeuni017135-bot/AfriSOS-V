import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerSignedUrlRoutes } from '../../server/storage/signedUrlRoutes';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Confidentialité des documents privés R2', () => {
  it.each(['AccessDenied', 'NotFound'])(
    'ne bascule jamais vers le bucket public lorsque R2 privé répond %s',
    async (errorName) => {
      vi.stubEnv('R2_PRIVATE_BUCKET_NAME', 'afrisos-private');
      vi.stubEnv('CLOUDFLARE_R2_PRIVATE_BUCKET_NAME', '');
      vi.stubEnv('CLOUDFLARE_R2_BUCKET_NAME', 'afrisos-media');

      const requestedBuckets: string[] = [];
      let proofObjectKey = 'subscriptions/proofs/citizen-1/payment.jpg';
      const routes: Record<string, (req: any, res: any) => Promise<any>> = {};
      const app: any = {
        get(path: string, handler: (req: any, res: any) => Promise<any>) {
          routes[path] = handler;
        },
      };

      const adminDb = {
        collection: () => ({
          doc: () => ({
            get: async () => ({
              exists: true,
              data: () => ({
                userId: 'citizen-1',
                proofObjectKey,
              }),
            }),
          }),
        }),
      };

      const deps: any = {
        getAdminDb: () => adminDb,
        verifyFounderAuth: async () => ({ authorized: true }),
        authenticateFirebaseRequest: async () => ({ uid: 'citizen-1' }),
        assertModuleOperationalForCitizen: async () => ({ allowed: true }),
        getFounderUids: async () => new Set(),
        getR2Client: () => ({
          send: async (command: any) => {
            requestedBuckets.push(command.input.Bucket);
            const error: any = new Error(errorName);
            error.name = errorName;
            throw error;
          },
        }),
      };

      registerSignedUrlRoutes(app, deps);

      const makeResponse = () => {
        let statusCode = 200;
        const response: any = {
          status(code: number) {
            statusCode = code;
            return this;
          },
          json() {
            return this;
          },
        };
        return { response, getStatus: () => statusCode };
      };

      const cases = [
        {
          path: '/api/admin/identity/signed-url',
          req: { query: { key: 'identity/sentinel-applications/app-1/id-front.jpg' } },
        },
        {
          path: '/api/admin/wallet/proof-signed-url',
          req: { query: { key: 'subscriptions/proofs/citizen-1/payment.jpg' } },
        },
      ];

      for (const routeCase of cases) {
        requestedBuckets.length = 0;
        const { response, getStatus } = makeResponse();
        await routes[routeCase.path](routeCase.req, response);
        expect(getStatus()).toBe(500);
        expect(requestedBuckets).toEqual(['afrisos-private']);
        expect(requestedBuckets).not.toContain('afrisos-media');
      }
    },
  );

  it('ne réenregistre plus de route citoyenne pour les anciens reçus Wallet', async () => {
    vi.stubEnv('R2_PRIVATE_BUCKET_NAME', 'afrisos-private');
    vi.stubEnv('CLOUDFLARE_R2_PRIVATE_BUCKET_NAME', '');
    vi.stubEnv('CLOUDFLARE_R2_BUCKET_NAME', 'afrisos-media');

    const routes: Record<string, (req: any, res: any) => Promise<any>> = {};
    const app: any = {
      get(path: string, handler: (req: any, res: any) => Promise<any>) {
        routes[path] = handler;
      },
    };
    const deps: any = {
      getAdminDb: () => adminDb,
      verifyFounderAuth: async () => ({ authorized: true }),
      getR2Client: () => ({ send: async () => ({}) }),
    };
    registerSignedUrlRoutes(app, deps);

    expect(routes['/api/wallet/proof-signed-url']).toBeUndefined();
    expect(routes['/api/admin/wallet/proof-signed-url']).toBeDefined();
  });

});
