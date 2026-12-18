import InvestigatePage from "@/investigate/InvestigatePage";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Aquila – Investigation",
};

function readQuery(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const query = raw?.trim();
  return query ? query : undefined;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  return <InvestigatePage query={readQuery(q)} />;
}
