import { type HTMLAttributes } from "react";
import { Markdown } from "@studio_b04/ds/uikit";
import clsx from "clsx";

interface PageTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  title: string;
  description?: string;
}

export default function PageTitle({ title, description, className, ...props }: PageTitleProps) {
  return (
    <div className={clsx("flex flex-col", className)} {...props}>
      <h1 className="text-title-sm font-bold @xl/main:text-title-md @3xl/main:text-title-lg">
        <Markdown inline>{title}</Markdown>
      </h1>
      {description && <Markdown className="text-sencondary text-sm @xl/main:text-md">{description}</Markdown>}
    </div>
  );
}
