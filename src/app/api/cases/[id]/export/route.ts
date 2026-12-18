import { caseToMarkdown, loadCase } from "@/board/report";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function attachmentName(id: string): string {
  const safe = id.replace(/[^A-Za-z0-9_-]/g, "");
  return `aquila-case-${safe || "case"}.md`;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const format = (request.nextUrl.searchParams.get("format") ?? "md").trim().toLowerCase();
  if (format !== "md") {
    return new Response("Unsupported format", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const found = await loadCase(id);
  if (!found) {
    return new Response("Case not found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new Response(caseToMarkdown(found), {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${attachmentName(id)}"`,
      "Cache-Control": "no-store",
    },
  });
}
