import { useEffect, useState, type ReactNode } from "react";
import { MiraMark } from "@/components/mira/MiraMark";
import { workTime, type WorkStep } from "@/lib/work-steps";
import { WorkStepList } from "./WorkSteps";
import "./work.css";

const SHOWN_STEPS = 4;

/** What is going on right now: who works, for how long, and the latest steps as they happen.
    Stopping it is the job of the button in the field. */
export function WorkNow({
  title,
  steps,
  waiting,
  startedAt,
  requests,
  limit,
  children,
}: {
  title: string;
  steps: readonly WorkStep[];
  /** Shown until the first step is there. */
  waiting: string;
  startedAt: number;
  requests: number;
  limit: number;
  children?: ReactNode;
}) {
  return (
    <section className="work-now" aria-label={title}>
      <div className="work-now-head">
        <span className="work-now-mark" aria-hidden="true">
          <MiraMark />
        </span>
        <div>
          <h2>{title}</h2>
          <p>
            <Elapsed since={startedAt} />
            {requests > 0 && ` · Anfrage ${requests} von höchstens ${limit}`}
          </p>
        </div>
      </div>
      {children}
      {steps.length > 0 && <WorkStepList steps={steps.slice(-SHOWN_STEPS)} live />}
      <p className="work-now-next" data-first={steps.length ? undefined : ""}>
        <span aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        {steps.length ? "Weiter geht es …" : waiting}
      </p>
      <p role="status" className="sr-only">
        {steps.at(-1)?.text ?? waiting}
      </p>
    </section>
  );
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(clock);
  }, []);
  return <span role="timer">{workTime(now - since)}</span>;
}
