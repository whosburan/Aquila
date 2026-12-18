export async function postAction(
  caseId: string,
  type: "confirm" | "reject" | "hide" | "pin",
  target: "node" | "edge",
  id: string,
): Promise<void> {
  try {
    await fetch(`/api/cases/${encodeURIComponent(caseId)}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, target, id }),
    });
  } catch {
    // The board stays up when the action request fails.
  }
}
