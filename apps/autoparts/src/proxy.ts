import { NextResponse, type NextRequest } from 'next/server';
import { previewAccess } from './lib/preview-access';
import { crmStatusAccess } from './lib/crm-runtime';

// The exact CRM machine endpoint has its own bearer gate. All business routes retain Basic auth.
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === '/api/crm/status') {
    return crmStatusAccess(request) ?? NextResponse.next();
  }
  if (process.env.NODE_ENV !== 'production' && !process.env.NURTECH_PREVIEW_MODE) return NextResponse.next();
  const denied = previewAccess(request);
  if (denied) return denied;
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
