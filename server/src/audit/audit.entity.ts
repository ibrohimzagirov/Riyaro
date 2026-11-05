// Журнал действий: кто, что, с чем и что поменялось. Только добавляется — не правится и не удаляется.
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('audit_events')
@Index(['targetType', 'targetId'])
export class AuditEvent {
  @PrimaryGeneratedColumn() id: number;
  @Index() @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  // Кто: id пользователя и имя на момент действия (имя потом может поменяться или человек — удалиться).
  @Index() @Column({ type: 'int', nullable: true }) actorId: number | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) actorName: string | null;
  // Что: «модуль.действие» — team.invite, order.paid, settings.price.
  @Index() @Column({ type: 'varchar', length: 64 }) action: string;
  // С чем: тип и id объекта (user/5, order/123).
  @Column({ type: 'varchar', length: 32, nullable: true }) targetType: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) targetId: string | null;
  // Подробности: { from, to } для изменений, что угодно ещё для событий.
  @Column({ type: 'jsonb', nullable: true }) data: Record<string, unknown> | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) requestId: string | null;
}
