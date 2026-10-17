export type Role = "CUSTOMER" | "GUIDE" | "ADMIN";
export type BookingStatus = "PENDING" | "CONFIRMED" | "REJECTED" | "CANCELLED" | "COMPLETED";

export type Me = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  avatarUrl: string | null;
  guideSlug: string | null;
};

export type GuideCard = {
  id: string;
  userId: string;
  slug: string;
  displayName: string;
  avatarUrl: string | null;
  headline: string;
  city: string;
  province: string;
  coverUrl: string | null;
  languages: string[];
  specialties: string[];
  pricePerDay: number;
  guidingSince: number;
  maxGroupSize: number;
  isVerified: boolean;
  ratingAvg: number;
  ratingCount: number;
};

export type GuideProfile = GuideCard & {
  bio: string;
  completedTrips: number;
  packages: { id: string; title: string; description: string; durationHours: number; price: number }[];
  reviews: { id: string; rating: number; comment: string; createdAt: string; authorName: string; authorAvatarUrl: string | null }[];
};

export type Destination = { city: string; province: string; guideCount: number };

export type Booking = {
  id: string;
  customerId: string;
  guideId: string;
  destination: string;
  startDate: string;
  endDate: string;
  travelers: number;
  notes: string | null;
  totalPrice: number;
  status: BookingStatus;
  createdAt: string;
  respondedAt: string | null;
  cancelledAt: string | null;
};

export type ItinerarySummary = { id: string; title: string; city: string; days: number };

export type ItinerarySlot = { slot: string; title: string; detail: string };
export type ItineraryDay = { day: number; slots: ItinerarySlot[] };

export type Itinerary = {
  id: string;
  ownerId: string;
  title: string;
  city: string;
  days: number;
  interests: string[];
  plan: ItineraryDay[];
  createdAt: string;
  updatedAt: string;
};

export type BookingView = Booking & {
  customer: { id: string; displayName: string; avatarUrl: string | null };
  guide: { id: string; displayName: string; avatarUrl: string | null; slug: string | null; city: string | null };
  conversationId: string | null;
  review: { id: string; rating: number } | null;
  itinerary: ItinerarySummary | null;
};

export type Quota = { limit: number; used: number; remaining: number };

export type ChatAccess = {
  viewerRole: "CUSTOMER" | "GUIDE";
  mode: "PRE_BOOKING" | "FULL" | "READ_ONLY";
  canSend: boolean;
  lockReason: null | "QUOTA_EXHAUSTED" | "BOOKING_REJECTED" | "BOOKING_CANCELLED" | "TRIP_COMPLETED" | "CONVERSATION_CLOSED";
  quota: Quota | null;
  otherQuota: Quota | null;
  attachmentsEnabled: boolean;
  locationSharingEnabled: boolean;
};

export type Message = {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  type: "TEXT" | "SYSTEM";
  clientMessageId: string | null;
  createdAt: string;
};

export type ConversationDetail = {
  id: string;
  status: "ACTIVE" | "CLOSED";
  otherUser: { id: string; displayName: string; avatarUrl: string | null; role: "GUIDE" | "CUSTOMER"; guideSlug: string | null };
  guide: {
    userId: string;
    displayName: string;
    avatarUrl: string | null;
    slug: string;
    headline: string;
    city: string;
    province: string;
    pricePerDay: number;
    languages: string[];
    isVerified: boolean;
    ratingAvg: number;
    ratingCount: number;
  } | null;
  booking: (Booking & { itinerary: ItinerarySummary | null }) | null;
  access: ChatAccess;
  myLastReadAt: string | null;
  otherLastReadAt: string | null;
  lastMessageAt: string | null;
  createdAt: string;
};

export type ConversationListItem = ConversationDetail & {
  lastMessage: Message | null;
  unreadCount: number;
};
