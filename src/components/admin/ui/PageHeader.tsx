import React from "react";

/** Icon tile + eyebrow + serif title + description. Use inside any header row. */
export function PageTitle({
  icon: Icon,
  title,
  description,
  eyebrow,
}: {
  icon?: React.ElementType;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Small label above the title, e.g. the section ("Sales", "Catalogue") */
  eyebrow?: string;
}) {
  return (
    <div className="flex items-start gap-3.5 min-w-0">
      {Icon && (
        <span className="hidden xs:flex w-11 h-11 shrink-0 rounded-2xl bg-[#0F2942] text-[#E8D399] items-center justify-center shadow-[0_6px_18px_-8px_rgba(30,25,22,0.6)]">
          <Icon className="w-5 h-5" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0">
        {eyebrow && <p className="text-[11px] font-accent uppercase text-[#0284C7]">{eyebrow}</p>}
        <h1 className="font-serif text-2xl sm:text-[28px] font-bold text-[#0F2942] leading-tight">{title}</h1>
        {description && <p className="text-sm text-stone-500 mt-1 max-w-2xl leading-relaxed">{description}</p>}
      </div>
    </div>
  );
}

/**
 * Consistent admin page header: brand icon tile, serif title, one-line description and actions.
 * Every admin screen uses the same rhythm so staff always know where they are.
 */
export function PageHeader({
  icon,
  title,
  description,
  actions,
  eyebrow,
}: {
  icon?: React.ElementType;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: string;
}) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-enter">
      <PageTitle icon={icon} title={title} description={description} eyebrow={eyebrow} />
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
}
