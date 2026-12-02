// GET /me/membership: the current member's profile (always the token's member).

const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const memberService = require('../services/memberService');
const { localDate } = require('../lib/dates');

function createMeRouter(ctx) {
  const router = express.Router();
  router.get('/membership', requireAuth, (req, res) => {
    res.json(memberService.getProfile(ctx.db, req.user.memberId, localDate(ctx.now())));
  });
  return router;
}

module.exports = { createMeRouter };
