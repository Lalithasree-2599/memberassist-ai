// Escalation preview, confirm, status and reconcile ("Check again").

const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const escalations = require('../services/escalationService');
const { guard, bodyOf } = require('./conversations');

function createEscalationsRouter(ctx) {
  const router = express.Router();

  router.get('/:id/escalation/preview', requireAuth, (req, res) => {
    res.json(escalations.preview(ctx, req.user.memberId, req.params.id));
  });

  router.post('/:id/escalation', guard, async (req, res) => {
    const result = await escalations.confirm(ctx, req.user.memberId, req.params.id, bodyOf(req));
    res.status(result.httpStatus).json(result.body);
  });

  router.get('/:id/escalation', requireAuth, (req, res) => {
    res.json(escalations.getStatus(ctx, req.user.memberId, req.params.id));
  });

  router.post('/:id/escalation/reconcile', guard, async (req, res) => {
    res.json(await escalations.reconcile(ctx, req.user.memberId, req.params.id));
  });

  return router;
}

module.exports = { createEscalationsRouter };
