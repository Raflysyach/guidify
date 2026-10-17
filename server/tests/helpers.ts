import bcrypt from "bcryptjs";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signToken } from "../src/lib/auth";

export const app = createApp();
export const PASSWORD = "Password123!";
let passwordHash: string | null = null;
let counter = 0;

export async function resetDb() {
  await prisma.message.deleteMany();
  await prisma.conversationParticipant.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.review.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.tourPackage.deleteMany();
  await prisma.tourGuideProfile.deleteMany();
  await prisma.user.deleteMany();
}

async function hash() {
  passwordHash ??= await bcrypt.hash(PASSWORD, 4);
  return passwordHash;
}

export async function createCustomer(name = "Customer") {
  counter++;
  const user = await prisma.user.create({
    data: { email: `customer${counter}@test.dev`, displayName: `${name} ${counter}`, passwordHash: await hash() },
  });
  return { ...user, agent: await loginAgent(user.email), token: signToken(user.id) };
}

export async function createGuide(name = "Guide", opts: { isActive?: boolean } = {}) {
  counter++;
  const user = await prisma.user.create({
    data: {
      email: `guide${counter}@test.dev`,
      displayName: `${name} ${counter}`,
      passwordHash: await hash(),
      role: "GUIDE",
      guideProfile: {
        create: {
          slug: `guide-${counter}`,
          headline: "Friendly local guide",
          bio: "Test guide biography that is long enough.",
          city: "Ubud",
          province: "Bali",
          languages: ["English"],
          specialties: ["Culture"],
          pricePerDay: 500000,
          guidingSince: 2018,
          maxGroupSize: 6,
          isVerified: true,
          isActive: opts.isActive ?? true,
        },
      },
    },
    include: { guideProfile: true },
  });
  return { ...user, slug: user.guideProfile!.slug, agent: await loginAgent(user.email), token: signToken(user.id) };
}

export async function loginAgent(email: string) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

export function isoDate(daysFromToday: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

/** Starts a pre-booking chat and returns its id. */
export async function startChat(customer: { agent: request.Agent }, guide: { slug: string }) {
  const res = await customer.agent.post("/api/conversations").send({ guideSlug: guide.slug });
  if (res.status !== 201 && res.status !== 200) throw new Error(JSON.stringify(res.body));
  return res.body.conversationId as string;
}

export function send(agent: request.Agent, conversationId: string, content: string, clientMessageId?: string) {
  return agent.post(`/api/conversations/${conversationId}/messages`).send({ content, clientMessageId });
}

export async function createBooking(customer: { agent: request.Agent }, guide: { slug: string }, conversationId?: string) {
  const res = await customer.agent.post("/api/bookings").send({
    guideSlug: guide.slug,
    conversationId,
    destination: "Ubud, Bali",
    startDate: isoDate(10),
    endDate: isoDate(11),
    travelers: 2,
  });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body as { booking: { id: string; status: string; totalPrice: number }; conversationId: string };
}
