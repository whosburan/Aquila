import { NextResponse } from "next/server";
import { loadExportCase } from "@/board/load-case";
import { caseToMarkdown } from "@/board/markdown";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const format = new URL(request.url).searchParams.get("format");
  if (format !== "md") {
    return NextResponse.json({ error: "format must be md" }, { status: 400 });
  }

  const found = loadExportCase(id);
  if (!found) {
    return NextResponse.json({ error: "case not found" }, { status: 404 });
  }

  const body = caseToMarkdown(found);
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="aquila-${id}.md"`,
      "Cache-Control": "no-store",
    },
  });
}
