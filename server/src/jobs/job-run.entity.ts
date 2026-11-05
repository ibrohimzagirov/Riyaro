// Последний запуск каждой фоновой задачи — видно в /api/health/deep и одинаково для всех копий приложения.
import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('job_runs')
export class JobRun {
  @PrimaryColumn({ type: 'varchar', length: 64 }) name: string;
  @Column({ type: 'timestamptz', nullable: true }) startedAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) okAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) failedAt: Date | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) error: string | null;
  @Column({ type: 'int', nullable: true }) durationMs: number | null;
  // Как часто задача должна проходить: позже трёх интервалов без успеха — «просрочена» в health.
  @Column({ type: 'int', nullable: true }) everySec: number | null;
  @Column({ type: 'int', default: 0 }) runs: number;
}
