import Link from "next/link";
import { notFound } from "next/navigation";
import AdminCustomPieceForm from "@/components/admin/AdminCustomPieceForm";
import { CUSTOM_PIECE_COLUMNS, type CustomPieceRow } from "@/lib/custom-pieces";
import { createClient } from "@/lib/supabase/server";

export default async function EditCustomPiecePage({ params }: PageProps<"/admin/custom-pieces/[slug]/edit">) {
  const { slug } = await params;
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: piece } = (await (supabase as any)
    .from("custom_pieces")
    .select(CUSTOM_PIECE_COLUMNS)
    .eq("slug", slug)
    .maybeSingle()) as { data: CustomPieceRow | null };

  if (!piece) notFound();

  return (
    <div className="p-8">
      <div className="flex items-center gap-3 mb-7">
        <Link href="/admin/custom-pieces" aria-label="Back to custom pieces" className="text-gray-400 hover:text-gray-600 transition-colors">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </Link>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Edit custom piece</h1>
          <p className="text-sm text-gray-500 mt-0.5">{piece.name}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 max-w-2xl">
        <AdminCustomPieceForm piece={piece} />
      </div>
    </div>
  );
}
