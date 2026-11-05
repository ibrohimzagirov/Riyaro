// Реестр сущностей TypeORM: по нему генерируются миграции (src/data-source.ts).
// Сущности ядра — здесь, сущности модулей — в своих папках (<модуль>/<имя>.entity.ts) и строкой в ALL_ENTITIES:
// так обновления из шаблона не конфликтуют с сущностями проекта.
// Правка схемы: сущность → npm run build → npm run migration:generate -- src/migrations/Имя → npm run build.
import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { AuditEvent } from './audit/audit.entity.js';
import { JobRun } from './jobs/job-run.entity.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn() id: number;
  @Index({ unique: true, where: '"tgId" IS NOT NULL' })
  @Column({ type: 'varchar', length: 32, nullable: true }) tgId: string | null;
  @Index({ unique: true, where: '"username" IS NOT NULL' })
  @Column({ type: 'varchar', length: 64, nullable: true }) username: string | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) name: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) photoUrl: string | null;
  @Column({ type: 'varchar', length: 16, default: 'member' }) role: string;
  @Column({ default: true }) active: boolean;
  // Откуда человек: local — добавлен в проекте; crm — участник проекта в crm.nurtech.dev (роль и доступ — оттуда).
  @Column({ type: 'varchar', length: 8, default: 'local' }) source: string;
  @Column({ type: 'int', nullable: true }) crmUserId: number | null;
  @Column({ type: 'timestamptz', nullable: true }) lastLoginAt: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

// Использованные одноразовые ссылки входа: повтор ссылки отбивается и после перезапуска.
@Entity('login_links')
export class LoginLink {
  @PrimaryColumn({ type: 'varchar', length: 32 }) nonce: string;
  @Column({ type: 'varchar', length: 32 }) tgId: string;
  @CreateDateColumn({ type: 'timestamptz' }) usedAt: Date;
}

export { AuditEvent, JobRun };
export const ALL_ENTITIES = [User, LoginLink, AuditEvent, JobRun];
