import { TreePine } from "lucide-react";
import { Badge } from "./ui/Badge";

/** Marks a Christmas (fun) session: it stays in the history but counts for nothing. */
export function ChristmasBadge({ long = false }: { long?: boolean }) {
  return (
    <Badge tone="green" size={long ? "sm" : "xs"} className="gap-1">
      <TreePine className="size-3" aria-hidden="true" />
      {long ? "Christmas · doesn't count for SR, points or standings" : "Christmas"}
    </Badge>
  );
}
