/**
 * Demo data for local development.
 * Run with:  npm run db:seed   (inside the server folder)
 *
 * WARNING: this wipes the Guidify tables first. Never run it against production data.
 */
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";

const DEMO_PASSWORD = "Password123!";

type GuideSeed = {
  email: string;
  displayName: string;
  slug: string;
  headline: string;
  bio: string;
  city: string;
  province: string;
  languages: string[];
  specialties: string[];
  pricePerDay: number;
  guidingSince: number;
  maxGroupSize: number;
  packages: { title: string; description: string; durationHours: number; price: number }[];
};

const guides: GuideSeed[] = [
  {
    email: "wayan@guidify.test",
    displayName: "Wayan Putra",
    slug: "wayan-putra-ubud",
    headline: "Ubud-born guide for sunrise treks, temples and village life",
    bio: "I grew up between the rice terraces of Ubud and have been guiding travelers since 2016. I love showing guests the Bali most visitors never see: quiet temples at dawn, family-run warungs and the craft villages where my neighbours still carve and paint by hand.\n\nI'll help you dress and behave respectfully at every temple, and I always adapt the pace to your group.",
    city: "Ubud",
    province: "Bali",
    languages: ["English", "Indonesian", "Balinese"],
    specialties: ["Culture", "Trekking", "Temples", "Food"],
    pricePerDay: 750000,
    guidingSince: 2016,
    maxGroupSize: 6,
    packages: [
      { title: "Mount Batur Sunrise Trek", description: "Early pickup, a guided climb to the crater rim for sunrise, and breakfast cooked with volcanic steam.", durationHours: 8, price: 1200000 },
      { title: "Ubud Temples & Rice Terraces", description: "Tirta Empul water temple, Tegallalang terraces and a local lunch with a farming family.", durationHours: 7, price: 900000 },
    ],
  },
  {
    email: "sari@guidify.test",
    displayName: "Sari Rahayu",
    slug: "sari-rahayu-yogyakarta",
    headline: "Heritage storyteller for Borobudur, Prambanan and the Kraton",
    bio: "Yogyakarta is my home and my classroom. I studied history at Gadjah Mada University and now share the stories behind Borobudur, Prambanan and the Sultan's palace. Join me for a batik workshop, a sunrise over Borobudur, or an evening of street food on Malioboro.",
    city: "Yogyakarta",
    province: "DI Yogyakarta",
    languages: ["English", "Indonesian", "Javanese"],
    specialties: ["Heritage", "History", "Batik", "Food"],
    pricePerDay: 650000,
    guidingSince: 2018,
    maxGroupSize: 8,
    packages: [
      { title: "Borobudur Sunrise & Village Cycling", description: "Sunrise from the temple, then an easy bike ride through the villages around it.", durationHours: 6, price: 850000 },
      { title: "Batik Workshop & Kraton Walk", description: "Make your own batik with a local artisan, then explore the Sultan's palace.", durationHours: 5, price: 600000 },
    ],
  },
  {
    email: "yosef@guidify.test",
    displayName: "Yosef Ndun",
    slug: "yosef-ndun-labuan-bajo",
    headline: "Island-hopping and Komodo guide in Labuan Bajo",
    bio: "I was born in Flores and have spent ten years on boats around Komodo National Park. Safety comes first with me: I brief every group before we meet the dragons, and I know the quiet beaches and snorkel spots between the crowds.",
    city: "Labuan Bajo",
    province: "Nusa Tenggara Timur",
    languages: ["English", "Indonesian"],
    specialties: ["Island tours", "Snorkeling", "Wildlife"],
    pricePerDay: 900000,
    guidingSince: 2015,
    maxGroupSize: 10,
    packages: [
      { title: "Komodo & Pink Beach Day Trip", description: "Speedboat to Komodo Island, a ranger-led dragon walk and snorkeling at Pink Beach.", durationHours: 10, price: 2500000 },
    ],
  },
  {
    email: "rina@guidify.test",
    displayName: "Rina Siregar",
    slug: "rina-siregar-lake-toba",
    headline: "Batak culture and Lake Toba explorer",
    bio: "Horas! I'm a Batak guide from Samosir Island. I'll take you to traditional villages, stone chairs of the old kings and the best viewpoints over the largest volcanic lake in the world, with plenty of stories along the way.",
    city: "Samosir",
    province: "Sumatera Utara",
    languages: ["English", "Indonesian", "Batak"],
    specialties: ["Culture", "Nature", "Photography"],
    pricePerDay: 550000,
    guidingSince: 2019,
    maxGroupSize: 6,
    packages: [
      { title: "Samosir Villages by Scooter", description: "Visit Tomok, Ambarita and Huta Siallagan with lunch by the lake.", durationHours: 6, price: 650000 },
    ],
  },
  {
    email: "dimas@guidify.test",
    displayName: "Dimas Pratama",
    slug: "dimas-pratama-bandung",
    headline: "Bandung food, coffee and volcano day trips",
    bio: "I'm a Bandung local and a coffee nerd. Let's walk the colonial streets of Braga, taste the city's best street food and drive up to Kawah Putih and the tea plantations of Ciwidey.",
    city: "Bandung",
    province: "Jawa Barat",
    languages: ["English", "Indonesian", "Sundanese"],
    specialties: ["Food", "Coffee", "Nature"],
    pricePerDay: 500000,
    guidingSince: 2020,
    maxGroupSize: 6,
    packages: [
      { title: "Kawah Putih & Tea Plantation", description: "The white crater lake, Rancabali tea fields and a hot-spring stop on the way back.", durationHours: 9, price: 950000 },
    ],
  },
  {
    email: "lalu@guidify.test",
    displayName: "Lalu Ahmad",
    slug: "lalu-ahmad-lombok",
    headline: "Lombok waterfalls, Sasak villages and the Gili islands",
    bio: "I'm a Sasak guide from central Lombok. Hike to Tiu Kelep waterfall with me, visit a traditional weaving village and spend a lazy afternoon snorkeling around the Gilis.",
    city: "Mataram",
    province: "Nusa Tenggara Barat",
    languages: ["English", "Indonesian", "Sasak"],
    specialties: ["Waterfalls", "Culture", "Beaches"],
    pricePerDay: 600000,
    guidingSince: 2017,
    maxGroupSize: 8,
    packages: [
      { title: "Sendang Gile & Tiu Kelep Waterfalls", description: "A jungle hike to two of Lombok's most beautiful waterfalls.", durationHours: 6, price: 700000 },
    ],
  },
];

const sampleReviews = [
  { rating: 5, comment: "Thoughtful, punctual and full of stories. The pace was perfect for our family." },
  { rating: 5, comment: "Felt like exploring with a friend who knows everyone. Highly recommended." },
  { rating: 4, comment: "Great day overall. Lunch spot was a highlight." },
];

async function main() {
  console.log("Clearing existing data...");
  await prisma.message.deleteMany();
  await prisma.conversationParticipant.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.review.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.itinerary.deleteMany();
  await prisma.tourPackage.deleteMany();
  await prisma.tourGuideProfile.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  console.log("Creating customers...");
  const alice = await prisma.user.create({
    data: { email: "alice@guidify.test", displayName: "Alice Tan", passwordHash, role: "CUSTOMER" },
  });
  const ben = await prisma.user.create({
    data: { email: "ben@guidify.test", displayName: "Ben Carter", passwordHash, role: "CUSTOMER" },
  });

  console.log("Creating guides...");
  for (const g of guides) {
    const user = await prisma.user.create({
      data: {
        email: g.email,
        displayName: g.displayName,
        passwordHash,
        role: "GUIDE",
        guideProfile: {
          create: {
            slug: g.slug,
            headline: g.headline,
            bio: g.bio,
            city: g.city,
            province: g.province,
            languages: g.languages,
            specialties: g.specialties,
            pricePerDay: g.pricePerDay,
            guidingSince: g.guidingSince,
            maxGroupSize: g.maxGroupSize,
            isVerified: true,
            packages: { create: g.packages },
          },
        },
      },
    });

    // Past completed trips with reviews, so profiles have ratings.
    const reviewers = [alice, ben, alice];
    let total = 0;
    for (let i = 0; i < sampleReviews.length; i++) {
      const start = new Date(Date.UTC(2026, 4 + i, 10));
      const end = new Date(Date.UTC(2026, 4 + i, 11));
      const booking = await prisma.booking.create({
        data: {
          customerId: reviewers[i].id,
          guideId: user.id,
          destination: `${g.city}, ${g.province}`,
          startDate: start,
          endDate: end,
          travelers: 2,
          totalPrice: g.pricePerDay * 2,
          status: "COMPLETED",
          respondedAt: start,
        },
      });
      await prisma.review.create({
        data: {
          bookingId: booking.id,
          authorId: reviewers[i].id,
          guideId: user.id,
          rating: sampleReviews[i].rating,
          comment: sampleReviews[i].comment,
        },
      });
      total += sampleReviews[i].rating;
    }

    await prisma.tourGuideProfile.update({
      where: { userId: user.id },
      data: {
        ratingAvg: Math.round((total / sampleReviews.length) * 10) / 10,
        ratingCount: sampleReviews.length,
      },
    });
  }

  console.log("\nSeed complete. Demo accounts (password for all: %s):", DEMO_PASSWORD);
  console.log("  Customers: alice@guidify.test, ben@guidify.test");
  console.log("  Guides:    " + guides.map((g) => g.email).join(", "));
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
