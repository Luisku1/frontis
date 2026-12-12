import { createHash, randomBytes } from 'node:crypto';
import type { Pool } from 'pg';

const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export function membershipStore(pool: Pool) {
  async function memberships(userId: string) {
    const result = await pool.query(`
      SELECT m.org_id AS "orgId", o.name, o.slug, m.role,
             ARRAY(SELECT v.id FROM venues v WHERE v.org_id = m.org_id
                   AND (m.role = 'owner' OR v.id = m.venue_id) ORDER BY v.name, v.id) AS "venueIds"
      FROM memberships m JOIN organizations o ON o.id = m.org_id
      WHERE m.user_id = $1 ORDER BY o.name, o.id`, [userId]);
    return result.rows;
  }

  async function staff(ownerId: string, orgId: string) {
    const result = await pool.query(`
      SELECT u.id, u.name, u.email, m.venue_id AS "venueId"
      FROM memberships owner
      LEFT JOIN memberships m ON m.org_id = owner.org_id AND m.role = 'manager'
      LEFT JOIN "user" u ON u.id = m.user_id
      WHERE owner.org_id = $1 AND owner.user_id = $2 AND owner.role = 'owner'
      ORDER BY u.name, u.id`, [orgId, ownerId]);
    // La fila nula del LEFT JOIN distingue un equipo vacío de un propietario ajeno.
    return result.rowCount ? result.rows.filter((row) => row.id) : null;
  }

  async function invite(ownerId: string, orgId: string, venueId: string, email: string) {
    const token = randomBytes(32).toString('base64url');
    const result = await pool.query(`
      INSERT INTO staff_invitations (org_id, venue_id, email, invited_by, token_hash, expires_at)
      SELECT v.org_id, v.id, $4, m.user_id, $5, now() + interval '24 hours'
      FROM memberships m JOIN venues v ON v.org_id = m.org_id
      WHERE m.org_id = $1 AND m.user_id = $2 AND m.role = 'owner' AND v.id = $3
        AND NOT EXISTS (
          SELECT FROM memberships existing JOIN "user" u ON u.id = existing.user_id
          WHERE existing.org_id = m.org_id AND u.email = $4
        )
      ON CONFLICT (org_id, email) DO UPDATE
      SET venue_id = excluded.venue_id, invited_by = excluded.invited_by,
          token_hash = excluded.token_hash, expires_at = excluded.expires_at`,
      [orgId, ownerId, venueId, email, digest(token)]);
    return result.rowCount ? token : null;
  }

  async function invitedEmail(token: string) {
    const result = await pool.query<{email: string}>(`
      SELECT email FROM staff_invitations WHERE token_hash = $1 AND expires_at > now()`, [digest(token)]);
    return result.rows[0]?.email;
  }

  // La credencial por sí sola no otorga acceso. Consumo y permiso son una sola escritura.
  async function accept(token: string, userId: string) {
    const result = await pool.query(`
      WITH claimed AS (
        DELETE FROM staff_invitations i USING memberships m, "user" u
        WHERE i.token_hash = $1 AND i.expires_at > now()
          AND m.org_id = i.org_id AND m.user_id = i.invited_by AND m.role = 'owner'
          AND u.id = $2 AND u.email = i.email
        RETURNING i.org_id, i.venue_id
      )
      INSERT INTO memberships (org_id, user_id, role, venue_id)
      SELECT org_id, $2, 'manager', venue_id FROM claimed
      ON CONFLICT (org_id, user_id) DO NOTHING`, [digest(token), userId]);
    return result.rowCount === 1;
  }

  async function revoke(ownerId: string, orgId: string, userId: string) {
    const result = await pool.query(`
      WITH removed AS (
        DELETE FROM memberships m USING memberships owner
        WHERE owner.org_id = $1 AND owner.user_id = $2 AND owner.role = 'owner'
          AND m.org_id = owner.org_id AND m.user_id = $3 AND m.role = 'manager'
        RETURNING m.user_id
      ), invalidated AS (
        DELETE FROM "session" WHERE "userId" IN (SELECT user_id FROM removed)
      ), withdrawn AS (
        DELETE FROM staff_invitations i USING removed r, "user" u
        WHERE i.org_id = $1 AND u.id = r.user_id AND i.email = u.email
      )
      SELECT user_id FROM removed`, [orgId, ownerId, userId]);
    return result.rowCount === 1;
  }

  return { memberships, staff, invite, invitedEmail, accept, revoke };
}
