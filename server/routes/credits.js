// 积分余额与最近流水。
import { Router } from 'express';
import { pool } from '../db.js';
import { requireUser, csrfProtection, wrap } from '../auth/middleware.js';
import { PolicyError } from '../model-gateway/policy.js';
import { getJobCost } from '../repositories/shot-cost.js';
import { getBalance, creditCost } from '../credits.js';
import { checkIn, redeemCode, getReferralInfo } from '../activities.js';
import { trackEvent } from '../analytics.js';

export const creditsRouter = Router();

creditsRouter.use(wrap(requireUser));
// SEC-05：登录态的状态变更路由统一挂 CSRF（安全方法自动 no-op）
creditsRouter.use(wrap(csrfProtection));

creditsRouter.post(
  '/checkin',
  wrap(async (req, res) => {
    try {
      res.json(await checkIn(req.user.user_id));
    } catch (e) {
      if (e instanceof PolicyError) return res.status(e.status).json({ error: e.message, code: e.code });
      throw e;
    }
  })
);

creditsRouter.post(
  '/redeem',
  wrap(async (req, res) => {
    try {
      const result = await redeemCode(req.user.user_id, req.body?.code);
      await trackEvent({ userId: req.user.user_id, event: 'credit_redeemed', props: { credits: result?.credits } });
      res.json(result);
    } catch (e) {
      if (e instanceof PolicyError) return res.status(e.status).json({ error: e.message, code: e.code });
      throw e;
    }
  })
);

creditsRouter.get(
  '/referral',
  wrap(async (req, res) => {
    res.json(await getReferralInfo(req.user.user_id));
  })
);

creditsRouter.get(
  '/balance',
  wrap(async (req, res) => {
    const balance = await getBalance(req.user.user_id);
    const { rows } = await pool.query(
      `SELECT delta, balance_after, reason, note, created_at
       FROM credit_ledger WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 20`,
      [req.user.user_id]
    );
    res.json({ balance, ledger: rows });
  })
);

creditsRouter.get('/prices', wrap(async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ image: await creditCost(null, 'image'), video: await creditCost(null, 'video') });
}));

creditsRouter.get('/jobs/:jobId', wrap(async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.jobId)) return res.status(400).json({error:'Invalid job id'});
  const cost = await getJobCost(pool, req.user.user_id, req.params.jobId);
  res.set('Cache-Control', 'no-store');
  if (!cost) return res.status(404).json({error:'Job not found'});
  res.json(cost);
}));
