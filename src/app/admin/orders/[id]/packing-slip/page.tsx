import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getOrderWithHistory } from "@/lib/order-service";
import { getStoreSettingsFromDb } from "@/lib/store-settings";
import { buildPackingSlip } from "@/lib/packing-slip";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Packing slip",
  robots: { index: false, follow: false },
};

const inr = (n: number) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

/**
 * Printable packing slip for one order. Access (permission orders.manage) is enforced by src/middleware.ts.
 * Gift orders never show prices on the slip, except the amount to collect on a Cash on Delivery order,
 * which the courier needs; it sits in its own box so it can be cut off.
 */
export default async function PackingSlipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  let id = rawId;
  try {
    id = decodeURIComponent(rawId);
  } catch {
    // malformed escape: look up as-is (not found)
  }
  const order = await getOrderWithHistory(id.trim().slice(0, 60), "admin");
  if (!order) notFound();
  const settings = await getStoreSettingsFromDb().catch(() => null);
  const slip = buildPackingSlip(order, settings);

  return (
    <main className="min-h-screen bg-stone-200 print:bg-white py-6 print:py-0 px-4 print:px-0">
      <style>{`
        @page { size: A5; margin: 10mm; }
        @media print {
          html, body { background: #fff !important; }
          .no-print { display: none !important; }
          .slip-sheet { box-shadow: none !important; border: 0 !important; margin: 0 !important; max-width: none !important; padding: 0 !important; }
        }
      `}</style>

      <div className="no-print max-w-[148mm] mx-auto mb-4 flex items-center justify-between gap-3">
        <a href="/admin/orders" className="text-sm font-semibold text-[#0284C7] hover:underline min-h-[44px] inline-flex items-center">
          Back to orders
        </a>
        <PrintButton />
      </div>

      <article
        aria-label={`Packing slip for order ${slip.orderId}`}
        className="slip-sheet max-w-[148mm] mx-auto bg-white text-black shadow-lg border border-stone-300 p-6 text-[13px] leading-snug"
      >
        <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
          <div>
            <h1 className="text-xl font-bold">{slip.storeName}</h1>
            <p className="text-xs font-semibold uppercase tracking-wider mt-0.5">Packing slip</p>
            {slip.contactLines.map((line) => (
              <p key={line} className="text-xs mt-0.5 whitespace-pre-line">{line}</p>
            ))}
          </div>
          <div className="text-right">
            <p className="font-mono text-base font-bold break-all" data-testid="slip-order-id">{slip.orderId}</p>
            <p className="text-xs mt-0.5" data-testid="slip-date">{slip.date}</p>
          </div>
        </header>

        <section aria-labelledby="slip-shipto" className="mt-3 border-b border-black pb-3">
          <h2 id="slip-shipto" className="text-xs font-bold uppercase tracking-wider">Ship to</h2>
          <p className="text-base font-bold mt-1" data-testid="slip-name">{slip.shipTo.name}</p>
          {slip.shipTo.structured ? (
            <address className="not-italic mt-0.5">
              <p>{slip.shipTo.structured.line1}</p>
              {slip.shipTo.structured.landmark && <p>Landmark: {slip.shipTo.structured.landmark}</p>}
              <p>
                {slip.shipTo.structured.city}, {slip.shipTo.structured.state}
              </p>
              <p className="mt-1">
                <span className="text-xs font-bold uppercase tracking-wider">PIN code</span>{" "}
                <span className="font-mono text-3xl font-bold tracking-[0.15em] align-middle" data-testid="slip-pincode">
                  {slip.shipTo.structured.pincode}
                </span>
              </p>
            </address>
          ) : (
            <address className="not-italic mt-0.5 whitespace-pre-line">{slip.shipTo.address}</address>
          )}
          {slip.shipTo.phone && (
            <p className="mt-1.5 text-sm font-bold" data-testid="slip-phone">
              Phone: +91 {slip.shipTo.phone}
            </p>
          )}
        </section>

        <section aria-labelledby="slip-items" className="mt-3">
          <h2 id="slip-items" className="text-xs font-bold uppercase tracking-wider">Items</h2>
          <table className="w-full mt-1 border-collapse">
            <thead>
              <tr className="border-b border-black text-left text-xs uppercase">
                <th scope="col" className="py-1 pr-2 font-bold">Item</th>
                <th scope="col" className="py-1 px-2 font-bold text-center w-14">Qty</th>
                {slip.showPrices && <th scope="col" className="py-1 px-2 font-bold text-right">Price</th>}
                {slip.showPrices && <th scope="col" className="py-1 pl-2 font-bold text-right">Amount</th>}
              </tr>
            </thead>
            <tbody>
              {slip.items.map((it, i) => (
                <tr key={`${it.id}-${i}`} className="border-b border-stone-400 align-top">
                  <td className="py-1.5 pr-2">
                    <span className="font-semibold">{it.name}</span>
                    {it.weight && <span className="block text-xs">{it.weight}</span>}
                  </td>
                  <td className="py-1.5 px-2 text-center text-base font-bold tabular-nums">{it.quantity}</td>
                  {slip.showPrices && <td className="py-1.5 px-2 text-right tabular-nums">{inr(it.price)}</td>}
                  {slip.showPrices && <td className="py-1.5 pl-2 text-right tabular-nums">{inr(it.price * it.quantity)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs font-semibold">Total pieces: {slip.totalPieces}</p>
          {slip.showPrices && slip.totals && (
            <dl className="mt-2 ml-auto w-48 text-xs space-y-0.5">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{inr(slip.totals.subtotal)}</dd></div>
              <div className="flex justify-between"><dt>Delivery</dt><dd className="tabular-nums">{inr(slip.totals.deliveryCharge)}</dd></div>
              {slip.totals.discount > 0 && (
                <div className="flex justify-between"><dt>Discount</dt><dd className="tabular-nums">−{inr(slip.totals.discount)}</dd></div>
              )}
              <div className="flex justify-between border-t border-black pt-0.5 text-sm font-bold"><dt>Total</dt><dd className="tabular-nums">{inr(slip.totals.total)}</dd></div>
            </dl>
          )}
        </section>

        {slip.isGift && (
          <section aria-labelledby="slip-gift" className="mt-3 border-2 border-black p-3" data-testid="slip-gift">
            <h2 id="slip-gift" className="text-xs font-bold uppercase tracking-wider">Gift order{slip.giftMessage ? " - message" : ""}</h2>
            {slip.giftMessage ? (
              <p className="mt-1 text-sm whitespace-pre-line break-words" data-testid="slip-gift-message">{slip.giftMessage}</p>
            ) : (
              <p className="mt-1 text-sm">No message. Do not include prices in the parcel.</p>
            )}
          </section>
        )}

        <section aria-labelledby="slip-payment" className="mt-3 border-t border-black pt-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="slip-payment" className="text-xs font-bold uppercase tracking-wider">Payment</h2>
            <p className="font-semibold" data-testid="slip-payment-method">{slip.paymentMethod}</p>
            <p className="text-xs">{slip.paymentStatusLabel}</p>
          </div>
          {slip.codAmount !== null && (
            <div className="border-2 border-black px-3 py-2 text-right" data-testid="slip-cod">
              <p className="text-xs font-bold uppercase tracking-wider">Collect on delivery</p>
              <p className="text-2xl font-bold tabular-nums">{inr(slip.codAmount)}</p>
            </div>
          )}
        </section>
      </article>
    </main>
  );
}
