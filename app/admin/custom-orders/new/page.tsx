import Link from "next/link";
import CustomOrderForm from "@/components/admin/CustomOrderForm";
import { TERMS_MISSING_MESSAGE, customOrderTermsMissing } from "@/config/custom-order-terms";

// For orders that started on WhatsApp: no request to answer, so everything is
// typed here.
export default function NewPaymentLinkPage() {
  return (
    <div className="max-w-xl p-4 lg:p-8">
      <Link href="/admin/custom-orders" className="inline-flex min-h-11 items-center text-sm text-gray-600">← Custom orders</Link>
      <h1 className="mb-5 text-2xl font-semibold text-gray-900">New payment link</h1>
      <CustomOrderForm order={null} payUrl={null} lastPrice={null} blocked={customOrderTermsMissing() ? TERMS_MISSING_MESSAGE : null} />
    </div>
  );
}
