import { useMemo, useState } from "react";
import { Position, type NodeHandle } from "@xyflow/react";

/**
 * Keeps handing out the same object until its content changes. A running case updates with every agent
 * message, and most of those change nothing on the map in front of the reader.
 */
export function useStable<T>(value: T): T {
  const key = useMemo(() => JSON.stringify(value), [value]);
  const [held, setHeld] = useState({ key, value });
  if (held.key === key) return held.value;
  setHeld({ key, value });
  return value;
}

type Side = "left" | "right" | "top" | "bottom";

/**
 * The size of a card and where lines attach to it. React Flow normally measures both, and after every
 * update it takes the lines and their amounts off the map until it has measured again. Stating them
 * keeps the lines in place.
 */
export function fixedCard(
  width: number,
  height: number,
  ports: { id: (side: Side) => string; type: "source" | "target" }[],
  sides: readonly Side[] = ["left", "right", "top", "bottom"],
  port = 6,
): { measured: { width: number; height: number }; handles: NodeHandle[] } {
  const half = port / 2;
  const spot = {
    left: { position: Position.Left, x: -half, y: height / 2 - half },
    right: { position: Position.Right, x: width - half, y: height / 2 - half },
    top: { position: Position.Top, x: width / 2 - half, y: -half },
    bottom: { position: Position.Bottom, x: width / 2 - half, y: height - half },
  };
  return {
    measured: { width, height },
    handles: ports.flatMap(({ id, type }) => sides.map((side) => ({ id: id(side), type, ...spot[side], width: port, height: port }))),
  };
}
