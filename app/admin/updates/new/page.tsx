import UpdateEditor from "@/components/admin/updates/UpdateEditor";
import { adminEmail, testRecipient } from "@/lib/updates/auth";
import { broadcastsEnabled } from "@/lib/updates/service";

// No database read here: the draft is created on the first save.
export const dynamic = "force-dynamic";

export default async function NewUpdatePage() {
  return <UpdateEditor initial={null} broadcastsEnabled={broadcastsEnabled()} testEmail={testRecipient(await adminEmail())} />;
}
