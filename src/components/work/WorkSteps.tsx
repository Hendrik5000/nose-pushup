import {
  CircleAlert,
  CodeXml,
  Database,
  FileMinus,
  FilePenLine,
  FileText,
  Folder,
  Globe,
  GraduationCap,
  Info,
  PenLine,
  Search,
  type LucideIcon,
} from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { workSummary, type WorkStep } from "@/lib/work-steps";

const ICONS: Record<WorkStep["kind"], LucideIcon> = {
  search: Search,
  read: Globe,
  data: Database,
  propose: PenLine,
  code: CodeXml,
  file: FileText,
  list: Folder,
  edit: FilePenLine,
  delete: FileMinus,
  skill: GraduationCap,
  failed: CircleAlert,
  note: Info,
};

/** A long path may only break after a slash, never inside a name. */
export function PathText({ text }: { text: string }) {
  return text.split("/").map((part, index) => (
    <Fragment key={index}>
      {index > 0 && (
        <>
          /<wbr />
        </>
      )}
      {part}
    </Fragment>
  ));
}

export function WorkStepList({ steps, live }: { steps: readonly WorkStep[]; live?: boolean }) {
  return (
    <ul className="work-step-list" data-live={live || undefined}>
      {steps.map(({ id, kind, text }) => {
        const Icon = ICONS[kind];
        return (
          <li key={id} data-kind={kind}>
            <span aria-hidden="true">
              <Icon />
            </span>
            <span>
              {kind === "failed" && "Nicht geklappt: "}
              <PathText text={text} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** How a finished task was done. Folded, because the result is what counts. */
export function WorkSteps({
  steps,
  time,
  children,
}: {
  steps: readonly WorkStep[];
  time: number;
  children?: ReactNode;
}) {
  if (!steps.length && !children) return null;
  return (
    <details className="work-steps">
      <summary>
        <span>
          So bin ich vorgegangen
          <small>{workSummary(steps.length, time)}</small>
        </span>
      </summary>
      {children}
      <WorkStepList steps={steps} />
    </details>
  );
}
