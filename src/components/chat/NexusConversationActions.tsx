import { Bell, BellOff, Download, Search, Star, type LucideIcon } from "lucide-react";

type RoomActions = {
  favorite: boolean;
  muted: boolean;
  onFavorite: () => void;
  onMute: () => void;
};

export function NexusConversationActions({
  room,
  searchOpen,
  onSearch,
  onExport,
}: {
  room?: RoomActions;
  searchOpen: boolean;
  onSearch: () => void;
  onExport: () => void;
}) {
  return (
    <>
      {room && (
        <>
          <HeadBtn label="Favorit" Icon={Star} pressed={room.favorite} onClick={room.onFavorite} />
          <HeadBtn
            label="Stumm"
            Icon={room.muted ? BellOff : Bell}
            pressed={room.muted}
            onClick={room.onMute}
          />
        </>
      )}
      <HeadBtn label="Suche" Icon={Search} pressed={searchOpen} onClick={onSearch} />
      <HeadBtn label="Chat exportieren" Icon={Download} onClick={onExport} />
    </>
  );
}

function HeadBtn({
  Icon,
  label,
  onClick,
  pressed,
}: {
  Icon: LucideIcon;
  label: string;
  onClick: () => void;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-muted aria-pressed:text-foreground"
    >
      <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
    </button>
  );
}
