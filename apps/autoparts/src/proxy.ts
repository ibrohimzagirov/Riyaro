import { NextResponse, type NextRequest } from 'next/server';
import { previewAccess } from './lib/preview-access';

// No exclusions: HTML, APIs, images, Next assets and prefetches all require the same gate.
export function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== 'production' && !process.env.NURTECH_PREVIEW_MODE) return NextResponse.next();
  const denied = previewAccess(request);
  if (denied) return denied;
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
