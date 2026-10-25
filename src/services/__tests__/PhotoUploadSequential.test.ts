import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MediaUploadService } from '../MediaUploadService';

// Mock AuthService
vi.mock('../AuthService', () => ({
  waitForAuthenticatedUser: vi.fn().mockResolvedValue({
    uid: 'test_user_123',
    getIdToken: vi.fn().mockResolvedValue('fake_id_token_123')
  })
}));

describe('MediaUploadService - 3 Photos In A Row End-to-End', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should upload 3 photos in a row (JPEG, PNG) sequentially with matching signed content type', async () => {
    // Mock compressImage to avoid jsdom Image/Canvas 5s timeout on fake binary blobs
    vi.spyOn(MediaUploadService as any, 'compressImage').mockImplementation(async (file: File) => {
      if (file.type === 'image/png') {
        return new File([file], file.name, { type: 'image/png' });
      }
      return new File([file], file.name, { type: 'image/jpeg' });
    });

    const photos = [
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'photo1.jpg', { type: 'image/jpeg' }),
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'photo2.png', { type: 'image/png' }),
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe1])], 'photo3.jpeg', { type: 'image/jpeg' })
    ];

    // Mock global fetch for presigned url
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, init: any) => {
      const urlStr = url.toString();
      if (urlStr.includes('/api/storage/presigned-url')) {
        const body = JSON.parse(init.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            uploadUrl: `https://fake-r2.cloudflarestorage.com/afrisos-media/${body.folder}/test_user_123/12345-${body.fileName}?X-Amz-Signature=fake`,
            objectKey: `${body.folder}/test_user_123/12345-${body.fileName}`,
            publicUrl: `https://pub-r2.afrisos.online/${body.folder}/test_user_123/12345-${body.fileName}`,
            signedContentType: body.contentType === 'image/png' ? 'image/png' : 'image/jpeg',
            contentType: body.contentType === 'image/png' ? 'image/png' : 'image/jpeg'
          })
        } as Response;
      }
      return new Response(null, { status: 404 });
    });

    // Mock XMLHttpRequest for PUT
    const sendCalls: any[] = [];
    const openCalls: any[] = [];
    const headerCalls: any[] = [];

    class MockXHR {
      upload = { onprogress: null as any };
      status = 200;
      statusText = 'OK';
      readyState = 4;
      timeout = 120000;
      onload: any = null;
      onerror: any = null;
      ontimeout: any = null;

      open(method: string, url: string) {
        openCalls.push({ method, url });
      }

      setRequestHeader(key: string, value: string) {
        headerCalls.push({ key, value });
      }

      send(body: any) {
        sendCalls.push(body);
        if (this.upload.onprogress) {
          this.upload.onprogress({ lengthComputable: true, loaded: 100, total: 100 });
        }
        setTimeout(() => {
          if (this.onload) this.onload();
        }, 5);
      }
    }

    vi.stubGlobal('XMLHttpRequest', MockXHR);

    const uploadResults: any[] = [];

    // Upload 3 photos sequentially
    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      const result = await MediaUploadService.uploadFile(photo, 'reports/images');
      uploadResults.push(result);
    }

    expect(uploadResults.length).toBe(3);
    for (const res of uploadResults) {
      expect(res.success).toBe(true);
      expect(res.mediaUrl).toBeDefined();
      expect(res.mediaUrl).toContain('https://pub-r2.afrisos.online/reports/images/test_user_123/');
    }

    expect(openCalls.length).toBe(3);
    expect(headerCalls.length).toBe(3);

    // Verify Content-Type headers passed to XHR PUT match exactly what was signed
    expect(headerCalls[0]).toEqual({ key: 'Content-Type', value: 'image/jpeg' });
    expect(headerCalls[1]).toEqual({ key: 'Content-Type', value: 'image/png' });
    expect(headerCalls[2]).toEqual({ key: 'Content-Type', value: 'image/jpeg' });
  });
});
