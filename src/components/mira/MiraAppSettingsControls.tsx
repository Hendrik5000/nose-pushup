import { MiraReplyPreferences } from "@/components/mira/MiraReplyPreferences";
import { AiProviderSettings } from "@/components/AiProviderSettings";
import { MiraSpeechPrivacySettings } from "@/components/mira/MiraSpeechPrivacySettings";

export function MiraAppSettingsControls({
  userId,
  onProviderSaved,
}: {
  userId: string;
  onProviderSaved?: () => void;
}) {
  return (
    <>
      <MiraReplyPreferences userId={userId} />
      <AiProviderSettings userId={userId} onSaved={onProviderSaved} />
      <MiraSpeechPrivacySettings />
    </>
  );
}
