import { Link, Route, Routes } from "react-router-dom";
import { Compass } from "lucide-react";
import { Layout } from "./components/Layout";
import HomePage from "./pages/HomePage";
import GuidesPage from "./pages/GuidesPage";
import GuideProfilePage from "./pages/GuideProfilePage";
import BookPage from "./pages/BookPage";
import BookingsPage from "./pages/BookingsPage";
import MessagesPage from "./pages/MessagesPage";
import PlannerPage from "./pages/PlannerPage";
import { LoginPage, RegisterPage, RequireAuth } from "./pages/AuthPages";
import { ItinerariesPage, ItineraryDetailPage } from "./pages/ItinerariesPage";
import { EmptyState } from "./components/ui";

function NotFound() {
  return (
    <div className="container-page py-20">
      <EmptyState icon={<Compass className="size-7" />} title="This page wandered off">
        <Link to="/" className="font-bold text-sun-800 underline">Back to the homepage</Link>
      </EmptyState>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="guides" element={<GuidesPage />} />
        <Route path="guides/:slug" element={<GuideProfilePage />} />
        <Route path="planner" element={<PlannerPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="book/:slug" element={<RequireAuth><BookPage /></RequireAuth>} />
        <Route path="bookings" element={<RequireAuth><BookingsPage /></RequireAuth>} />
        <Route path="itineraries" element={<RequireAuth><ItinerariesPage /></RequireAuth>} />
        <Route path="itineraries/:id" element={<RequireAuth><ItineraryDetailPage /></RequireAuth>} />
        <Route path="messages" element={<RequireAuth><MessagesPage /></RequireAuth>} />
        <Route path="messages/:conversationId" element={<RequireAuth><MessagesPage /></RequireAuth>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
