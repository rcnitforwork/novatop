"use client";

import clsx from "clsx";
import { fillTemplate } from "@/i18n/format";
import { useOrdersText } from "./orders-text";

const boxClass = "size-5 shrink-0 cursor-pointer accent-brand-primary disabled:cursor-not-allowed";
/** พื้นที่กดใหญ่กว่าช่องที่เห็น */
const hitClass = "-m-3 flex size-11 shrink-0 cursor-pointer items-center justify-center";

export function OrderCheckbox({ id, checked, onToggle }: { id: string; checked: boolean; onToggle: () => void }) {
  const { orders: t } = useOrdersText();
  return (
    <label className={hitClass}>
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        aria-label={fillTemplate(t.exportCsv.selectOne, { id })}
        className={boxClass}
      />
    </label>
  );
}

interface SelectAllCheckboxProps {
  readonly state: "none" | "some" | "all";
  readonly disabled?: boolean;
  readonly onToggle: () => void;
  readonly className?: string;
}

/** ครอบคลุมทุกรายการที่ตรงกับตัวกรอง ไม่ใช่เฉพาะแถวที่โหลดแล้ว */
export function SelectAllCheckbox({ state, disabled, onToggle, className }: SelectAllCheckboxProps) {
  const { orders: t } = useOrdersText();
  return (
    <label className={clsx(hitClass, className)}>
      <input
        ref={(input) => {
          if (input) input.indeterminate = state === "some";
        }}
        type="checkbox"
        checked={state === "all"}
        disabled={disabled}
        onChange={onToggle}
        aria-label={t.exportCsv.selectAll}
        className={boxClass}
      />
    </label>
  );
}
