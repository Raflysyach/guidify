import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/async";
import { authUser, requireAuth, requireRole } from "../middleware/auth";
import { messageLimiter } from "../middleware/rateLimit";
import {
  getConversationForUser,
  getUnreadTotal,
  listConversations,
  listMessages,
  markRead,
  sendMessage,
  startPreBookingConversation,
  toConversationDetail,
} from "../services/chatService";

const router = Router();
router.use(requireAuth);

/** GET /api/conversations — the user's inbox. */
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const conversations = await listConversations(authUser(req).id);
    res.json({ conversations });
  }),
);

/** GET /api/conversations/unread-count — total unread messages (navbar badge). */
router.get(
  "/unread-count",
  asyncHandler(async (req, res) => {
    res.json({ unread: await getUnreadTotal(authUser(req).id) });
  }),
);

/** POST /api/conversations — customer starts (or reopens) a pre-booking chat with a guide. */
router.post(
  "/",
  requireRole("CUSTOMER"),
  asyncHandler(async (req, res) => {
    const { guideSlug } = z.object({ guideSlug: z.string().trim().min(1).max(120) }).parse(req.body);
    const result = await startPreBookingConversation(authUser(req).id, guideSlug);
    res.status(result.created ? 201 : 200).json(result);
  }),
);

/** GET /api/conversations/:id — details + the current user's permissions. */
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const me = authUser(req);
    const { conv, access } = await getConversationForUser(String(req.params.id), me.id);
    res.json({ conversation: toConversationDetail(conv, me.id, access) });
  }),
);

const MessagesQuery = z.object({
  before: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

/** GET /api/conversations/:id/messages?before=ISO_DATE&limit=30 — oldest first. */
router.get(
  "/:id/messages",
  asyncHandler(async (req, res) => {
    const { before, limit } = MessagesQuery.parse(req.query);
    res.json(await listMessages(String(req.params.id), authUser(req).id, before, limit));
  }),
);

/** POST /api/conversations/:id/messages — send a text message. */
router.post(
  "/:id/messages",
  messageLimiter,
  asyncHandler(async (req, res) => {
    const result = await sendMessage(String(req.params.id), authUser(req).id, req.body);
    res.status(result.duplicate ? 200 : 201).json(result);
  }),
);

/** PATCH /api/conversations/:id/read — move the read position to now. */
router.patch(
  "/:id/read",
  asyncHandler(async (req, res) => {
    res.json(await markRead(String(req.params.id), authUser(req).id));
  }),
);

export default router;
