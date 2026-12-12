import { createIdentity } from '../apps/api/src/identity/index.ts';
import { runtime } from '../apps/api/src/infrastructure/runtime.ts';
import { transaction } from '../apps/api/src/application/common.ts';

const {pool,verify,secret} = runtime();
try {
  await verify();
  const auth = createIdentity(pool,secret,'http://127.0.0.1:5107');
  for (const [slug,name] of [['alameda','Club Alameda'],['pinos','Los Pinos']] as const) {
    if ((await pool.query('SELECT FROM organizations WHERE slug=$1',[slug])).rowCount) continue;
    const user = await auth.provision(`${slug}@example.test`,'Frontis-demo-2026',`Recepción ${name}`);
    await transaction(pool,async db => {
      const {rows:[org]} = await db.query('INSERT INTO organizations(name,slug) VALUES ($1,$2) RETURNING id',[name,slug]);
      await db.query("INSERT INTO memberships(org_id,user_id,role) VALUES ($1,$2,'owner')",[org.id,user]);
      for (const site of ['Centro','Norte']) {
        const {rows:[venue]} = await db.query("INSERT INTO venues(name,org_id,zone) VALUES ($1,$2,'America/Mexico_City') RETURNING id",[site,org.id]);
        for (const court of ['Frontón 1','Frontón 2','Squash']) {
          await db.query(`INSERT INTO courts(org_id,venue_id,name,open,close,step,rate,deposit,unit,tolerance)
            VALUES ($1,$2,$3,'06:00','23:30',30,$4,0,30,5)`,[org.id,venue.id,court,court==='Squash'?25000:35000]);
        }
      }
    });
    console.log('Fixture local creada',slug);
  }
} finally {
  await pool.end();
}
