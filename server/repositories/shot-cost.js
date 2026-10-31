// A missing/foreign job is unknown, never a free generation.
export async function getJobCost(client, userId, jobId) {
  const { rows } = await client.query(`
    SELECT COALESCE(SUM(CASE WHEN l.delta < 0 THEN -l.delta ELSE 0 END), 0)::float8 AS charged,
           COALESCE(SUM(CASE WHEN l.delta > 0 THEN l.delta ELSE 0 END), 0)::float8 AS refunded,
           COALESCE(-SUM(l.delta), 0)::float8 AS net
    FROM model_jobs j
    LEFT JOIN credit_ledger l ON l.ref_id = j.invocation_id
      AND l.ref_type = 'invocation' AND l.user_id = j.user_id
    WHERE j.user_id = $1 AND j.id = $2
    GROUP BY j.id`, [userId, jobId]);
  return rows[0] || null;
}
