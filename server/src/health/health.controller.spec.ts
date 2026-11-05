// HTTP-проверка health без настоящей базы: DataSource подменён.
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { HealthController } from './health.controller.js';

describe('GET /api/health', () => {
  it('отвечает ok и проверяет базу в /deep', async () => {
    const query = vi.fn(async () => [{ '?column?': 1 }]);
    const mod = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: getDataSourceToken(), useValue: { query } }],
    }).compile();
    const app = mod.createNestApplication();
    await app.init();
    await request(app.getHttpServer()).get('/api/health').expect(200).expect((r) => expect(r.body.ok).toBe(true));
    await request(app.getHttpServer()).get('/api/health/deep').expect(200).expect((r) => expect(r.body.db).toBe(true));
    expect(query).toHaveBeenCalledWith('SELECT 1');
    await app.close();
  });
});
