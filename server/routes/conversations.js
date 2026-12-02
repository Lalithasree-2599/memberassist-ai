// Conversations, messages and offer declines. Routes only check input, call
// a service and shape the response; the rules live in services/.

const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const { jsonBody } = require('../middleware/errorHandler');
const conversations = require('../services/conversationService');

const guard = [requireAuth, jsonBody];
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});

function createConversationsRouter(ctx) {
  const router = express.Router();

  router.get('/', requireAuth, (req, res) => {
    res.json({ conversations: conversations.listConversations(ctx.db, req.user.memberId) });
  });

  router.post('/', guard, (req, res) => {
    const { conversation, reused } = conversations.createOrReuse(ctx, req.user.memberId);
    res.status(reused ? 200 : 201).json({ conversation, messages: [], escalation: null, reused });
  });

  router.get('/:id', requireAuth, (req, res) => {
    res.json(conversations.getDetail(ctx, req.user.memberId, req.params.id));
  });

  router.post('/:id/messages', guard, (req, res) => {
    res.status(201).json(conversations.addMemberMessage(ctx, req.user.memberId, req.params.id, bodyOf(req).body));
  });

  router.post('/:id/escalation-offer/decline', guard, (req, res) => {
    res.json(conversations.declineOffer(ctx, req.user.memberId, req.params.id, bodyOf(req).message_id));
  });

  return router;
}

module.exports = { createConversationsRouter, bodyOf, guard };
