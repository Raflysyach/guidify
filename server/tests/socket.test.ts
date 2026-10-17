import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { io as connect, type Socket } from "socket.io-client";
import { prisma } from "../src/lib/prisma";
import { createSocketServer } from "../src/realtime/socket";
import { app, createBooking, createCustomer, createGuide, resetDb, send, startChat } from "./helpers";

let server: http.Server;
let url: string;
const sockets: Socket[] = [];

beforeAll(async () => {
  server = http.createServer(app);
  createSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  sockets.forEach((s) => s.disconnect());
  await new Promise((r) => server.close(r));
  await prisma.$disconnect();
});

beforeEach(resetDb);

function open(token?: string): Promise<Socket> {
  const socket = connect(url, { auth: token ? { token } : {}, transports: ["websocket"], forceNew: true });
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", reject);
  });
}

type AckResponse = { ok: boolean; data?: any; error?: { code: string; message: string } };
const emit = (socket: Socket, event: string, payload: unknown) =>
  new Promise<AckResponse>((resolve) => socket.emit(event, payload, resolve));

describe("12. Socket.IO respects the same permissions as REST", () => {
  it("rejects connections without a valid token", async () => {
    await expect(open()).rejects.toThrow("UNAUTHORIZED");
    await expect(open("not-a-real-token")).rejects.toThrow("UNAUTHORIZED");
  });

  it("only participants can join a conversation room", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const stranger = await createCustomer("Stranger");
    const id = await startChat(customer, guide);

    const strangerSocket = await open(stranger.token);
    const denied = await emit(strangerSocket, "conversation:join", { conversationId: id });
    expect(denied.ok).toBe(false);
    expect(denied.error?.code).toBe("NOT_FOUND");

    const customerSocket = await open(customer.token);
    expect((await emit(customerSocket, "conversation:join", { conversationId: id })).ok).toBe(true);
  });

  it("delivers persisted messages to participants and enforces quota", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const id = await startChat(customer, guide);

    const guideSocket = await open(guide.token);
    await emit(guideSocket, "conversation:join", { conversationId: id });
    const received = new Promise<any>((resolve) => guideSocket.once("message:new", resolve));

    const customerSocket = await open(customer.token);
    const ack = await emit(customerSocket, "message:send", {
      conversationId: id,
      content: "Hi from the socket",
      clientMessageId: "socket-msg-0001",
    });
    expect(ack.ok).toBe(true);
    const message = await received;
    expect(message.content).toBe("Hi from the socket");
    expect(await prisma.message.count({ where: { id: message.id } })).toBe(1); // stored before broadcast

    // The client cannot pretend to be someone else: the sender always comes from the token.
    expect(message.senderId).toBe(customer.id);

    for (let i = 0; i < 9; i++) await send(customer.agent, id, `rest ${i}`);
    const blocked = await emit(customerSocket, "message:send", { conversationId: id, content: "eleventh" });
    expect(blocked.ok).toBe(false);
    expect(blocked.error?.code).toBe("QUOTA_EXCEEDED");
  });

  it("stops an open socket from sending after the booking is cancelled", async () => {
    const customer = await createCustomer();
    const guide = await createGuide();
    const { booking, conversationId } = await createBooking(customer, guide);
    await guide.agent.post(`/api/bookings/${booking.id}/accept`).expect(200);

    const socket = await open(customer.token);
    await emit(socket, "conversation:join", { conversationId });
    expect((await emit(socket, "message:send", { conversationId, content: "Confirmed chat" })).ok).toBe(true);

    await guide.agent.post(`/api/bookings/${booking.id}/cancel`).expect(200);
    const after = await emit(socket, "message:send", { conversationId, content: "Still there?" });
    expect(after.ok).toBe(false);
    expect(after.error?.code).toBe("CHAT_LOCKED");
  });
});
