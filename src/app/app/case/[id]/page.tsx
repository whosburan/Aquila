import type { Metadata } from "next";
import InvestigatePage from "@/investigate/InvestigatePage";

export const metadata: Metadata = { title: "Aquila – Case" };

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InvestigatePage key={id} id={id} />;
}
