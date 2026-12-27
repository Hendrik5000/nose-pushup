type DeviceIdentity = { deviceId: string };

export function retainRemoteTarget(current: string, devices: readonly DeviceIdentity[]) {
  // A refresh never silently selects a different recipient.
  return current && devices.some((device) => device.deviceId === current) ? current : "";
}

export function canSendRemoteCommand(
  current: string,
  devices: readonly DeviceIdentity[],
  status: { available: boolean; loading: boolean; sending: boolean },
) {
  return (
    status.available && !status.loading && !status.sending && !!retainRemoteTarget(current, devices)
  );
}
