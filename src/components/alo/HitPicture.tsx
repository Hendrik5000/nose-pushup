import { MiraMark } from "@/components/mira/MiraMark";
import { Dumbbell, MessageCircle, NotebookPen, Settings2, Trophy, Wrench } from "lucide-react";
import { MARKETPLACE_ICON_COMPONENTS } from "@/components/marketplace/MarketplaceIcon";
import { STUDIO_ICONS } from "@/components/studio/studio-icons";
import { TOOL_ICONS } from "@/components/tools/tool-icons";
import { aloAppTurn } from "@/lib/alo-app-sections";
import { searchArea } from "@/lib/alo-ui";
import { toolTurn } from "@/lib/tool-groups";
import { AppIcon } from "./AppIcon";
import type { Hit } from "./GlobalSearch";

const APP: Record<string, string> = {
  inbox: "postfach",
  game: "games",
  sports: "sport",
  league: "battle-league",
  hub: "tools",
};
const AREA = {
  training: { Icon: Dumbbell, turn: 150 },
  mira: { Icon: MiraMark, turn: 0 },
  nexus: { Icon: MessageCircle, turn: 9 },
  alo: { Icon: NotebookPen, turn: 180 },
};

/** The same coloured signs as in the app library, so a hit is known before it is read. */
export function HitPicture({ hit }: { hit: Hit }) {
  if (hit.smallToolId)
    return (
      <AppIcon
        id={hit.smallToolId}
        Icon={TOOL_ICONS[hit.smallToolId]}
        turn={toolTurn(hit.smallToolId)}
      />
    );
  if (hit.studioId)
    return (
      <AppIcon id={hit.studioId} Icon={STUDIO_ICONS[hit.studioId]} turn={toolTurn(hit.studioId)} />
    );
  if (hit.icon) {
    const turn = hit.toolId ? toolTurn(hit.toolId) : aloAppTurn(APP[hit.icon] ?? hit.icon);
    return (
      <AppIcon
        id={APP[hit.icon] ?? hit.icon}
        Icon={MARKETPLACE_ICON_COMPONENTS[hit.icon]}
        turn={turn}
      />
    );
  }
  if (hit.appSettingsId || hit.settingsCategory || hit.source.startsWith("Einstellungen"))
    return <AppIcon id="settings" Icon={Settings2} turn={-75} />;
  if (hit.exerciseId) return <AppIcon id="exercises" Icon={Dumbbell} turn={150} />;
  if (hit.leagueId || hit.source.startsWith("Alo Sports"))
    return <AppIcon id="sport" Icon={Trophy} turn={95} />;
  if (hit.toolId) return <AppIcon id={hit.toolId} Icon={Wrench} turn={toolTurn(hit.toolId)} />;
  const area = searchArea(hit.source);
  return <AppIcon id={area} Icon={AREA[area].Icon} turn={AREA[area].turn} />;
}
