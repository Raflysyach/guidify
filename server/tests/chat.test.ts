import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../src/lib/prisma";
import {
  app,
  createBooking,
  createCustomer,
  createGuide,
  loginAgent,
  resetDb,
  send,
  startChat,
} from "./helpers";

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

describe("Pre-booking conversations", () => {
  it("1. a customer can start a pre-booking conversation with an eligible guide", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();

    const res = await customer.agent.post("/api/conversations").send({ guideSlug: guide.slug });
    expect(res.status).toBe(201);

    const again = await customer.agent.post("/api/conversations").send({ guideSlug: guide.slug });
    expect(again.status).toBe(200);
    expect(again.body.conversationId).toBe(res.body.conversationId); // no duplicate chats

    const detail = await customer.agent.get(`/api/conversations/${res.body.conversationId}`);
    expect(detail.body.conversation.access.mode).toBe("PRE_BOOKING");
    expect(detail.body.conversation.access.quota).toEqual({ limit: 10, used: 0, remaining: 10 });
  });

  it("rejects chats with inactive guides and guides starting chats", async () => {
    const customer = await createCustomer();
    const inactive = await createGuide("Inactive", { isActive: false });
    const guide = await createGuide();

    expect((await customer.agent.post("/api/conversations").send({ guideSlug: inactive.slug })).status).toBe(404);
    expect((await guide.agent.post("/api/conversations").send({ guideSlug: guide.slug })).status).toBe(403);
  });

  it("2. an unauthorized user cannot read a conversation", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const stranger = await createCustomer("Stranger");
    const otherGuide = await createGuide("Other");
    const id = await startChat(customer, guide);
    await send(customer.agent, id, "Hello!");

    expect((await request(app).get(`/api/conversations/${id}/messages`)).status).toBe(401);
    expect((await stranger.agent.get(`/api/conversations/${id}`)).status).toBe(404);
    expect((await stranger.agent.get(`/api/conversations/${id}/messages`)).status).toBe(404);
    expect((await otherGuide.agent.get(`/api/conversations/${id}/messages`)).status).toBe(404);
    expect((await send(stranger.agent, id, "Let me in")).status).toBe(404);

    const list = await otherGuide.agent.get("/api/conversations");
    expect(list.body.conversations).toHaveLength(0);
  });

  it("3-5. each side can send 10 pre-booking messages; the 11th is rejected", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const id = await startChat(customer, guide);

    for (let i = 1; i <= 10; i++) {
      const res = await send(customer.agent, id, `Customer message ${i}`);
      expect(res.status).toBe(201);
      expect(res.body.access.quota.remaining).toBe(10 - i);
    }
    const eleventh = await send(customer.agent, id, "One more?");
    expect(eleventh.status).toBe(403);
    expect(eleventh.body.error.code).toBe("QUOTA_EXCEEDED");

    for (let i = 1; i <= 10; i++) {
      expect((await send(guide.agent, id, `Guide reply ${i}`)).status).toBe(201);
    }
    const guideEleventh = await send(guide.agent, id, "Extra reply");
    expect(guideEleventh.status).toBe(403);
    expect(guideEleventh.body.error.code).toBe("QUOTA_EXCEEDED");

    expect(await prisma.message.count({ where: { conversationId: id } })).toBe(20);
  });

  it("6. failed requests do not consume quota", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const id = await startChat(customer, guide);

    expect((await send(customer.agent, id, "   ")).status).toBe(400); // empty
    expect((await send(customer.agent, id, "x".repeat(1001))).status).toBe(400); // too long
    expect((await customer.agent.post(`/api/conversations/${id}/messages`).send({})).status).toBe(400);

    const ok = await send(customer.agent, id, "First real message");
    expect(ok.body.access.quota.used).toBe(1);
  });

  it("retried messages with the same clientMessageId are saved once", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const id = await startChat(customer, guide);

    const first = await send(customer.agent, id, "Hello", "client-msg-0001");
    const retry = await send(customer.agent, id, "Hello", "client-msg-0001");
    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    expect(retry.body.message.id).toBe(first.body.message.id);
    expect(await prisma.message.count({ where: { conversationId: id } })).toBe(1);
    const conv = await prisma.conversation.findUniqueOrThrow({ where: { id } });
    expect(conv.customerPreBookingCount).toBe(1);
  });

  it("7. concurrent requests cannot bypass the quota", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const id = await startChat(customer, guide);
    for (let i = 0; i < 7; i++) await send(customer.agent, id, `warm-up ${i}`);

    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => send(customer.agent, id, `burst ${i}`)),
    );
    const accepted = results.filter((r) => r.status === 201).length;
    const rejected = results.filter((r) => r.status === 403).length;
    expect(accepted).toBe(3);
    expect(rejected).toBe(5);

    const conv = await prisma.conversation.findUniqueOrThrow({ where: { id } });
    expect(conv.customerPreBookingCount).toBe(10);
    expect(await prisma.message.count({ where: { conversationId: id, senderId: customer.id } })).toBe(10);
  });
});

describe("Booking lifecycle and chat permissions", () => {
  it("8. a PENDING booking does not unlock full chat", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const id = await startChat(customer, guide);
    for (let i = 0; i < 10; i++) await send(customer.agent, id, `msg ${i}`);

    const { booking, conversationId } = await createBooking(customer, guide, id);
    expect(conversationId).toBe(id);
    expect(booking.status).toBe("PENDING");
    expect(booking.totalPrice).toBe(1_000_000); // 2 days x 500k, computed on the server

    const detail = await customer.agent.get(`/api/conversations/${id}`);
    expect(detail.body.conversation.access.mode).toBe("PRE_BOOKING");
    expect((await send(customer.agent, id, "Still limited?")).status).toBe(403);
  });

  it("9. a CONFIRMED booking unlocks full chat for the correct participants only", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const id = await startChat(customer, guide);
    for (let i = 0; i < 10; i++) await send(customer.agent, id, `msg ${i}`);
    const { booking } = await createBooking(customer, guide, id);

    // The customer cannot confirm their own booking.
    expect((await customer.agent.post(`/api/bookings/${booking.id}/accept`)).status).toBe(403);
    const accepted = await guide.agent.post(`/api/bookings/${booking.id}/accept`);
    expect(accepted.status).toBe(200);
    expect(accepted.body.booking.status).toBe("CONFIRMED");

    for (let i = 0; i < 5; i++) expect((await send(customer.agent, id, `full chat ${i}`)).status).toBe(201);
    const detail = await customer.agent.get(`/api/conversations/${id}`);
    expect(detail.body.conversation.access.mode).toBe("FULL");
    expect(detail.body.conversation.access.quota).toBeNull();

    // A second, unrelated pre-booking chat with the same guide stays limited.
    const newChat = await startChat(customer, guide);
    expect(newChat).not.toBe(id);
    const newDetail = await customer.agent.get(`/api/conversations/${newChat}`);
    expect(newDetail.body.conversation.access.mode).toBe("PRE_BOOKING");

    // Another customer's conversation with the same guide is unaffected.
    const other = await createCustomer("Other");
    const otherChat = await startChat(other, guide);
    const otherDetail = await other.agent.get(`/api/conversations/${otherChat}`);
    expect(otherDetail.body.conversation.access.mode).toBe("PRE_BOOKING");
  });

  it("10. rejected or cancelled bookings cannot continue messaging", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();

    const first = await createBooking(customer, guide);
    await guide.agent.post(`/api/bookings/${first.booking.id}/reject`).expect(200);
    const afterReject = await send(customer.agent, first.conversationId, "Why?");
    expect(afterReject.status).toBe(403);
    expect(afterReject.body.error.code).toBe("CHAT_LOCKED");

    const second = await createBooking(customer, guide);
    expect(second.conversationId).not.toBe(first.conversationId);
    await guide.agent.post(`/api/bookings/${second.booking.id}/accept`).expect(200);
    expect((await send(customer.agent, second.conversationId, "See you!")).status).toBe(201);
    await customer.agent.post(`/api/bookings/${second.booking.id}/cancel`).expect(200);
    expect((await send(guide.agent, second.conversationId, "Oh no")).status).toBe(403);

    // History stays readable.
    const history = await customer.agent.get(`/api/conversations/${second.conversationId}/messages`);
    expect(history.status).toBe(200);
    expect(history.body.messages.some((m: { content: string }) => m.content === "See you!")).toBe(true);

    // Cancelled bookings cannot be accepted again.
    expect((await guide.agent.post(`/api/bookings/${second.booking.id}/accept`)).status).toBe(409);
  });

  it("11. messages persist across logout and login", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const id = await startChat(customer, guide);
    await send(customer.agent, id, "Remember me");

    await customer.agent.post("/api/auth/logout").expect(200);
    expect((await customer.agent.get(`/api/conversations/${id}/messages`)).status).toBe(401);

    const fresh = await loginAgent(customer.email);
    const res = await fresh.get(`/api/conversations/${id}/messages`);
    expect(res.body.messages.map((m: { content: string }) => m.content)).toContain("Remember me");
  });

  it("13. unread counts update correctly", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const id = await startChat(customer, guide);
    await send(customer.agent, id, "one");
    await send(customer.agent, id, "two");

    let inbox = await guide.agent.get("/api/conversations");
    expect(inbox.body.conversations[0].unreadCount).toBe(2);
    expect((await guide.agent.get("/api/conversations/unread-count")).body.unread).toBe(2);
    // Your own messages are never unread for you.
    expect((await customer.agent.get("/api/conversations")).body.conversations[0].unreadCount).toBe(0);

    await guide.agent.patch(`/api/conversations/${id}/read`).expect(200);
    inbox = await guide.agent.get("/api/conversations");
    expect(inbox.body.conversations[0].unreadCount).toBe(0);

    await new Promise((r) => setTimeout(r, 10));
    await send(customer.agent, id, "three");
    inbox = await guide.agent.get("/api/conversations");
    expect(inbox.body.conversations[0].unreadCount).toBe(1);
    expect(inbox.body.conversations[0].lastMessage.content).toBe("three");
  });
});
