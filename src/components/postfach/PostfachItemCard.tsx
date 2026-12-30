import type { CSSProperties, ReactNode } from "react";
import {
  Bell,
  CheckCircle2,
  Copy,
  MoreHorizontal,
  PhoneMissed,
  Swords,
  Trash2,
  UserPlus,
} from "lucide-react";
import { SwipeRow } from "@/components/alo/SwipeRow";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  describePostfachItem,
  describeResolution,
  isActionable,
  isExpired,
  isUnread,
  type PostfachItem,
} from "@/lib/friends/postfach";
import { formatPostfachWhen } from "@/lib/postfach-date";
import { personTurn } from "@/lib/standings";
import { PostfachItemBody } from "./PostfachItemBody";
import { PostfachItemTitle } from "./PostfachItemTitle";

type Props = { item: PostfachItem; now: Date; children?: ReactNode };
type More = { copyBusy: boolean; canRemove: boolean; onCopy: () => void; onRemove: () => void };

/** One message. An open request is a card in the colour of its sender, everything else a row. */
export function PostfachItemCard({
  item,
  now,
  busy = false,
  more,
  children,
}: Props & { busy?: boolean; more?: More }) {
  const when = formatPostfachWhen(item.createdAt, now);
  const { title, body } = describePostfachItem(item);
  const resolution = describeResolution(item);
  const expired = item.kind === "battle_invitation" && isExpired(item) && !item.resolvedAt;
  const unread = isUnread(item);
  const pending = isActionable(item);
  const { Icon, label } = {
    friend_request: { Icon: UserPlus, label: "Freundschaft" },
    friend_accepted: { Icon: CheckCircle2, label: "Bestätigung" },
    battle_invitation: { Icon: Swords, label: "Battle-Einladung" },
    battle_accepted: { Icon: CheckCircle2, label: "Bestätigung" },
    missed_call: { Icon: PhoneMissed, label: "Anruf" },
    feature_release: { Icon: Bell, label: "Alo-Update" },
  }[item.kind];
  const sender = item.fromUserId ?? item.fromName;
  const message = (
    <article
      data-unread={unread}
      data-kind={item.kind}
      data-ask={pending || undefined}
      data-busy={busy || undefined}
      className="alo-postfach-item"
      style={{ "--person-turn": personTurn(sender) } as CSSProperties}
    >
      <span className="alo-postfach-face">
        <PersonAvatar id={sender} name={item.fromName} picture={item.fromAvatarUrl} />
        <span className="alo-postfach-sign">
          <Icon size={15} aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </span>
      </span>
      <div className="alo-postfach-text">
        <div className="flex min-w-0 items-start gap-2">
          <PostfachItemTitle key={title} title={title} />
          {unread && <span className="alo-postfach-new" role="img" aria-label="Neu" />}
        </div>
        <PostfachItemBody key={body} body={body} />
        <p data-postfach-type={item.kind} className="alo-postfach-meta">
          {item.kind === "feature_release" && <span>{label}</span>}
          {when ? (
            <time dateTime={when.dateTime} title={when.detail}>
              {when.display}
            </time>
          ) : (
            <span>Zeitpunkt unbekannt</span>
          )}
          {pending && <span>Antwort ausstehend</span>}
          {(resolution || expired) && <span>{expired ? "Abgelaufen" : resolution}</span>}
        </p>
      </div>
      {more && (
        <DropdownMenu>
          <DropdownMenuTrigger
            className="alo-postfach-tool"
            aria-label={`Mehr zu „${title}“`}
            title="Mehr"
          >
            <MoreHorizontal size={20} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {when && <DropdownMenuLabel className="font-normal">{when.detail}</DropdownMenuLabel>}
            <DropdownMenuItem
              className="min-h-11"
              disabled={more.copyBusy}
              onSelect={() => more.onCopy()}
            >
              <Copy aria-hidden="true" />
              Meldung kopieren
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-11 text-[var(--danger-text)]"
              disabled={!more.canRemove}
              onSelect={() => more.onRemove()}
            >
              <Trash2 aria-hidden="true" />
              Meldung löschen
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {children}
    </article>
  );
  return more ? (
    <SwipeRow
      end={
        more.canRemove
          ? { label: "Löschen", Icon: Trash2, tone: "bad", run: more.onRemove }
          : undefined
      }
    >
      {message}
    </SwipeRow>
  ) : (
    message
  );
}
