// Bounded, explicit cleanup of expired authentication artifacts. No vault content is deleted.
import { PrismaClient } from '@prisma/client';
const [mode, ...args] = process.argv.slice(2);
const batch = args.length === 0 ? 500 : Number(args[0]);
if (!process.env.DATABASE_URL || !['--check', '--apply'].includes(mode) || args.length > 1 || !Number.isInteger(batch) || batch < 1 || batch > 5000) {
  console.error('Usage: npm run maintenance -- --check|--apply [batch-size 1..5000]');
  process.exit(2);
}
const db = new PrismaClient();
try {
  // Use the database clock; a 24-hour grace period avoids interfering with near-expiry operations.
  const [{ cutoff }] = await db.$queryRaw`SELECT timezone('UTC', CURRENT_TIMESTAMP) - interval '24 hours' AS cutoff`;
  const results = await db.$transaction(async tx => {
    const out = {};
    for (const [name, key] of [['session','id'],['invitation','id'],['serviceToken','id'],['oidcFlow','browserHash'],['rateLimit','key']]) {
      const model = tx[name];
      const expired = { expiresAt: { lt: cutoff } };
      const total = await model.count({ where: expired });
      let removed = 0;
      if (mode === '--apply' && total) {
        const rows = await model.findMany({ where: expired, select: { [key]: true }, orderBy: [{ expiresAt: 'asc' }, { [key]: 'asc' }], take: batch });
        if (rows.length) {
          // Repeat the expiry predicate so concurrent refreshes cannot be deleted.
          const result = await model.deleteMany({ where: { ...expired, [key]: { in: rows.map(row => row[key]) } } });
          removed = result.count;
        }
      }
      out[name] = { eligible: total, removed };
    }
    return out;
  }, { timeout: 30000 });
  console.log(JSON.stringify({ mode, cutoff, batch, results }, null, 2));
} catch {
  console.error('Maintenance failed. Verify database access and migration status; no record values were logged.');
  process.exitCode = 1;
} finally { await db.$disconnect(); }
