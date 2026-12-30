import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowUp,
  Bookmark,
  CalendarDays,
  Copy,
  Flag,
  Megaphone,
  MoreHorizontal,
  Search,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { FieldLeft, LineField } from "@/components/alo/AloLineField";
import { lazyPart } from "@/components/alo/lazy-part";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import { useSocialReady } from "@/components/social/useSocialReady";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { clubWhen, parseClubPlan, type ClubPlan } from "@/lib/club-planning";
import type { ClubPostPreview } from "@/lib/club-feed-preview";
import { nexusDayName } from "@/lib/nexus-conversation-view";
import { personTurn } from "@/lib/standings";
import "./club-feed.css";

export type ClubPost = {
  id: string;
  user_id: string;
  kind: string;
  body: string;
  created_at: string;
};
type Person = { user_id: string; display_name: string | null; avatar_url: string | null };

const ReportContent = lazyPart(() =>
  import("@/components/social/ReportContent").then((part) => part.ReportContent),
);

const tone = (id: string) => ({ "--person-turn": personTurn(id) }) as CSSProperties;

const time = (value: string) =>
  new Date(value).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

const PLANS: Record<Exclude<ClubPlan["type"], "participation">, [LucideIcon, string]> = {
  calendar: [CalendarDays, "Termin"],
  challenge: [Flag, "Challenge"],
  collection: [Bookmark, "Für die Sammlung"],
};

/** Something from the shared planning stands in the feed as what it is, not as a line of text. */
function PlanPost({ plan, onOpen }: { plan: ClubPlan; onOpen: () => void }) {
  if (plan.type === "participation") {
    const state = { accepted: "macht mit", done: "hat es geschafft", withdrawn: "ist raus" };
    return <p>Challenge: {state[plan.state]}</p>;
  }
  const [Icon, label] = PLANS[plan.type];
  const until = plan.type === "calendar" ? plan.at : plan.type === "challenge" ? plan.until : null;
  return (
    <button type="button" className="club-post-plan" onClick={onOpen}>
      <Icon size={22} aria-hidden="true" />
      <span>
        <small>{label}</small>
        <strong>{plan.title}</strong>
        {until && (
          <small>
            {plan.type === "challenge" && "bis "}
            {clubWhen(until)}
          </small>
        )}
      </span>
    </button>
  );
}

function Post({
  post,
  author,
  own,
  busy,
  onPlan,
  onRemove,
}: {
  post: ClubPost;
  author?: Person;
  own: boolean;
  busy: boolean;
  onPlan: () => void;
  onRemove: () => void;
}) {
  const canReport = useSocialReady() && !own;
  const [reporting, setReporting] = useState(false);
  const plan = post.kind === "text" ? parseClubPlan(post.body) : null;
  const name = author?.display_name ?? "Athlet";
  const who = own ? "Dein Beitrag" : name;
  return (
    <li data-own-row={own || undefined} style={tone(post.user_id)}>
      <PersonAvatar id={post.user_id} name={name} picture={author?.avatar_url} />
      <article className="club-post" aria-label={own ? who : `Beitrag von ${name}`}>
        <header>
          <strong>{who}</strong>
          <time dateTime={post.created_at}>
            {nexusDayName(post.created_at, { short: true })}, {time(post.created_at)}
          </time>
        </header>
        {plan ? <PlanPost plan={plan} onOpen={onPlan} /> : <p>{post.body}</p>}
        {reporting && (
          <ReportContent
            kind="club_post"
            target={post.id}
            open
            onDone={() => setReporting(false)}
          />
        )}
      </article>
      {(!plan || canReport) && (
        <DropdownMenu>
          <DropdownMenuTrigger
            className="club-post-more"
            aria-label={own ? "Mehr zu deinem Beitrag" : `Mehr zum Beitrag von ${name}`}
          >
            <MoreHorizontal size={20} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!plan && (
              <DropdownMenuItem
                className="min-h-11"
                onSelect={() =>
                  navigator.clipboard.writeText(post.body).then(
                    () => toast.success("Text kopiert"),
                    () => toast.error("Kopieren hat nicht geklappt."),
                  )
                }
              >
                <Copy aria-hidden="true" />
                Text kopieren
              </DropdownMenuItem>
            )}
            {canReport && (
              <DropdownMenuItem className="min-h-11" onSelect={() => setReporting(true)}>
                <Megaphone aria-hidden="true" />
                Melden
              </DropdownMenuItem>
            )}
            {/* What belongs to the shared planning is removed there, with everything attached to it. */}
            {own && post.kind === "text" && !plan && (
              <DropdownMenuItem
                className="min-h-11 text-[var(--danger-text)]"
                disabled={busy}
                onSelect={onRemove}
              >
                <Trash2 aria-hidden="true" />
                Löschen
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

/** Writing: the field first, then the post exactly as the club will see it, then out. */
function Composer({
  clubName,
  me,
  message,
  preview,
  busy,
  sending,
  onMessage,
  onPrepare,
  onEdit,
  onPublish,
}: {
  clubName: string;
  me: { id: string; name: string; picture?: string | null };
  message: string;
  preview: ClubPostPreview | null;
  busy: boolean;
  sending: boolean;
  onMessage: (text: string) => void;
  onPrepare: () => void;
  onEdit: () => void;
  onPublish: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const shown = Boolean(preview);
  const before = useRef(shown);
  // The next step takes the focus along: to "Veröffentlichen", and back into the field, which
  // only takes it once the post is through.
  useEffect(() => {
    if (busy || before.current === shown) return;
    before.current = shown;
    root.current?.querySelector<HTMLElement>(shown ? "[data-publish]" : "textarea")?.focus();
  }, [shown, busy]);
  return (
    <div ref={root} className="club-composer" style={tone(me.id)}>
      <PersonAvatar id={me.id} name={me.name} picture={me.picture} />
      {preview ? (
        <section className="club-post" aria-label="Beitragsvorschau">
          <header>
            <strong>So sieht es dein Club</strong>
            <small>An {preview.clubName}</small>
          </header>
          <p>{preview.body}</p>
          <div className="club-composer-choice">
            <button type="button" data-publish="" disabled={busy} onClick={onPublish}>
              {sending ? "Sendet …" : "Veröffentlichen"}
            </button>
            <button type="button" disabled={busy} onClick={onEdit}>
              Weiter schreiben
            </button>
          </div>
        </section>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onPrepare();
          }}
        >
          <label>
            Nachricht an {clubName}
            <LineField
              value={message}
              onChange={(event) => onMessage(event.target.value)}
              disabled={busy}
              maxLength={280}
              placeholder="Was gibt es Neues?"
            />
          </label>
          <button type="submit" aria-label="Vorschau ansehen" disabled={busy || !message.trim()}>
            <ArrowUp size={20} aria-hidden="true" />
          </button>
          <FieldLeft value={message} max={280} />
        </form>
      )}
    </div>
  );
}

export function ClubFeed({
  clubName,
  userId,
  members,
  posts,
  total,
  own,
  message,
  preview,
  search,
  ownOnly,
  busy,
  sending,
  error,
  onMessage,
  onPrepare,
  onEdit,
  onPublish,
  onSearch,
  onOwnOnly,
  onPlan,
  onRemove,
}: {
  clubName: string;
  userId: string;
  members: readonly Person[];
  /** What is left after searching and filtering. */
  posts: readonly ClubPost[];
  total: number;
  own: number;
  message: string;
  preview: ClubPostPreview | null;
  search: string;
  ownOnly: boolean;
  busy: boolean;
  sending: boolean;
  error: ReactNode;
  onMessage: (text: string) => void;
  onPrepare: () => void;
  onEdit: () => void;
  onPublish: () => void;
  onSearch: (text: string) => void;
  onOwnOnly: (only: boolean) => void;
  onPlan: () => void;
  onRemove: (post: ClubPost) => void;
}) {
  const [finding, setFinding] = useState(false);
  const open = finding || ownOnly || Boolean(search);
  const me = members.find((member) => member.user_id === userId);
  const nothing = search.trim()
    ? "Dazu steht nichts in den letzten Beiträgen."
    : ownOnly
      ? "Von dir ist hier noch nichts."
      : "Noch ist es still. Schreib den ersten Beitrag.";
  return (
    <div className="club-feed">
      <Composer
        clubName={clubName}
        me={{ id: userId, name: me?.display_name ?? "Athlet", picture: me?.avatar_url }}
        message={message}
        preview={preview}
        busy={busy}
        sending={sending}
        onMessage={onMessage}
        onPrepare={onPrepare}
        onEdit={onEdit}
        onPublish={onPublish}
      />
      {error && (
        <p className="club-feed-error" role="alert">
          {error}
        </p>
      )}
      {total > 0 && (
        <div className="club-feed-find" data-open={open || undefined}>
          {open ? (
            <>
              <label>
                <span className="sr-only">Beiträge durchsuchen</span>
                <Search size={18} aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => onSearch(event.target.value)}
                  maxLength={100}
                  placeholder="In den letzten Beiträgen suchen"
                  ref={(field) => {
                    if (field && finding && !field.dataset.seen) {
                      field.dataset.seen = "1";
                      field.focus({ preventScroll: true });
                    }
                  }}
                />
              </label>
              <button
                type="button"
                aria-label="Suche schließen"
                onClick={() => {
                  setFinding(false);
                  onSearch("");
                  onOwnOnly(false);
                }}
              >
                <X size={20} aria-hidden="true" />
              </button>
              <div role="group" aria-label="Welche Beiträge">
                <button type="button" aria-pressed={!ownOnly} onClick={() => onOwnOnly(false)}>
                  Alle ({total})
                </button>
                <button type="button" aria-pressed={ownOnly} onClick={() => onOwnOnly(true)}>
                  Meine ({own})
                </button>
              </div>
            </>
          ) : (
            <>
              <span>
                {total === 1
                  ? "1 Beitrag"
                  : `Die letzten ${total.toLocaleString("de-DE")} Beiträge`}
              </span>
              <button
                type="button"
                aria-label="Beiträge durchsuchen"
                onClick={() => setFinding(true)}
              >
                <Search size={20} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      )}
      {search.trim() && (
        <small role="status">{posts.length === 1 ? "1 Treffer" : `${posts.length} Treffer`}</small>
      )}
      {posts.length ? (
        <ul data-rise className="alo-club-posts">
          {posts.map((post) => (
            <Post
              key={post.id}
              post={post}
              author={members.find((member) => member.user_id === post.user_id)}
              own={post.user_id === userId}
              busy={busy}
              onPlan={onPlan}
              onRemove={() => onRemove(post)}
            />
          ))}
        </ul>
      ) : (
        <p className="club-feed-empty">{nothing}</p>
      )}
    </div>
  );
}
