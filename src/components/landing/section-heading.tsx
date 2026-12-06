export function SectionHeading({
  eyebrow,
  title,
  description,
  centered = false,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  centered?: boolean;
}) {
  return (
    <div className={centered ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      {eyebrow && (
        <p className="mb-3 text-sm font-bold uppercase tracking-[0.12em] text-green">
          {eyebrow}
        </p>
      )}
      <h2 className="text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl lg:text-4xl">
        {title}
      </h2>
      {description && (
        <p className="mt-4 text-sm leading-6 text-muted sm:text-base sm:leading-7">
          {description}
        </p>
      )}
    </div>
  );
}
