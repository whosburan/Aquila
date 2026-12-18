import { Suspense } from "react";
import { Board } from "@/board/Board";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <Board />
    </Suspense>
  );
}
