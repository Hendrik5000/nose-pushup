import { Fragment, memo } from "react";
import { parseNexusText, type NexusTextPart } from "@/lib/nexus-text";

function render(parts: NexusTextPart[]) {
  return parts.map((part, index) => {
    switch (part.kind) {
      case "link":
        return (
          <a key={index} href={part.href} target="_blank" rel="noopener noreferrer nofollow">
            {part.text}
          </a>
        );
      case "bold":
        return <strong key={index}>{render(part.parts)}</strong>;
      case "italic":
        return <em key={index}>{render(part.parts)}</em>;
      case "strike":
        return <s key={index}>{render(part.parts)}</s>;
      case "code":
        return <code key={index}>{part.text}</code>;
      default:
        return <Fragment key={index}>{part.text}</Fragment>;
    }
  });
}

export const NexusText = memo(function NexusText({ content }: { content: string }) {
  return <span>{render(parseNexusText(content))}</span>;
});
