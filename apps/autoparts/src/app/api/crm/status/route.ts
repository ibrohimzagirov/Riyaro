import { crm, crmHeaders, crmStatusAccess } from '@/lib/crm-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const denied = crmStatusAccess(request);
  if (denied) return denied;
  return Response.json(await crm.status(), { headers: crmHeaders });
}
