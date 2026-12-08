import { type HTMLAttributes } from "react";
import clsx from "clsx";

interface PageTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  title: string;
  description?: string;
}

export default function PageTitle({ title, description, className, ...props }: PageTitleProps) {
  return (
    <div className={clsx("flex flex-col", className)} {...props}>
      <h1 className="text-title-sm font-bold @xl/main:text-title-md @3xl/main:text-title-lg">{title}</h1>
      {description && <p className="text-sencondary text-sm @xl/main:text-md @3xl/main:text-lg">{description}</p>}
    </div>
  );
}
