import { Outlet } from "react-router-dom";
import { Nav, Footer, Container, SectionHeader } from "@/components/marketing/layout";

export function MarketingPage() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10"><Outlet /></main>
      <Footer />
    </div>
  );
}
