import clsx from "clsx";

type ButtonVariant = "primary" | "secondary" | "ghost";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-brand-primary text-inverse hover:bg-brand-primary-hover",
  secondary: "border border-strong bg-surface text-primary hover:bg-subtle",
  ghost: "text-brand-primary hover:bg-brand-primary-subtle",
};

/** คืนเป็น class เพื่อใช้หน้าตาเดียวกันได้ทั้ง <button> และ <Link> */
export function buttonClass(
  variant: ButtonVariant = "primary",
  size: "sm" | "md" = "md",
  className?: string,
): string {
  return clsx(
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md font-semibold transition-colors",
    "disabled:cursor-not-allowed disabled:border disabled:border-default disabled:bg-subtle disabled:text-muted",
    size === "md" ? "h-12 px-6 text-body" : "h-11 px-5 text-small",
    variants[variant],
    className,
  );
}
