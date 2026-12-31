"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { buttonClass } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { RequestAlert, useRetryLock } from "@/components/ui/request-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { useI18n } from "@/i18n/client";
import { formatBaht } from "@/i18n/format";
import type { SubmitFailure } from "@/lib/checkout";
import type { RequestError } from "@/lib/request-error";
import { useCheckoutText } from "./checkout-text";

export type PriceChange = Extract<SubmitFailure, { type: "priceChanged" }>;

interface PriceChangedDialogProps {
  /** null คือปิดอยู่ */
  readonly change: PriceChange | null;
  readonly pending: boolean;
  /** ยืนยันราคาใหม่แล้วแต่ยังไม่รู้ผล */
  readonly error: RequestError | null;
  readonly packageHref: string;
  readonly onAccept: () => void;
  readonly onClose: () => void;
}

export function PriceChangedDialog(props: PriceChangedDialogProps) {
  const { change, pending, error, packageHref, onAccept, onClose } = props;
  const { locale, t } = useI18n();
  const { priceChanged: text, summary, choosePackage } = useCheckoutText().checkout;
  const titleId = useId();
  const locked = useRetryLock(error);

  return (
    <ModalDialog
      open={change !== null}
      onClose={onClose}
      labelledBy={titleId}
      busy={pending}
      className="m-auto w-[calc(100vw-2rem)] max-w-110 rounded-xl"
    >
      {change && (
        <div className="p-5 md:p-6">
          <span
            aria-hidden
            className="flex size-12 items-center justify-center rounded-full bg-status-pending-bg text-status-pending-fg"
          >
            <TriangleAlert className="size-6" />
          </span>
          <h2 id={titleId} className="mt-4 text-h3 font-semibold">
            {text.title}
          </h2>
          <p className="mt-1 text-secondary">{text.body}</p>
          <table className="mt-4 w-full overflow-hidden rounded-md bg-subtle text-small">
            <thead>
              <tr className="text-secondary *:px-3 *:pt-3 *:font-medium">
                <th scope="col" className="text-left">
                  <span className="sr-only">{text.item}</span>
                </th>
                <th scope="col" className="text-right">
                  {text.oldPrice}
                </th>
                <th scope="col" className="text-right">
                  {text.newPrice}
                </th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  [summary.packagePrice, "subtotal"],
                  [summary.total, "total"],
                ] as const
              ).map(([label, field]) => (
                <tr key={field} className="*:px-3 *:py-2 last:*:pb-3">
                  <th scope="row" className="text-left font-normal text-secondary">
                    {label}
                  </th>
                  <td className="price text-right text-secondary line-through">
                    {formatBaht(change.oldPrice[field], locale)}
                  </td>
                  <td className="price text-right text-body font-semibold">
                    {formatBaht(change.newPrice[field], locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 space-y-3">
            {error && <RequestAlert key={error.serial} error={error} />}
            <SubmitButton
              type="button"
              pending={pending}
              locked={locked}
              pendingLabel={text.accepting}
              onClick={onAccept}
              className="w-full"
            >
              {error ? t.common.retry : text.accept}
            </SubmitButton>
            {pending || error ? (
              // ยังไม่รู้ผลการชำระ จึงยังเปลี่ยนแพ็กเกจไม่ได้
              <button type="button" disabled className={buttonClass("secondary", "md", "w-full")}>
                {choosePackage}
              </button>
            ) : (
              <Link href={packageHref} prefetch={false} className={buttonClass("secondary", "md", "w-full")}>
                {choosePackage}
              </Link>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
