// Команда из CRM → пользователи проекта. Участники проекта в crm.nurtech.dev (invite) появляются здесь сами:
// product, tech и главный (lead) — владельцы проекта, остальные роли — участники. Люди продукта, добавленные
// в самом проекте (source = local), не трогаются. Владельцы из OWNER_TG_IDS закреплены настройками сервера.
// Свои роли проекта (admin, mentor… — всё в ROLES, кроме owner и member) участник CRM с ролью «member» не теряет:
// понижать их CRM не вправе, повышать до owner — вправе (урок nurtech-academy, 04.11.2026).
import { ROLES } from '../config.js';
import type { User } from '../entities.js';

export type CrmMember = { crmUserId: number; tgId: string | null; username: string | null; name: string | null; roles: string[] };
export const CRM_OWNER_ROLES = ['product', 'tech', 'lead'];
export const roleFor = (m: CrmMember) => (m.roles.some((r) => CRM_OWNER_ROLES.includes(r)) ? ROLES.OWNER : ROLES.MEMBER);
const projectRoles = (): string[] => (Object.values(ROLES) as string[]).filter((r) => r !== ROLES.OWNER && r !== ROLES.MEMBER);

type Local = Pick<User, 'id' | 'tgId' | 'username' | 'name' | 'role' | 'active' | 'source' | 'crmUserId'>;
export type TeamPlan = {
  create: Partial<User>[];
  update: { user: Local; patch: Partial<User> }[];
  disable: Local[];
};

export function planTeamSync(local: Local[], crm: CrmMember[], fixedOwners: string[]): TeamPlan {
  const plan: TeamPlan = { create: [], update: [], disable: [] };
  const seen = new Set<number>();
  for (const m of crm) {
    const nick = m.username?.replace(/^@/, '').toLowerCase() || null;
    if (!m.tgId && !nick) continue; // войти нечем
    const u = local.find((x) => x.crmUserId === m.crmUserId) ?? (m.tgId ? local.find((x) => x.tgId === m.tgId) : undefined)
      ?? (nick ? local.find((x) => x.username === nick && !x.crmUserId) : undefined);
    const fixed = !!u?.tgId && fixedOwners.includes(u.tgId);
    if (!u) {
      plan.create.push({ tgId: m.tgId, username: nick, name: m.name, role: roleFor(m), active: true, source: 'crm', crmUserId: m.crmUserId });
      continue;
    }
    seen.add(u.id);
    const patch: Partial<User> = {};
    if (u.source !== 'crm') patch.source = 'crm';
    if (u.crmUserId !== m.crmUserId) patch.crmUserId = m.crmUserId;
    if (!fixed && u.role !== roleFor(m) && !(roleFor(m) === ROLES.MEMBER && projectRoles().includes(u.role))) patch.role = roleFor(m);
    if (!u.active) patch.active = true;
    if (!u.tgId && m.tgId) patch.tgId = m.tgId;
    if (!u.username && nick) patch.username = nick;
    if (!u.name && m.name) patch.name = m.name;
    if (Object.keys(patch).length) plan.update.push({ user: u, patch });
  }
  for (const u of local) {
    if (u.source === 'crm' && u.active && !seen.has(u.id) && !(u.tgId && fixedOwners.includes(u.tgId))) plan.disable.push(u);
  }
  return plan;
}
