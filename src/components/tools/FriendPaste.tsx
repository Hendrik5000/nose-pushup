import { useState } from "react";

/** Takes over what a friend sent. `onText` says whether it was used, so the field can be emptied. */
export function FriendPaste({ onText }: { onText: (text: string) => boolean }) {
  const [pasted, setPasted] = useState("");
  return (
    <form
      className="tool-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (onText(pasted)) setPasted("");
      }}
    >
      <label className="tool-field">
        Nachricht von einem Freund einfügen
        <textarea
          rows={2}
          maxLength={2000}
          value={pasted}
          placeholder="ALO …"
          onChange={(event) => setPasted(event.target.value)}
        />
      </label>
      <button type="submit" disabled={!pasted.trim()}>
        Übernehmen
      </button>
    </form>
  );
}
