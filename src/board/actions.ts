export type ActionResult = "saved" | "read-only" | "failed";

/** The sample cases are files, so the server answers 409 and the change stays in this browser. */
export async function postAction(
  caseId: string,
  type: "confirm" | "reject" | "hide" | "pin",
  target: "node" | "edge",
  id: string,
): Promise<ActionResult> {
  try {
    const response = await fetch(`/api/cases/${encodeURIComponent(caseId)}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, target, id }),
    });
    return response.ok ? "saved" : response.status === 409 ? "read-only" : "failed";
  } catch {
    return "failed";
  }
}
