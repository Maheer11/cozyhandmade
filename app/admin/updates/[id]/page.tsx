import { notFound } from "next/navigation";
import UpdateEditor from "@/components/admin/updates/UpdateEditor";
import { adminEmail, testRecipient } from "@/lib/updates/auth";
import { broadcastsEnabled, createSupabaseUpdateStore, toDto } from "@/lib/updates/service";

export const dynamic = "force-dynamic";

export default async function EditUpdatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await createSupabaseUpdateStore().get(id);
  if (!row) notFound();

  // Sent updates show the stored snapshot: exactly what subscribers received.
  const sent = row.status === "sent" && row.html_snapshot ? { html: row.html_snapshot, text: row.text_snapshot ?? "" } : null;

  return (
    <UpdateEditor
      key={row.id}
      initial={toDto(row)}
      sent={sent}
      broadcastsEnabled={broadcastsEnabled()}
      testEmail={testRecipient(await adminEmail())}
    />
  );
}
