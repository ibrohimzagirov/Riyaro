import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiButton, TuiIcon, TuiInput, TuiLabel, TuiTextfield } from '@taiga-ui/core';
import { TuiBadge, TuiSegmented } from '@taiga-ui/kit';
import { Api } from '../core/api';
import { AuthService, Me } from '../core/auth';
import { I18n, I18nKey } from '../core/i18n';
import { Ui } from '../core/ui';
import { EmptyState } from '../shared/empty-state';
import { PageHeader } from '../shared/page-header';

type Member = Me & { active: boolean; lastLoginAt: string | null; createdAt: string; fixedOwner: boolean; source: 'local' | 'crm' };
type Team = { roles: string[]; users: Member[] };

// Команда: владелец добавляет людей по Telegram ID или @нику, меняет роль, отключает доступ.
// Сервер — server/src/team (свою роль и себя не изменить, владельцы из OWNER_TG_IDS закреплены).
@Component({
  selector: 'app-team',
  imports: [FormsModule, TuiButton, TuiIcon, TuiInput, TuiLabel, TuiTextfield, TuiBadge, TuiSegmented, EmptyState, PageHeader],
  template: `
    <section class="page">
      <app-page-header [title]="t('tm.title')" [lead]="t('tm.lead')" />

      <form class="glass-card invite" (ngSubmit)="invite()">
        <tui-textfield class="who"><label tuiLabel>{{ t('tm.who') }}</label><input tuiInput name="who" dir="ltr" autocomplete="off" [(ngModel)]="who" /></tui-textfield>
        <tui-textfield class="name"><label tuiLabel>{{ t('tm.name') }}</label><input tuiInput name="name" autocomplete="off" [(ngModel)]="name" /></tui-textfield>
        <tui-segmented size="s" class="role" [activeItemIndex]="roles().indexOf(role())" (activeItemIndexChange)="role.set(roles()[$event])" [attr.aria-label]="t('tm.role')">
          @for (r of roles(); track r) { <button type="button">{{ roleLabel(r) }}</button> }
        </tui-segmented>
        <button tuiButton size="m" type="submit" [disabled]="busy() || !who.trim()"><tui-icon icon="@tui.user-plus" />{{ t('tm.invite') }}</button>
      </form>

      <article class="glass-card list">
        @for (u of users(); track u.id) {
          <div class="row" [class.off]="!u.active">
            @if (u.photoUrl) { <img class="av" [src]="u.photoUrl" alt="" width="36" height="36" /> }
            @else { <span class="av" aria-hidden="true">{{ initials(u) }}</span> }
            <div class="who-c">
              <b>{{ u.name || (u.username ? '@' + u.username : 'ID ' + u.tgId) }}</b>
              <small>
                @if (u.username && u.name) { <span dir="ltr">&#64;{{ u.username }}</span> }
                <span>{{ status(u) }}</span>
              </small>
            </div>
            @if (u.id === me()?.id) { <span tuiBadge appearance="neutral" size="s">{{ t('tm.you') }}</span> }
            @else if (u.fixedOwner) { <span tuiBadge appearance="neutral" size="s" [title]="t('tm.fixed')">{{ roleLabel(u.role) }}</span> }
            @else if (u.source === 'crm') { <span tuiBadge appearance="info" size="s" [title]="t('tm.crmHint')">{{ roleLabel(u.role) }}, {{ t('tm.crm') }}</span> }
            @else {
              <tui-segmented size="xs" class="row-role" [activeItemIndex]="roles().indexOf(u.role)" (activeItemIndexChange)="setRole(u, roles()[$event])" [attr.aria-label]="t('tm.role')">
                @for (r of roles(); track r) { <button type="button" [disabled]="!u.active">{{ roleLabel(r) }}</button> }
              </tui-segmented>
              <button tuiButton size="xs" [appearance]="u.active ? 'flat-destructive' : 'flat'" type="button" (click)="toggle(u)">
                {{ t(u.active ? 'tm.disable' : 'tm.enable') }}
              </button>
            }
          </div>
        }
        @if (!team.isLoading() && users().length <= 1) { <app-empty-state icon="@tui.users" [title]="t('tm.emptyTitle')" [text]="t('tm.emptyText')" /> }
      </article>
    </section>
  `,
  styles: [`
    .page { position: relative; z-index: 1; max-width: 860px; margin: 0 auto; padding: 32px 24px 40px; display: flex; flex-direction: column; gap: 16px; }
    app-page-header { margin-bottom: 8px; }
    .invite { padding: 16px; display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto auto; gap: 10px; align-items: center; }
    .list { padding: 6px 20px; display: flex; flex-direction: column; }
    .row { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid var(--hairline); }
    .row:first-child { border-top: 0; }
    .row.off .who-c, .row.off .av { opacity: .5; }
    .av { flex: none; width: 36px; height: 36px; border-radius: 50%; object-fit: cover; display: grid; place-items: center; font-size: var(--fs-12); font-weight: 650;
      color: var(--accent-ink); background: color-mix(in srgb, var(--accent) 16%, transparent); }
    .who-c { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .who-c b { font-size: var(--fs-14); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .who-c small { display: flex; flex-wrap: wrap; gap: 0 10px; font-size: var(--fs-12); color: var(--muted-c); }
    tui-segmented button { font-size: var(--fs-12); }
    @media (max-width: 719px) {
      .page { padding: 20px 16px 32px; }
      .invite { grid-template-columns: 1fr; }
      .row { flex-wrap: wrap; }
      .who-c { flex-basis: calc(100% - 48px); }
      .row-role { margin-inline-start: 48px; }
    }
  `],
})
export class TeamPage {
  private api = inject(Api);
  private ui = inject(Ui);
  private i18n = inject(I18n);
  private auth = inject(AuthService);
  protected t = this.i18n.t;
  protected me = this.auth.me;
  protected team = resource({ loader: () => this.api.get<Team>('/api/team') });
  protected users = computed(() => this.team.value()?.users ?? []);
  protected roles = computed(() => this.team.value()?.roles ?? ['owner', 'member']);
  protected role = signal('member');
  protected busy = signal(false);
  protected who = '';
  protected name = '';

  protected roleLabel(r: string) {
    const key = `tm.role.${r}` as I18nKey;
    const s = this.t(key);
    return s === key ? r : s;
  }

  protected initials(u: Member) {
    const n = u.name || u.username || u.tgId || '';
    return n.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
  }

  protected status(u: Member) {
    if (!u.active) return this.t('tm.off');
    return u.lastLoginAt ? this.t('tm.last', { date: this.i18n.date(u.lastLoginAt) }) : this.t('tm.never');
  }

  async invite() {
    if (!this.who.trim()) return;
    this.busy.set(true);
    try {
      await this.api.post('/api/team', { who: this.who.trim(), role: this.role(), name: this.name.trim() || undefined });
      this.who = ''; this.name = '';
      this.ui.ok(this.t('tm.invited'));
      this.team.reload();
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }

  async setRole(u: Member, role: string) {
    if (role === u.role) return;
    await this.patch(u, { role });
  }

  async toggle(u: Member) {
    if (u.active) {
      const name = u.name || (u.username ? '@' + u.username : 'ID ' + u.tgId);
      const yes = await this.ui.confirm({ title: this.t('tm.disableQ', { name }), text: this.t('tm.disableWhy'), yes: this.t('tm.disable'), danger: true });
      if (!yes) return;
    }
    await this.patch(u, { active: !u.active });
  }

  private async patch(u: Member, body: { role?: string; active?: boolean }) {
    try {
      await this.api.patch(`/api/team/${u.id}`, body);
      this.ui.ok();
    } catch (e) { this.ui.error(e); }
    this.team.reload();
  }
}
