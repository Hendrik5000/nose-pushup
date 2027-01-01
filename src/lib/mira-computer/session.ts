import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "../alo-store";
import { MiraComputer, type ComputerSnapshot, type ComputerResult } from "./runtime";

type Desk = {
  owner: string;
  epoch: number;
  taskId: number;
  machine: MiraComputer;
  snapshot: ComputerSnapshot | null;
};
export type MiraComputerLease = {
  run: (input: unknown, signal?: AbortSignal) => ComputerResult;
  seal: () => void;
  revoke: () => void;
};

let active: Desk | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const valid = (desk: Desk) =>
  active === desk && desk.owner === getAloOwner() && desk.epoch === getAloOwnerEpoch();

function revoke(desk: Desk) {
  if (active !== desk) return;
  active = null;
  desk.snapshot = null;
  desk.machine.revoke();
  emit();
}

subscribeAloOwner(() => {
  if (active && !valid(active)) revoke(active);
});

export function beginMiraComputer(owner: string, taskId: number): MiraComputerLease {
  if (
    !owner ||
    owner !== getAloOwner() ||
    !Number.isSafeInteger(taskId) ||
    taskId < 1 ||
    typeof window === "undefined"
  ) {
    throw new Error("Arbeitscomputer benötigt einen aktiven Arbeitsauftrag.");
  }
  if (active) revoke(active);
  const epoch = getAloOwnerEpoch();
  const machine = new MiraComputer(
    () => valid(desk),
    () => {
      if (!valid(desk)) return;
      desk.snapshot = machine.snapshot();
      emit();
    },
  );
  const desk: Desk = { owner, epoch, taskId, machine, snapshot: null };
  active = desk;
  desk.snapshot = machine.snapshot();
  emit();
  return {
    run: (input, signal) => machine.run(input, signal),
    seal: () => {
      if (valid(desk)) machine.seal();
    },
    revoke: () => revoke(desk),
  };
}

export function subscribeMiraComputer(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getMiraComputerSnapshot(owner: string) {
  return active && valid(active) && active.owner === owner ? active.snapshot : null;
}

export function readMiraComputerFile(owner: string, snapshot: ComputerSnapshot, path: string) {
  if (!active || !valid(active) || active.owner !== owner || active.snapshot !== snapshot) {
    throw new Error("Arbeitscomputer nicht mehr verfügbar.");
  }
  return active.machine.readFile(path);
}
