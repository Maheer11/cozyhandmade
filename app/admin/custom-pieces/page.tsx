import Image from "next/image";
import Link from "next/link";
import AdminCustomPieceActions from "@/components/admin/AdminCustomPieceActions";
import { CUSTOM_PIECE_COLUMNS, type CustomPieceRow } from "@/lib/custom-pieces";
import { createClient } from "@/lib/supabase/server";

// The pieces customers can have made: the homepage's "What shall we make for
// you?", /custom-order and the desktop homepage tiles (table custom_pieces,
// migration 023).
export default async function AdminCustomPiecesPage() {
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  const { data, error } = await db
    .from("custom_pieces")
    .select(CUSTOM_PIECE_COLUMNS)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });
  const pieces = (data ?? []) as CustomPieceRow[];

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-7">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Custom pieces</h1>
          {!error && (
            <p className="text-sm text-gray-500 mt-0.5">
              {`${pieces.length} ${pieces.length === 1 ? "piece" : "pieces"} in “What shall we make for you?”. The first four fill the desktop homepage tiles.`}
            </p>
          )}
        </div>
        {!error && (
          <Link
            href="/admin/custom-pieces/new"
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: "#8B2035" }}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Add piece
          </Link>
        )}
      </div>

      {error ? (
        <div className="px-4 py-3 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg max-w-2xl">
          The custom pieces table isn&apos;t set up yet. Run migration <span className="font-mono">023_custom_pieces.sql</span> in
          the Supabase SQL editor. Until then the site shows the starting list of pieces.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Piece</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Tab</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Order</th>
                  <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pieces.map((p, i) => (
                  <tr key={p.slug} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-[#F7D9C0] shrink-0">
                          {p.image && <Image src={p.image} alt="" fill sizes="40px" className="object-cover" />}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 truncate max-w-[240px]">{p.name}</p>
                          <p className="text-xs text-gray-400 font-mono">/custom-order/{p.slug}</p>
                          {!p.image && <p className="text-xs text-amber-600">No photo: shows a colour block</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-gray-600">{p.tab}</td>
                    <td className="px-5 py-3 text-gray-600">
                      {p.display_order}
                      {i < 4 && <span className="ml-2 text-xs text-gray-400">desktop tile</span>}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <AdminCustomPieceActions slug={p.slug} name={p.name} />
                    </td>
                  </tr>
                ))}
                {pieces.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-12 text-center text-sm text-gray-400">
                      No pieces yet, so &ldquo;What shall we make for you?&rdquo; only shows &ldquo;Something else&rdquo;.{" "}
                      <Link href="/admin/custom-pieces/new" className="text-red-700 hover:underline">Add your first one →</Link>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
