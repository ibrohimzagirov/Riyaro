import {demoVinOffers} from './demo-vin-fixtures';
import { Client, Pool, type PoolConfig } from 'pg';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { userInfo } from 'node:os';

const localDatabase = process.env.PGDATABASE ?? 'nurtech_autoparts_local';
export const connectionOptions: PoolConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : { host: process.env.PGHOST ?? '/tmp', port: Number(process.env.PGPORT ?? 5432), user: process.env.PGUSER ?? userInfo().username, database: localDatabase };
const globals = globalThis as unknown as { nurtechPool?: Pool };
export const pool = globals.nurtechPool ?? new Pool({ ...connectionOptions, max: 8, connectionTimeoutMillis: 5000 });
if (process.env.NODE_ENV !== 'production') globals.nurtechPool = pool;

/** Never drops data or resets a database. DATABASE_URL refers to a pre-created database. */
export async function setupDatabase(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    if (!/^nurtech_autoparts_[a-z0-9_]+$/.test(localDatabase)) throw new Error('Unsupported local database name');
    if (!['/tmp', 'localhost', '127.0.0.1', '::1'].includes(String(connectionOptions.host))) throw new Error('Automatic database creation requires a local host');
    const admin = new Client({ ...connectionOptions, database: 'postgres' });
    await admin.connect();
    try {
      const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [localDatabase]);
      if (!exists.rowCount) {
        try { await admin.query(`CREATE DATABASE "${localDatabase}"`); }
        catch (error) { if ((error as { code?: string }).code !== '42P04') throw error; }
      }
    } finally { await admin.end(); }
  }
  await migrateAndSeed();
}

export async function migrateAndSeed(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(740021)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const migrationDir = join(process.cwd(), 'db/migrations');
    const migrations = (await readdir(migrationDir)).filter(name => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort();
    for (const filename of migrations) {
      const version = filename.slice(0, -4);
      const existing = await client.query('SELECT version FROM schema_migrations WHERE version=$1', [version]);
      if (!existing.rowCount) {
        await client.query(await readFile(join(migrationDir, filename), 'utf8'));
        await client.query('INSERT INTO schema_migrations(version) VALUES($1)', [version]);
      }
    }
    const stores = [
      { id: 'demo-riyadh', name: { ar: 'متجر الرياض التجريبي', en: 'Riyadh Demo Store', ru: 'Учебный магазин · Эр-Рияд' }, city: 'Riyadh' },
      { id: 'demo-jeddah', name: { ar: 'متجر جدة التجريبي', en: 'Jeddah Demo Store', ru: 'Учебный магазин · Джидда' }, city: 'Jeddah' },
      { id: 'demo-dammam', name: { ar: 'متجر الدمام التجريبي', en: 'Dammam Demo Store', ru: 'Учебный магазин · Даммам' }, city: 'Dammam' },
    ];
    for (const store of stores) {
      await client.query("INSERT INTO organizations(id,name,city,public_listing,review_status) VALUES($1,$2,$3,true,'active') ON CONFLICT DO NOTHING", [store.id, store.name, store.city]);
      await client.query('INSERT INTO connectors(id,organization_id) VALUES($1,$2) ON CONFLICT DO NOTHING', ['connector-' + store.id, store.id]);
      await client.query('INSERT INTO store_drafts(id,organization_id,name,city) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', ['draft-' + store.id, store.id, store.name.en, store.city]);
    }
    const users = [
      ['demo-buyer', 'Demo buyer', 'buyer', null],
      ['demo-owner', 'Demo store owner', 'owner', 'demo-riyadh'],
      ['demo-staff', 'Demo store employee', 'staff', 'demo-riyadh'],
      ['demo-operator', 'Demo operator', 'operator', null],
    ];
    for (const user of users) await client.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', user);
    for(const [id,role,permissions] of [
      ['demo-owner','owner',['organization.manage','team.manage','seller.orders','seller.inventory','seller.messages','seller.connector','partnership.manage','partnership.finance']],
      ['demo-staff','staff',['seller.orders','seller.inventory','seller.messages']],
    ] as const)await client.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,legacy_bound) VALUES($1,$2,'demo-riyadh','store',$3,$4,true) ON CONFLICT DO NOTHING",['membership-'+id,id,role,[...permissions]]);

    const rows = [
      ['04152-YZZA6', 'Toyota', { ar: 'فلتر زيت المحرك', en: 'Engine oil filter', ru: 'Масляный фильтр' }, 'filters', '42.00', 12, 'in_stock', 0],
      ['04152-YZZA6', 'Toyota', { ar: 'فلتر زيت المحرك', en: 'Engine oil filter', ru: 'Масляный фильтр' }, 'filters', '38.50', 5, 'in_stock', 1],
      ['04152-YZZA6', 'Toyota', { ar: 'فلتر زيت المحرك', en: 'Engine oil filter', ru: 'Масляный фильтр' }, 'filters', '44.00', null, 'unknown', 2],
      ['0986-494-520', 'Bosch', { ar: 'طقم فحمات الفرامل الأمامية', en: 'Front brake pad set', ru: 'Передние тормозные колодки' }, 'brakes', '185.00', 4, 'in_stock', 0],
      ['0986-494-520', 'Bosch', { ar: 'طقم فحمات الفرامل الأمامية', en: 'Front brake pad set', ru: 'Передние тормозные колодки' }, 'brakes', '179.00', 0, 'out_of_stock', 1],
      ['SK20R11', 'Denso', { ar: 'شمعة احتراق إيريديوم', en: 'Iridium spark plug', ru: 'Иридиевая свеча зажигания' }, 'engine', '54.00', 24, 'in_stock', 2],
      ['SK20R11', 'Denso', { ar: 'شمعة احتراق إيريديوم', en: 'Iridium spark plug', ru: 'Иридиевая свеча зажигания' }, 'engine', '57.00', 8, 'in_stock', 0],
      ['17801-0H050', 'Toyota', { ar: 'فلتر هواء المحرك', en: 'Engine air filter', ru: 'Воздушный фильтр' }, 'filters', '68.00', 7, 'in_stock', 1],
      ['333114', 'KYB', { ar: 'مساعد أمامي', en: 'Front shock absorber', ru: 'Передний амортизатор' }, 'suspension', '295.00', null, 'preorder', 2],
      ['0092-S40-240', 'Bosch', { ar: 'بطارية سيارة', en: 'Car battery', ru: 'Аккумулятор' }, 'electrical', '385.00', 3, 'in_stock', 0],
      ['90916-02679', 'Toyota', { ar: 'سير المحرك', en: 'Engine drive belt', ru: 'Приводной ремень' }, 'engine', '95.00', 0, 'out_of_stock', 2],
      ['001234-AB', 'NurTech Demo', { ar: 'فلتر تجريبي', en: 'Sample filter', ru: 'Учебный фильтр' }, 'filters', '49.50', 8, 'in_stock', 0],
    ];
    // Fixed seed timestamp records when this fixture was checked; it never changes on server refresh.
    const checkedAt = new Date();
    for (let i = 0; i < rows.length; i++) {
      const [partNumber, brand, name, category, price, quantity, stockStatus, storeIndex] = rows[i];
      const store = stores[storeIndex as number];
      await client.query(`INSERT INTO offers(id,organization_id,connector_id,warehouse_id,external_offer_id,part_number,brand,name,category,price,vat_included,quantity,stock_status,source_updated_at,checked_at,is_fixture,published)
        VALUES($1,$2,$3,'main',$4,$5,$6,$7,$8,$9,true,$10,$11,$12,$12,true,true) ON CONFLICT DO NOTHING`,
        ['fixture-' + (i + 1), store.id, 'connector-' + store.id, 'fixture-' + (i + 1), partNumber, brand, name, category, price, quantity, stockStatus, checkedAt]);
    }
    for (const offer of demoVinOffers) {
      const store = stores[offer.storeIndex];
      await client.query(`INSERT INTO offers(id,organization_id,connector_id,warehouse_id,external_offer_id,part_number,brand,name,category,price,vat_included,quantity,stock_status,source_updated_at,checked_at,is_fixture,published)
        VALUES($1,$2,$3,'main',$1,$4,$5,$6,$7,$8,true,$9,'in_stock',$10,$10,true,true) ON CONFLICT DO NOTHING`,
        [offer.id,store.id,'connector-'+store.id,offer.partNumber,offer.brand,offer.name,offer.category,offer.price,offer.quantity,checkedAt]);
    }
    const {bootstrapOrganizationBranches}=await import('./branches');
    await bootstrapOrganizationBranches(client);
    for(const table of ['offers','trade_orders','fitment_requests'])await client.query(`UPDATE ${table} t SET branch_id=b.id FROM organization_branches b WHERE t.branch_id IS NULL AND b.organization_id=t.organization_id AND b.is_primary`);
    const {seedDemoMarketplace}=await import('./demo-marketplace');
    await seedDemoMarketplace(client);
    const {seedDemoWorkshop}=await import('./demo-workshop');
    await seedDemoWorkshop(client);
    const {seedPrivateBuyers}=await import('./demo-private-buyers');
    await seedPrivateBuyers(client);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
