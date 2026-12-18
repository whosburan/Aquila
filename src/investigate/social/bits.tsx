import type { Post } from "../types";
import { stanceLabel } from "./model";

const PLATFORM_NAME: Record<Post["platform"], string> = {
  x: "X",
  telegram: "Telegram",
  reddit: "Reddit",
  forum: "Forum",
};

export function PlatformBadge({ platform }: { platform: Post["platform"] }) {
  return <span className="soc-badge">{PLATFORM_NAME[platform]}</span>;
}

export function StanceTag({ stance }: { stance: Post["stance"] }) {
  return <span className={`soc-stance is-${stance}`}>{stanceLabel(stance)}</span>;
}

export function DemoPill() {
  return <span className="soc-demo">Demo data</span>;
}
